// test/contacto-area.test.ts
//
// «Escribir a Secretaría» desde el área de hermanos: solo con sesión, quién
// escribe sale de la cuenta (nunca del cuerpo) y el Reply-To es su correo.
// Ningún correo sale de verdad: se sustituye el transporte.

import 'dotenv/config';
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_HERMANO } from '../src/utils/cookies.js';
import { ponerCuentaDeContacto, ponerTransporte } from '../src/services/correos/envio.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { encenderModulos } from './fixtures/modulos.js';
import { SIN_DB } from './fixtures/sin-db.js';

let server: Server;
let baseUrl: string;
let dbDisponible = false;
let restaurarModulos: (() => Promise<void>) | undefined;
const usuarios: number[] = [];
const enviados: { to: string; subject: string; html: string; replyTo?: string }[] = [];

const entorno = { CONTACT_EMAIL_USER: process.env.CONTACT_EMAIL_USER, CONTACT_EMAIL_PASS: process.env.CONTACT_EMAIL_PASS, EMAIL_USER: process.env.EMAIL_USER };

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (dbDisponible) restaurarModulos = await encenderModulos(['area-hermanos']);
  // Sin cuenta propia de contacto: sale por el transporte general de mentira.
  delete process.env.CONTACT_EMAIL_USER;
  delete process.env.CONTACT_EMAIL_PASS;
  process.env.EMAIL_USER ||= 'secretaria@example.es';
  ponerCuentaDeContacto(undefined);
  ponerTransporte({ sendMail: async (correo) => { enviados.push(correo); return {}; } });
});

afterEach(() => { enviados.length = 0; });

after(async () => {
  ponerTransporte(undefined);
  ponerCuentaDeContacto(undefined);
  for (const [clave, valor] of Object.entries(entorno)) {
    if (valor === undefined) delete process.env[clave];
    else process.env[clave] = valor;
  }
  if (dbDisponible) {
    for (const id of usuarios) await borrarUsuarioPrueba(id);
    await restaurarModulos?.();
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.$disconnect();
});

async function cuenta() {
  const u = await crearUsuarioPrueba(Role.USER);
  usuarios.push(u.id);
  return { ...u, cookie: `${COOKIE_HERMANO}=${generateToken(u.id, Role.USER, false, 'hermanos')}` };
}

const escribir = (cuerpo: unknown, cookie?: string) =>
  fetch(`${baseUrl}/api/hermanos/escribir-a-secretaria`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(cuerpo),
  });

test('sin sesión responde 401 y no envía nada', async () => {
  const res = await escribir({ asunto: 'Hola', mensaje: 'Quería preguntar por la cuota.' });
  assert.equal(res.status, 401);
  assert.equal(enviados.length, 0);
});

test('con sesión envía, y el Reply-To es el de la cuenta aunque el cuerpo traiga un email falso', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const ana = await cuenta();
  // El esquema no declara `email` ni `nombre`: `validate` los descarta, no los rechaza.
  const res = await escribir({ asunto: 'Cuota <del año>'.replace(/[<>]/g, ''), mensaje: 'Quería preguntar por la cuota.\nGracias.', email: 'falso@atacante.es', nombre: 'Otro' }, ana.cookie);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { message: 'Mensaje enviado.' });
  assert.equal(enviados.length, 1);
  const [correo] = enviados;
  assert.equal(correo.replyTo, ana.email);
  assert.match(correo.subject, /^\[Área de hermanos\] Cuota del año$/);
  assert.match(correo.html, /Quería preguntar por la cuota\.<br>Gracias\./);
  assert.doesNotMatch(correo.html, /falso@atacante\.es/);
});

test('asunto vacío o mensaje de 9 caracteres: 400', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const ana = await cuenta();
  assert.equal((await escribir({ asunto: '   ', mensaje: 'Un mensaje suficiente.' }, ana.cookie)).status, 400);
  assert.equal((await escribir({ asunto: 'Hola', mensaje: '123456789' }, ana.cookie)).status, 400);
  assert.equal((await escribir({ asunto: 'Hola', mensaje: '   corto     ' }, ana.cookie)).status, 400);
  assert.equal(enviados.length, 0);
});

test('un correo de la cuenta que no vale como Reply-To sale sin él y lo dice', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const ana = await cuenta();
  await db.user.update({ where: { id: ana.id }, data: { email: 'ana"<x@y.es>@example.es' } });
  const res = await escribir({ asunto: 'Hola', mensaje: 'Un mensaje suficiente.' }, ana.cookie);
  assert.equal(res.status, 200);
  // Sin Reply-To propio, el motor cae en el buzón de Secretaría si lo hay: nunca en la dirección rara.
  assert.doesNotMatch(String(enviados[0].replyTo ?? ''), /x@y\.es/);
  assert.match(enviados[0].html, /sin dirección de respuesta/);
});
