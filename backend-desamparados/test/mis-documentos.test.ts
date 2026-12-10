// test/mis-documentos.test.ts
//
// La foto y el certificado de bautismo desde el perfil del hermano: subirlos,
// verlos y cambiarlos en la ficha propia o en la de alguien a cargo, con las
// mismas reglas que el alta; y que con el número oculto la ficha no trae el
// puesto habitual.
//
// El primer import aísla storage/ en una carpeta temporal.

import './fixtures/almacen-temporal.js';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import sharp from 'sharp';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_HERMANO } from '../src/utils/cookies.js';
import { privateStorageDir } from '../src/middleware/upload.middleware.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { ponerNumeroVisible } from './fixtures/numero-visible.js';
import { SIN_DB } from './fixtures/sin-db.js';

let dbDisponible = false;
let server: Server;
let baseUrl: string;
let restaurarNumero: (() => Promise<void>) | null = null;
const usuarios: number[] = [];
const fichas: number[] = [];

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const enDisco = (nombre: string) => fs.existsSync(path.join(privateStorageDir, nombre));

before(async () => {
  fs.mkdirSync(privateStorageDir, { recursive: true });
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
});

after(async () => {
  if (dbDisponible) {
    await restaurarNumero?.();
    await db.auditLog.deleteMany({ where: { OR: [{ userId: { in: usuarios } }, { entityType: 'hermano', entityId: { in: fichas.map(String) } }] } });
    await db.hermano.deleteMany({ where: { id: { in: fichas } } });
    for (const id of usuarios) await borrarUsuarioPrueba(id);
  }
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  await db.$disconnect();
});

const cookie = (userId: number) => `${COOKIE_HERMANO}=${generateToken(userId, Role.USER, false, 'hermanos')}`;
const ver = (userId: number, ruta: string) => fetch(`${baseUrl}${ruta}`, { headers: { Cookie: cookie(userId) } });
const subir = (userId: number, ruta: string, campo: string, contenido: Buffer | string, nombre: string) => {
  const formulario = new FormData();
  formulario.append(campo, new Blob([new Uint8Array(typeof contenido === 'string' ? Buffer.from(contenido) : contenido)]), nombre);
  return fetch(`${baseUrl}${ruta}`, { method: 'PUT', headers: { Cookie: cookie(userId) }, body: formulario });
};
const jpg = (color = '#a03d44') =>
  sharp({ create: { width: 40, height: 40, channels: 3, background: color } })
    .withMetadata({ exif: { IFD0: { Copyright: 'rastro' } } }).jpeg().toBuffer();

async function escenario() {
  const usuario = await crearUsuarioPrueba(Role.USER);
  const ajeno = await crearUsuarioPrueba(Role.USER);
  usuarios.push(usuario.id, ajeno.id);
  const marca = Date.now().toString(36);
  const titular = await db.hermano.create({
    data: { userId: usuario.id, nombre: 'Rocío', apellidos: `Doc${marca} Vega`, primerApellido: `Doc${marca}`, segundoApellido: 'Vega', fechaNacimiento: new Date(Date.UTC(1980, 3, 2)), activo: true, esTitular: true, puesto: 'Vara' },
  });
  const menor = await db.hermano.create({
    data: { userId: usuario.id, nombre: 'Pablo', apellidos: `Doc${marca} Vega`, fechaNacimiento: new Date(Date.UTC(2014, 5, 1)), activo: true, esTitular: false, parentesco: 'HIJO' },
  });
  fichas.push(titular.id, menor.id);
  return { usuario, ajeno, titular, menor };
}

describe('foto y certificado desde el perfil', () => {
  test('se suben a la ficha propia y a la de un menor a cargo; la foto sale en WebP y sin metadatos', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const e = await escenario();

    const foto = await subir(e.usuario.id, `/api/hermanos/mis-perfiles/${e.titular.id}/foto`, 'foto', await jpg(), 'yo.JPG');
    assert.equal(foto.status, 200, await foto.clone().text());
    const certificado = await subir(e.usuario.id, `/api/hermanos/mis-perfiles/${e.titular.id}/certificado-bautismo`, 'certificadoBautismo', PDF, 'partida.pdf');
    assert.equal(certificado.status, 200, await certificado.clone().text());
    const delMenor = await subir(e.usuario.id, `/api/hermanos/mis-perfiles/${e.menor.id}/foto`, 'foto', await jpg(), 'pablo.jpg');
    assert.equal(delMenor.status, 200);

    const guardada = await db.hermano.findUniqueOrThrow({ where: { id: e.titular.id } });
    assert.match(guardada.foto ?? '', /^[a-f0-9]{32}\.webp$/);
    assert.match(guardada.certificadoBautismo ?? '', /^[a-f0-9]{32}\.pdf$/);
    const metadatos = await sharp(fs.readFileSync(path.join(privateStorageDir, guardada.foto!))).metadata();
    assert.equal(metadatos.format, 'webp');
    assert.equal(metadatos.exif, undefined, 'sin EXIF');
    assert.match((await db.hermano.findUniqueOrThrow({ where: { id: e.menor.id } })).foto ?? '', /\.webp$/);
  });

  test('el anterior se borra del disco y el GET devuelve el nuevo con sus cabeceras', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const e = await escenario();
    const ruta = `/api/hermanos/mis-perfiles/${e.titular.id}/certificado-bautismo`;

    assert.equal((await ver(e.usuario.id, ruta)).status, 404, 'sin certificado, 404');

    await subir(e.usuario.id, ruta, 'certificadoBautismo', PDF, 'a.pdf');
    const primero = (await db.hermano.findUniqueOrThrow({ where: { id: e.titular.id } })).certificadoBautismo!;
    assert.ok(enDisco(primero));

    await subir(e.usuario.id, ruta, 'certificadoBautismo', await jpg(), 'b.jpg');
    const segundo = (await db.hermano.findUniqueOrThrow({ where: { id: e.titular.id } })).certificadoBautismo!;
    assert.notEqual(segundo, primero);
    assert.ok(!enDisco(primero), 'el anterior sigue en el disco');
    assert.ok(enDisco(segundo));

    const res = await ver(e.usuario.id, ruta);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/webp');
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('content-disposition'), 'inline');
    assert.ok((await res.arrayBuffer()).byteLength > 0);

    // Un PDF se sirve como PDF.
    await subir(e.usuario.id, ruta, 'certificadoBautismo', PDF, 'c.pdf');
    assert.equal((await ver(e.usuario.id, ruta)).headers.get('content-type'), 'application/pdf');
  });

  test('una ficha de otra cuenta, ni subir ni ver; y sin sesión, 401', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const e = await escenario();
    const antes = new Set(fs.readdirSync(privateStorageDir));
    for (const [ruta, campo] of [['foto', 'foto'], ['certificado-bautismo', 'certificadoBautismo']] as const) {
      const url = `/api/hermanos/mis-perfiles/${e.titular.id}/${ruta}`;
      assert.equal((await subir(e.ajeno.id, url, campo, await jpg(), 'x.jpg')).status, 403);
      assert.equal((await ver(e.ajeno.id, url)).status, 403);
      assert.equal((await fetch(`${baseUrl}${url}`)).status, 401);
    }
    assert.deepEqual(new Set(fs.readdirSync(privateStorageDir)), antes, 'no se ha guardado nada');
    assert.equal((await db.hermano.findUniqueOrThrow({ where: { id: e.titular.id } })).foto, null);
    // Una ficha que no existe responde igual que una ajena.
    assert.equal((await ver(e.usuario.id, '/api/hermanos/mis-perfiles/999999999/foto')).status, 403);
  });

  test('un tipo falso, una extensión que no cuadra o un campo equivocado se rechazan sin dejar nada', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const e = await escenario();
    const antes = new Set(fs.readdirSync(privateStorageDir));
    const url = `/api/hermanos/mis-perfiles/${e.titular.id}`;

    // Texto con extensión de imagen.
    const falso = await subir(e.usuario.id, `${url}/foto`, 'foto', 'esto no es una foto', 'falsa.jpg');
    assert.equal(falso.status, 400);
    // Un PDF no es una foto.
    assert.equal((await subir(e.usuario.id, `${url}/foto`, 'foto', PDF, 'foto.pdf')).status, 400);
    // Un PNG con extensión .jpg: el contenido no corresponde con la extensión.
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#000' } }).png().toBuffer();
    assert.equal((await subir(e.usuario.id, `${url}/foto`, 'foto', png, 'raro.jpg')).status, 400);
    // Un Word no es un certificado.
    assert.equal((await subir(e.usuario.id, `${url}/certificado-bautismo`, 'certificadoBautismo', 'x', 'partida.docx')).status, 400);
    // El campo tiene que ser el de la ruta.
    assert.equal((await subir(e.usuario.id, `${url}/foto`, 'certificadoBautismo', await jpg(), 'x.jpg')).status, 400);

    assert.deepEqual(new Set(fs.readdirSync(privateStorageDir)), antes, 'los rechazados no se quedan en el disco');
    const ficha = await db.hermano.findUniqueOrThrow({ where: { id: e.titular.id } });
    assert.equal(ficha.foto, null);
    assert.equal(ficha.certificadoBautismo, null);
  });

  test('sin antivirus cuando es obligatorio, 503 y nada guardado', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const e = await escenario();
    const antes = process.env.CLAMAV_REQUIRED;
    const host = process.env.CLAMAV_HOST;
    delete process.env.CLAMAV_HOST;
    process.env.CLAMAV_REQUIRED = 'true';
    const ficheros = new Set(fs.readdirSync(privateStorageDir));
    try {
      const res = await subir(e.usuario.id, `/api/hermanos/mis-perfiles/${e.titular.id}/foto`, 'foto', await jpg(), 'yo.jpg');
      assert.equal(res.status, 503);
      assert.deepEqual(new Set(fs.readdirSync(privateStorageDir)), ficheros);
    } finally {
      if (antes === undefined) delete process.env.CLAMAV_REQUIRED; else process.env.CLAMAV_REQUIRED = antes;
      if (host !== undefined) process.env.CLAMAV_HOST = host;
    }
  });
});

describe('el puesto habitual, con el número oculto', () => {
  test('mis-perfiles no trae puesto ni número apagado el ajuste, y sí encendido', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const e = await escenario();
    await db.hermano.update({ where: { id: e.titular.id }, data: { numeroHermano: 987001 } });
    const leer = async () => {
      const res = await ver(e.usuario.id, '/api/hermanos/mis-perfiles');
      const { data } = await res.json() as { data: { id: number; puesto: string | null; numeroHermano: number | null }[] };
      return data.find((f) => f.id === e.titular.id)!;
    };

    restaurarNumero = await ponerNumeroVisible(false);
    const oculta = await leer();
    assert.equal(oculta.puesto, null);
    assert.equal(oculta.numeroHermano, null);

    await ponerNumeroVisible(true);
    const visible = await leer();
    assert.equal(visible.puesto, 'Vara');
    assert.equal(visible.numeroHermano, 987001);
  });
});
