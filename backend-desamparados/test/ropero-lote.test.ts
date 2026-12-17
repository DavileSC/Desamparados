// test/ropero-lote.test.ts
//
// Alta del ropero por tallas (docs/ropero-alta-por-tallas.md): la siguiente
// prenda de cada talla sigue desde el número más alto, aunque haya huecos.
// Se sondea el servidor real; necesita MariaDB.

import './fixtures/almacen-temporal.js';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { SIN_DB } from './fixtures/sin-db.js';

let server: Server;
let baseUrl: string;
let dbDisponible = false;
const usuarios: Partial<Record<Role, number>> = {};
// Una talla propia de la prueba para no tocar las del ropero real.
const TALLA = `Z${Date.now().toString(36).toUpperCase().slice(-8)}`;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<'t'>((resolve) => setTimeout(() => resolve('t'), 3000).unref());
  dbDisponible = (await Promise.race([db.$queryRaw`SELECT 1`.then(() => 'ok').catch(() => 'e'), timeout])) === 'ok';
  if (!dbDisponible) return;
  for (const rol of [Role.USER, Role.ALBACERIA]) usuarios[rol] = (await crearUsuarioPrueba(rol)).id;
});

after(async () => {
  server.close();
  if (dbDisponible) await db.prenda.deleteMany({ where: { numero: { startsWith: `${TALLA}-` } } });
  for (const id of Object.values(usuarios)) await borrarUsuarioPrueba(id);
  await db.$disconnect();
});

const como = (rol: Role, ruta: string, metodo = 'GET', cuerpo?: unknown) =>
  fetch(`${baseUrl}/api/ropero${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Cookie: `${COOKIE_CMS}=${generateToken(usuarios[rol]!, rol)}` },
    ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
  });

describe('alta por tallas', () => {
  test('sin sesión 401 y un hermano raso 403', async (t) => {
    assert.equal((await fetch(`${baseUrl}/api/ropero/prendas/ultimas?tipo=TUNICA`)).status, 401);
    if (!dbDisponible) return t.skip(SIN_DB);
    assert.equal((await como(Role.USER, '/prendas/ultimas?tipo=TUNICA')).status, 403);
    assert.equal((await como(Role.USER, '/prendas/lote', 'POST', { tipo: 'TUNICA', tallas: [{ talla: TALLA, cantidad: 1 }] })).status, 403);
  });

  test('valida la forma: talla, cantidad, repetidas y vacío', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const lote = (tallas: unknown) => como(Role.ALBACERIA, '/prendas/lote', 'POST', { tipo: 'TUNICA', tallas });
    assert.equal((await lote([])).status, 400);
    assert.equal((await lote([{ talla: 'm', cantidad: 1 }])).status, 400);
    assert.equal((await lote([{ talla: TALLA, cantidad: 0 }])).status, 400);
    assert.equal((await lote([{ talla: TALLA, cantidad: 501 }])).status, 400);
    assert.equal((await lote([{ talla: TALLA, cantidad: 1.5 }])).status, 400);
    assert.equal((await lote([{ talla: TALLA, cantidad: 1 }, { talla: TALLA, cantidad: 2 }])).status, 400);
    assert.equal((await como(Role.ALBACERIA, '/prendas/ultimas?tipo=XX')).status, 400);
    assert.equal(await db.prenda.count({ where: { numero: { startsWith: `${TALLA}-` } } }), 0);
  });

  test('empieza en 1 y sigue desde el número más alto, con huecos', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const primera = await como(Role.ALBACERIA, '/prendas/lote', 'POST', { tipo: 'TUNICA', tallas: [{ talla: TALLA, cantidad: 3 }] });
    assert.equal(primera.status, 201, await primera.clone().text());
    assert.deepEqual(await primera.json(), [{ talla: TALLA, desde: 1, hasta: 3 }]);

    // Un hueco: sin la 2 quedan 2 prendas, pero la más alta sigue siendo la 3.
    await db.prenda.deleteMany({ where: { tipo: 'TUNICA', numero: `${TALLA}-2` } });
    const ultimas = await (await como(Role.ALBACERIA, '/prendas/ultimas?tipo=TUNICA')).json() as { talla: string; ultimo: number; total: number }[];
    assert.deepEqual(ultimas.find((u) => u.talla === TALLA), { talla: TALLA, ultimo: 3, total: 2 });

    const segunda = await como(Role.ALBACERIA, '/prendas/lote', 'POST', { tipo: 'TUNICA', tallas: [{ talla: TALLA, cantidad: 2 }] });
    assert.deepEqual(await segunda.json(), [{ talla: TALLA, desde: 4, hasta: 5 }]);
    const guardada = await db.prenda.findUnique({ where: { tipo_numero: { tipo: 'TUNICA', numero: `${TALLA}-5` } } });
    assert.equal(guardada?.estado, 'DISPONIBLE');
    assert.equal(guardada?.talla, TALLA);
  });

  test('dos altas a la vez no duplican números: o las dos salen seguidas o una da 409', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const talla = `${TALLA}C`;
    try {
      const pedir = () => como(Role.ALBACERIA, '/prendas/lote', 'POST', { tipo: 'CAPIROTE', tallas: [{ talla, cantidad: 40 }] });
      const respuestas = await Promise.all([pedir(), pedir()]);
      const estados = respuestas.map((r) => r.status).sort();
      assert.ok(estados.includes(201), `al menos una sale: ${estados}`);
      assert.ok(estados.every((e) => e === 201 || e === 409), `solo 201 o 409: ${estados}`);
      const total = await db.prenda.count({ where: { tipo: 'CAPIROTE', numero: { startsWith: `${talla}-` } } });
      assert.equal(total, estados.filter((e) => e === 201).length * 40, 'la que da 409 no deja nada a medias');
    } finally {
      await db.prenda.deleteMany({ where: { numero: { startsWith: `${talla}-` } } });
    }
  });
});
