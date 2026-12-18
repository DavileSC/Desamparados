// Las cuentas de la tesorera contra MariaDB: saldos de caja y banco, traspasos,
// el resumen y el deshacer del mismo día (un apunte a mano y el cobro de un
// recibo, que vuelve a pendiente). La base de desarrollo trae datos: se mira
// siempre lo que cambia, no el valor absoluto.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { EstadoPago, MetodoPago, Role, TipoRecibo, TipoTransaccion } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { CuentasService } from '../src/services/cuentas.service.js';
import { ReciboService } from '../src/services/recibo.service.js';
import { aCentimos } from '../src/domain/sepa.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { SIN_DB } from './fixtures/sin-db.js';

let dbDisponible = false;
let server: Server;
let baseUrl: string;
let tesorera: { id: number };
let categoriaGasto: { id: number };
let categoriaIngreso: { id: number };
const apuntes: number[] = [];
const traspasos: number[] = [];
const recibos: number[] = [];
const hermanos: number[] = [];
const usuarios: number[] = [];
const ventasDeCaja: number[] = [];

const ayer = () => new Date(Date.now() - 26 * 3600_000);
const cookie = () => ({ Cookie: `${COOKIE_CMS}=${generateToken(tesorera.id, Role.TESORERIA)}`, 'Content-Type': 'application/json' });
const post = (ruta: string, cuerpo?: unknown) => fetch(`${baseUrl}/api/cuentas${ruta}`, { method: 'POST', headers: cookie(), body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const borrar = (ruta: string) => fetch(`${baseUrl}/api/cuentas${ruta}`, { method: 'DELETE', headers: cookie() });

async function apunte(datos: { tipo?: TipoTransaccion; importe: number; metodoPago: MetodoPago | null; createdAt?: Date; concepto?: string }) {
  const tipo = datos.tipo ?? TipoTransaccion.GASTO;
  const creado = await db.transaccion.create({
    data: {
      tipo, categoriaId: tipo === 'GASTO' ? categoriaGasto.id : categoriaIngreso.id, concepto: datos.concepto ?? 'Apunte de prueba de cuentas',
      importe: datos.importe, metodoPago: datos.metodoPago, ...(datos.createdAt ? { createdAt: datos.createdAt } : {}),
    },
  });
  apuntes.push(creado.id);
  return creado;
}

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (!dbDisponible) return;
  tesorera = await crearUsuarioPrueba(Role.TESORERIA);
  usuarios.push(tesorera.id);
  const sufijo = Date.now();
  categoriaGasto = await db.categoriaTransaccion.create({ data: { nombre: `Gasto cuentas ${sufijo}`, tipo: TipoTransaccion.GASTO } });
  categoriaIngreso = await db.categoriaTransaccion.create({ data: { nombre: `Ingreso cuentas ${sufijo}`, tipo: TipoTransaccion.INGRESO } });
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  if (dbDisponible) {
    await db.cajaVenta.deleteMany({ where: { id: { in: ventasDeCaja } } });
    await db.transaccion.deleteMany({ where: { OR: [{ id: { in: apuntes } }, { reciboId: { in: recibos } }] } });
    await db.traspasoCajaBanco.deleteMany({ where: { id: { in: traspasos } } });
    await db.recibo.deleteMany({ where: { id: { in: recibos } } });
    await db.hermano.deleteMany({ where: { id: { in: hermanos } } });
    await db.categoriaTransaccion.deleteMany({ where: { id: { in: [categoriaGasto.id, categoriaIngreso.id] } } });
    await db.auditLog.deleteMany({ where: { userId: { in: usuarios } } });
    for (const id of usuarios) await borrarUsuarioPrueba(id);
  }
  await db.$disconnect();
});

describe('saldos y traspasos', () => {
  test('el efectivo mueve la caja, lo demás el banco y un traspaso cambia el dinero de sitio', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const antes = await CuentasService.saldos();
    await apunte({ importe: 100, metodoPago: MetodoPago.EFECTIVO, tipo: TipoTransaccion.INGRESO });
    await apunte({ importe: 30, metodoPago: MetodoPago.EFECTIVO });
    await apunte({ importe: 10, metodoPago: MetodoPago.TRANSFERENCIA });
    await apunte({ importe: 5, metodoPago: null });
    const medio = await CuentasService.saldos();
    assert.deepEqual([medio.caja - antes.caja, medio.banco - antes.banco], [7000, -1500]);

    const respuesta = await post('/traspasos', { sentido: 'A_BANCO', importe: 40, nota: 'Ingreso de prueba' });
    assert.equal(respuesta.status, 201);
    traspasos.push(((await respuesta.json()) as { id: number }).id);
    const despues = await CuentasService.saldos();
    assert.deepEqual([despues.caja - medio.caja, despues.banco - medio.banco, despues.total - medio.total], [-4000, 4000, 0]);

    const sacar = await post('/traspasos', { sentido: 'A_CAJA', importe: 15.5 });
    traspasos.push(((await sacar.json()) as { id: number }).id);
    const final = await CuentasService.saldos();
    assert.deepEqual([final.caja - despues.caja, final.banco - despues.banco], [1550, -1550]);
  });

  test('el traspaso rechaza importes y fechas imposibles', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    for (const cuerpo of [
      { sentido: 'A_BANCO', importe: 0 }, { sentido: 'A_BANCO', importe: -3 }, { sentido: 'A_BANCO', importe: 1.234 },
      { sentido: 'DE_LADO', importe: 5 }, { sentido: 'A_CAJA', importe: 5, fecha: '2999-01-01' }, { sentido: 'A_CAJA', importe: 5, nota: '<b>' },
    ]) assert.equal((await post('/traspasos', cuerpo)).status, 400, JSON.stringify(cuerpo));
  });

  test('un traspaso se borra el mismo día y de otro día responde 409', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const hoy = await CuentasService.traspasar({ sentido: 'A_BANCO', importe: 12 }, { userId: tesorera.id });
    assert.equal((await borrar(`/traspasos/${hoy.id}`)).status, 200);
    assert.equal(await db.traspasoCajaBanco.count({ where: { id: hoy.id } }), 0);

    const viejo = await db.traspasoCajaBanco.create({ data: { fecha: ayer(), importe: 12, sentido: 'A_BANCO', createdAt: ayer() } });
    traspasos.push(viejo.id);
    assert.equal((await borrar(`/traspasos/${viejo.id}`)).status, 409);
    assert.equal(await db.traspasoCajaBanco.count({ where: { id: viejo.id } }), 1);
    assert.equal((await borrar('/traspasos/99999999')).status, 404);
  });
});

describe('el resumen', () => {
  test('trae los saldos, el año, quién debe y a lo más siete movimientos, con su deshacer', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const hoy = await apunte({ importe: 85, metodoPago: MetodoPago.EFECTIVO, concepto: 'Flores de prueba' });
    const viejo = await apunte({ importe: 20, metodoPago: MetodoPago.TRANSFERENCIA, createdAt: ayer(), concepto: 'Cera de ayer' });
    const traspaso = await CuentasService.traspasar({ sentido: 'A_BANCO', importe: 9 }, { userId: tesorera.id });
    traspasos.push(traspaso.id);

    const r = await (await fetch(`${baseUrl}/api/cuentas/resumen`, { headers: cookie() })).json() as Awaited<ReturnType<typeof CuentasService.resumen>>;
    assert.equal(r.anio, new Date().getFullYear());
    const s = r.saldos;
    assert.equal(aCentimos(s.total), aCentimos(s.caja) + aCentimos(s.banco));
    assert.ok(r.movimientos.length <= 7);
    assert.ok(r.deben.primeros.length <= 3);
    assert.match(r.deben.importe, /^-?\d+\.\d{2}$/);

    const porClave = new Map(r.movimientos.map((m) => [m.clave, m]));
    assert.equal(porClave.get(`apunte-${hoy.id}`)?.deshacer, 'apunte');
    assert.equal(porClave.get(`apunte-${hoy.id}`)?.donde, 'CAJA');
    assert.equal(porClave.get(`traspaso-${traspaso.id}`)?.deshacer, 'traspaso');
    assert.equal(porClave.get(`traspaso-${traspaso.id}`)?.donde, 'CAJA_A_BANCO');
    // El de ayer, si aún cabe entre los siete, no se puede deshacer.
    assert.notEqual(porClave.get(`apunte-${viejo.id}`)?.deshacer, 'apunte');
  });
});

describe('deshacer lo de hoy', () => {
  test('un apunte a mano se borra y deja su foto en la auditoría', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const a = await apunte({ importe: 33, metodoPago: MetodoPago.EFECTIVO });
    const respuesta = await post(`/apuntes/${a.id}/deshacer`);
    assert.equal(respuesta.status, 200);
    assert.equal(await db.transaccion.count({ where: { id: a.id } }), 0);
    const log = await db.auditLog.findFirst({ where: { action: 'TRANSACCION_ELIMINAR', entityId: String(a.id) } });
    assert.ok(log, 'queda anotado');
    assert.equal(log.userId, tesorera.id);
    assert.equal((await post(`/apuntes/${a.id}/deshacer`)).status, 404, 'ya no existe');
  });

  test('de otro día responde 409 y el apunte sigue', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const a = await apunte({ importe: 33, metodoPago: MetodoPago.EFECTIVO, createdAt: ayer() });
    assert.equal((await post(`/apuntes/${a.id}/deshacer`)).status, 409);
    assert.equal(await db.transaccion.count({ where: { id: a.id } }), 1);
  });

  test('lo de la caja de la tienda responde 409', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const a = await apunte({ importe: 18, metodoPago: MetodoPago.EFECTIVO, tipo: TipoTransaccion.INGRESO });
    const venta = await db.cajaVenta.create({ data: { total: 18, metodo: MetodoPago.EFECTIVO, transaccionId: a.id } });
    ventasDeCaja.push(venta.id);
    const respuesta = await post(`/apuntes/${a.id}/deshacer`);
    assert.equal(respuesta.status, 409);
    assert.match(((await respuesta.json()) as { error?: string }).error ?? '', /tienda/i);
    assert.equal(await db.transaccion.count({ where: { id: a.id } }), 1);
  });

  async function reciboCobrado(metodo: MetodoPago, { nacido = ayer() } = {}) {
    const usuario = await crearUsuarioPrueba(Role.USER);
    usuarios.push(usuario.id);
    const hermano = await db.hermano.create({
      data: { userId: usuario.id, nombre: 'María', apellidos: `López ${Date.now()}`, fechaNacimiento: new Date(Date.UTC(1990, 0, 1)), activo: true },
    });
    hermanos.push(hermano.id);
    const recibo = await db.recibo.create({
      data: { hermanoId: hermano.id, year: 2097, concepto: `Cuota de prueba ${Date.now()}`, importe: 30, tipo: TipoRecibo.CUOTA_HERMANO, estado: EstadoPago.PENDIENTE, createdAt: nacido },
    });
    recibos.push(recibo.id);
    await ReciboService.cobrarVarios({ ids: [recibo.id], metodoPago: metodo, nota: 'En mano' });
    const apuntado = await db.transaccion.findFirstOrThrow({ where: { reciboId: recibo.id } });
    return { recibo, apuntado };
  }

  test('el cobro de un recibo en mano se deshace: el recibo vuelve a pendiente, sin fecha ni forma de pago', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { recibo, apuntado } = await reciboCobrado(MetodoPago.EFECTIVO);

    const r = await (await fetch(`${baseUrl}/api/cuentas/resumen`, { headers: cookie() })).json() as Awaited<ReturnType<typeof CuentasService.resumen>>;
    const movimiento = r.movimientos.find((m) => m.clave === `apunte-${apuntado.id}`);
    assert.equal(movimiento?.deshacer, 'cobro');
    assert.match(movimiento?.detalle ?? '', /López/);

    assert.equal((await post(`/apuntes/${apuntado.id}/deshacer`)).status, 200);
    const despues = await db.recibo.findUniqueOrThrow({ where: { id: recibo.id } });
    assert.equal(despues.estado, EstadoPago.PENDIENTE);
    assert.equal(despues.fechaPago, null);
    assert.equal(despues.metodoPago, null);
    assert.equal(await db.transaccion.count({ where: { reciboId: recibo.id } }), 0);
    const log = await db.auditLog.findFirst({ where: { action: 'CUENTAS_COBRO_DESHACER', entityId: String(recibo.id) } });
    assert.equal(log?.userId, tesorera.id);
    // Y se puede volver a cobrar: es un recibo pendiente de verdad.
    await ReciboService.cobrarVarios({ ids: [recibo.id], metodoPago: MetodoPago.BIZUM });
    assert.equal((await db.recibo.findUniqueOrThrow({ where: { id: recibo.id } })).estado, EstadoPago.PAGADO);
  });

  test('un cobro devuelto después o con una comisión apuntada no se deshace', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { recibo, apuntado } = await reciboCobrado(MetodoPago.EFECTIVO);
    await apunte({ importe: 1, metodoPago: MetodoPago.EFECTIVO, concepto: 'Comisión de prueba' }).then((c) => db.transaccion.update({ where: { id: c.id }, data: { reciboId: recibo.id } }));
    const respuesta = await post(`/apuntes/${apuntado.id}/deshacer`);
    assert.equal(respuesta.status, 409);
    assert.equal((await db.recibo.findUniqueOrThrow({ where: { id: recibo.id } })).estado, EstadoPago.PAGADO);
  });

  test('un recibo que nació ya cobrado (la mesa de reparto) no se deshace', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { recibo, apuntado } = await reciboCobrado(MetodoPago.EFECTIVO, { nacido: new Date() });
    assert.equal((await post(`/apuntes/${apuntado.id}/deshacer`)).status, 409);
    assert.equal((await db.recibo.findUniqueOrThrow({ where: { id: recibo.id } })).estado, EstadoPago.PAGADO);
  });
});

describe('quién puede', () => {
  test('sin sesión, 401; con otro cargo, 403; y la tesorera, 200', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    assert.equal((await fetch(`${baseUrl}/api/cuentas/resumen`)).status, 401);
    const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
    usuarios.push(secretaria.id);
    const conSecretaria = { Cookie: `${COOKIE_CMS}=${generateToken(secretaria.id, Role.SECRETARIA)}`, 'Content-Type': 'application/json' };
    assert.equal((await fetch(`${baseUrl}/api/cuentas/resumen`, { headers: conSecretaria })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/cuentas/traspasos`, { method: 'POST', headers: conSecretaria, body: JSON.stringify({ sentido: 'A_BANCO', importe: 5 }) })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/cuentas/apuntes/1/deshacer`, { method: 'POST', headers: conSecretaria })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/cuentas/resumen`, { headers: cookie() })).status, 200);
  });
});
