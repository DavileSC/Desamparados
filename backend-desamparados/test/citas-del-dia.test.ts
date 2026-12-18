// «Ver quién viene»: las citas de un día de reparto. Se comprueba quién entra
// y, sobre todo, que no sale nada personal más allá del nombre.

import './fixtures/almacen-temporal.js';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { EstadoCita, OrigenSolicitud, Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { anioDeLaMesa } from '../src/services/procesion/zonas.service.js';
import { PASION, salida, idDeSalida } from './fixtures/salidas.js';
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
  await new Promise<void>((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
  await db.$disconnect();
});

const YEAR = await salida(PASION).then(anioDeLaMesa).catch(() => new Date().getFullYear());
const SUFIJO = `${process.pid}${Date.now() % 1_000_000}`;

const cookie = (id: number, rol: Role) => ({ Cookie: `${COOKIE_CMS}=${generateToken(id, rol)}` });
const pedir = async (ruta: string, quien?: { id: number; role: Role }) => {
  const r = await fetch(`${baseUrl}/api${ruta}`, { headers: quien ? cookie(quien.id, quien.role) : {} });
  const texto = await r.text();
  let json: any = null;
  try { json = texto ? JSON.parse(texto) : null; } catch { /* no era JSON */ }
  return { status: r.status, json };
};

async function escenario() {
  const salidaId = await idDeSalida(PASION);
  const dia = new Date(Date.UTC(2031, 2, 14));
  const turno = await db.turno.create({
    data: { fecha: dia, horaInicio: new Date(Date.UTC(2031, 2, 14, 18)), horaFin: new Date(Date.UTC(2031, 2, 14, 20)), salidaId },
  });
  const cuentas: number[] = [];
  const fichas: number[] = [];
  const nueva = async (nombre: string, apellidos: string, estado: EstadoCita, solicitud: { puesto: string | null; origen: OrigenSolicitud } | null) => {
    const cuenta = await crearUsuarioPrueba(Role.USER);
    cuentas.push(cuenta.id);
    const h = await db.hermano.create({
      data: {
        userId: cuenta.id, esTitular: true, nombre, apellidos: `${apellidos} ${SUFIJO}`, fechaNacimiento: new Date(Date.UTC(1990, 0, 1)),
        activo: true, email: cuenta.email, telefono: '600111222', dni: `CD${SUFIJO}${fichas.length}`,
      },
    });
    fichas.push(h.id);
    const cita = await db.cita.create({ data: { turnoId: turno.id, hermanoId: h.id, estado } });
    if (solicitud) await db.solicitud.create({ data: { year: YEAR, salidaId, ...solicitud, hermanoId: h.id, citaId: cita.id } });
    return cita;
  };
  const vino = await nueva('Zoe', 'Álvarez', EstadoCita.ATENDIDA, { puesto: 'Cirio', origen: OrigenSolicitud.MESA });
  const viene = await nueva('Ana', 'Álvarez', EstadoCita.RESERVADA, { puesto: null, origen: OrigenSolicitud.WEB });
  const anulo = await nueva('Beatriz', 'Zamora', EstadoCita.CANCELADA, null);
  const recoger = async () => {
    await db.solicitud.deleteMany({ where: { hermanoId: { in: fichas } } });
    await db.cita.deleteMany({ where: { turnoId: turno.id } });
    await db.turno.delete({ where: { id: turno.id } });
    await db.hermano.deleteMany({ where: { id: { in: fichas } } });
    for (const id of cuentas) await borrarUsuarioPrueba(id);
  };
  return { turno, vino, viene, anulo, recoger };
}

test('sin sesión, 401; un hermano sin cargo, 403; un cargo de la Junta, 200; un día que no existe, 404', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  const hermano = await crearUsuarioPrueba(Role.USER);
  const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
  try {
    const ruta = `/procesion/admin/turnos/${e.turno.id}/citas`;
    assert.equal((await pedir(ruta)).status, 401);
    assert.equal((await pedir(ruta, { id: hermano.id, role: Role.USER })).status, 403);
    assert.equal((await pedir(ruta, { id: secretaria.id, role: Role.SECRETARIA })).status, 200);
    assert.equal((await pedir('/procesion/admin/turnos/999999999/citas', { id: secretaria.id, role: Role.SECRETARIA })).status, 404);
  } finally {
    await e.recoger();
    await borrarUsuarioPrueba(hermano.id);
    await borrarUsuarioPrueba(secretaria.id);
  }
});

test('trae nombre, puesto, origen, estado y las anuladas, y nada personal más', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
  try {
    const { json } = await pedir(`/procesion/admin/turnos/${e.turno.id}/citas`, { id: secretaria.id, role: Role.SECRETARIA });
    assert.equal(json.length, 3);
    // Por apellidos y nombre: Ana y Zoe Álvarez, luego Zamora.
    assert.deepEqual(json.map((c: any) => c.id), [e.viene.id, e.vino.id, e.anulo.id]);
    for (const c of json) {
      assert.deepEqual(Object.keys(c).sort(), ['apuntadaEl', 'estado', 'id', 'nombre', 'origen', 'puesto']);
    }
    assert.equal(json[0].nombre, `Ana Álvarez ${SUFIJO}`);
    assert.equal(json[0].puesto, null);
    assert.equal(json[0].origen, 'WEB');
    assert.equal(json[0].estado, 'RESERVADA');
    assert.equal(json[1].puesto, 'Cirio');
    assert.equal(json[1].origen, 'MESA');
    assert.equal(json[1].estado, 'ATENDIDA');
    assert.equal(json[2].estado, 'CANCELADA');
    assert.equal(json[2].origen, null);
    assert.ok(!Number.isNaN(Date.parse(json[0].apuntadaEl)));
  } finally {
    await e.recoger();
    await borrarUsuarioPrueba(secretaria.id);
  }
});
