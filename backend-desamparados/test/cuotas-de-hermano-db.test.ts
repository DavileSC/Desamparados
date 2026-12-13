// Los importes de la cuota de hermano por edad, por HTTP contra MariaDB: los
// lleva Tesorería (y quien tiene sus permisos); Secretaría no. Vacíos de
// partida, y un importe de 0 o con tres decimales no vale.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { CLAVE_CUOTAS_DE_HERMANO } from '../src/services/cuotas-de-hermano.service.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { SIN_DB } from './fixtures/sin-db.js';

let dbDisponible = false;
let server: Server;
let baseUrl: string;

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  await db.$disconnect();
});

const cookieDe = (userId: number, role: Role) => ({ Cookie: `${COOKIE_CMS}=${generateToken(userId, role)}`, 'Content-Type': 'application/json' });

test('Tesorería pone los importes de la cuota por edad; vacíos de partida; Secretaría no los toca', async (t) => {
  if (!dbDisponible) { t.skip(SIN_DB); return; }
  const antes = await db.configuracion.findUnique({ where: { key: CLAVE_CUOTAS_DE_HERMANO } });
  await db.configuracion.deleteMany({ where: { key: CLAVE_CUOTAS_DE_HERMANO } });
  const tesoreria = await crearUsuarioPrueba(Role.TESORERIA);
  const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
  const url = `${baseUrl}/api/cms/cuotas-de-hermano`;
  try {
    const vacios = await fetch(url, { headers: cookieDe(tesoreria.id, Role.TESORERIA) });
    assert.equal(vacios.status, 200);
    assert.deepEqual(await vacios.json(), { mayorDe11: null, hasta11: null });

    const guardar = (role: Role, userId: number, body: unknown) =>
      fetch(url, { method: 'PUT', headers: cookieDe(userId, role), body: JSON.stringify(body) });
    // Secretaría los lee (los necesita para el alta en la mesa), pero no los toca.
    assert.equal((await fetch(url, { headers: cookieDe(secretaria.id, Role.SECRETARIA) })).status, 200);
    assert.equal((await guardar(Role.SECRETARIA, secretaria.id, { mayorDe11: 30, hasta11: 15 })).status, 403);
    assert.equal((await guardar(Role.TESORERIA, tesoreria.id, { mayorDe11: 0, hasta11: 15 })).status, 400);
    assert.equal((await guardar(Role.TESORERIA, tesoreria.id, { mayorDe11: 30.125, hasta11: 15 })).status, 400);

    const bien = await guardar(Role.TESORERIA, tesoreria.id, { mayorDe11: 30, hasta11: null });
    assert.equal(bien.status, 200);
    const leidos = await fetch(url, { headers: cookieDe(tesoreria.id, Role.TESORERIA) });
    assert.deepEqual(await leidos.json(), { mayorDe11: 30, hasta11: null });
  } finally {
    await db.configuracion.deleteMany({ where: { key: CLAVE_CUOTAS_DE_HERMANO } });
    if (antes) await db.configuracion.create({ data: antes });
    await db.auditLog.deleteMany({ where: { userId: tesoreria.id } });
    await borrarUsuarioPrueba(tesoreria.id);
    await borrarUsuarioPrueba(secretaria.id);
  }
});
