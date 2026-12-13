// Apuntar a la familia desde el asistente del primer acceso: el alta de «Mi
// familia» con la cuota del titular y sin paso de cuota. Lo apuntado va a
// Solicitudes (`activo: false`) y no frena «Confirmar mi ficha».

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomInt } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_HERMANO } from '../src/utils/cookies.js';
import { PRIMER_ACCESO_PENDIENTE } from '../src/middleware/session.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { encenderModulos } from './fixtures/modulos.js';
import { SIN_DB } from './fixtures/sin-db.js';

let dbDisponible = false;
let server: Server;
let baseUrl: string;
let restaurarModulos: (() => Promise<void>) | null = null;

const IBAN = 'ES9121000418450200051332';
const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';
const sufijo = `${Date.now().toString(36)}${randomInt(0, 1e6).toString(36)}`;
let siguienteDni = 70_000_000 + randomInt(0, 900_000);
const nuevoDni = () => { const n = siguienteDni++; return `${String(n).padStart(8, '0')}${LETRAS[n % 23]}`; };
const correosAdultos: string[] = [];

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (dbDisponible) restaurarModulos = await encenderModulos(['area-hermanos', 'alta-web', 'remesas']);
});

after(async () => {
  if (restaurarModulos) await restaurarModulos();
  await new Promise<void>((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
  await db.$disconnect();
});

/** Una cuenta del censo importado con su ficha titular completa, domiciliada o no. */
async function escenario(pendiente = true, cuota: { domiciliada: boolean } = { domiciliada: true }) {
  const cuenta = await crearUsuarioPrueba();
  await db.user.update({ where: { id: cuenta.id }, data: { primerAccesoPendiente: pendiente } });
  const titular = await db.hermano.create({
    data: {
      userId: cuenta.id, nombre: 'Antonio', apellidos: 'Ruiz Montes', primerApellido: 'Ruiz', email: cuenta.email, telefono: '600000000',
      direccion: 'Calle Lagunillas 34', codigoPostal: '29012', poblacion: 'Málaga', activo: true, sexo: 'HOMBRE', estadoCivil: 'CASADO',
      esTitular: true, dni: cuenta.dni, fechaNacimiento: new Date(Date.UTC(1980, 0, 1)), fechaBautismo: new Date(Date.UTC(1980, 2, 1)),
      ...(cuota.domiciliada
        ? { formaPagoPref: 'DOMICILIACION' as const, iban: IBAN, titularidadCuenta: 'PROPIA' as const, titularCuenta: 'Antonio Ruiz Montes' }
        : { formaPagoPref: 'EFECTIVO' as const }),
    },
  });
  const recoger = async () => {
    // Las cuentas de los adultos apuntados cuelgan de esta.
    const adultos = await db.user.findMany({ where: { altaFamiliarDeId: cuenta.id }, select: { id: true } });
    for (const { id } of adultos) {
      await db.hermano.deleteMany({ where: { userId: id } });
      await db.auditLog.deleteMany({ where: { userId: id } });
      await borrarUsuarioPrueba(id);
    }
    await db.hermano.deleteMany({ where: { userId: cuenta.id } });
    await db.auditLog.deleteMany({ where: { userId: cuenta.id } });
    await borrarUsuarioPrueba(cuenta.id);
  };
  const sesion = `${COOKIE_HERMANO}=${generateToken(cuenta.id, cuenta.role, false, 'hermanos')}`;
  return { cuenta, titular, recoger, sesion };
}

const pedir = (ruta: string, cookie: string, metodo = 'POST', cuerpo?: unknown) => fetch(`${baseUrl}${ruta}`, {
  method: metodo,
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});

const menor = (extra = {}) => ({ nombre: 'Pablo', parentesco: 'HIJO', fechaNacimiento: '2016-05-01', ...extra });
const adulto = () => {
  const email = `maria-${correosAdultos.length}-${sufijo}@ejemplo.test`;
  correosAdultos.push(email);
  return {
    nombre: 'María', primerApellido: 'Martín', dni: nuevoDni(), email, parentesco: 'CONYUGE',
    fechaNacimiento: '1982-03-14', sexo: 'MUJER', estadoCivil: 'CASADO',
  };
};
const URL_FAMILIA = '/api/hermanos/primer-acceso/familia';

test('una cuenta pendiente apunta a un menor y a un adulto: quedan pendientes y con la cuota del titular', async (t) => {
  if (!dbDisponible) { t.skip(SIN_DB); return; }
  const e = await escenario();
  try {
    const res = await pedir(URL_FAMILIA, e.sesion, 'POST', { menores: [menor()], adultos: [adulto()] });
    assert.equal(res.status, 201, await res.clone().text());
    const cuerpo = await res.json() as { menores: number; adultos: number };
    assert.deepEqual([cuerpo.menores, cuerpo.adultos], [1, 1]);

    const hijo = await db.hermano.findFirstOrThrow({ where: { userId: e.cuenta.id, nombre: 'Pablo' } });
    assert.equal(hijo.activo, false);
    assert.equal(hijo.formaPagoPref, 'DOMICILIACION');
    assert.equal(hijo.iban, IBAN);
    // «Propia» de un hermano activo queda como cuenta de un familiar hermano.
    assert.equal(hijo.titularidadCuenta, 'FAMILIAR_HERMANO');

    const cuentaAdulto = await db.user.findFirstOrThrow({ where: { altaFamiliarDeId: e.cuenta.id }, select: { hermanos: true } });
    assert.equal(cuentaAdulto.hermanos.length, 1);
    assert.equal(cuentaAdulto.hermanos[0].activo, false);
    assert.equal(cuentaAdulto.hermanos[0].iban, IBAN);
  } finally {
    await e.recoger();
  }
});

test('sin domiciliación en el titular, la cuota de lo apuntado es en efectivo; el pago del cuerpo no se usa', async (t) => {
  if (!dbDisponible) { t.skip(SIN_DB); return; }
  const e = await escenario(true, { domiciliada: false });
  try {
    const res = await pedir(URL_FAMILIA, e.sesion, 'POST', {
      menores: [menor()],
      pago: { forma: 'DOMICILIACION', iban: IBAN, titularidad: 'PROPIA' },
    });
    assert.equal(res.status, 201, await res.clone().text());
    const hijo = await db.hermano.findFirstOrThrow({ where: { userId: e.cuenta.id, nombre: 'Pablo' } });
    assert.equal(hijo.formaPagoPref, 'EFECTIVO');
    assert.equal(hijo.iban, null);
  } finally {
    await e.recoger();
  }
});

test('con la revisión ya hecha, apuntar desde el asistente responde 409', async (t) => {
  if (!dbDisponible) { t.skip(SIN_DB); return; }
  const e = await escenario(false);
  try {
    const res = await pedir(URL_FAMILIA, e.sesion, 'POST', { menores: [menor()] });
    assert.equal(res.status, 409);
    assert.match((await res.json() as { error: string }).error, /revisión ya está hecha/);
    assert.equal(await db.hermano.count({ where: { userId: e.cuenta.id, nombre: 'Pablo' } }), 0);
  } finally {
    await e.recoger();
  }
});

test('lo apuntado no frena confirmar: la ficha se confirma y lo nuevo sigue pendiente', async (t) => {
  if (!dbDisponible) { t.skip(SIN_DB); return; }
  const e = await escenario();
  try {
    assert.equal((await pedir(URL_FAMILIA, e.sesion, 'POST', { menores: [menor()] })).status, 201);
    const confirmar = await pedir('/api/hermanos/primer-acceso/confirmar', e.sesion, 'POST', { aceptarPolitica: true, autorizaImagen: false, autorizaImagenMenores: false });
    assert.equal(confirmar.status, 200, await confirmar.clone().text());
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: e.cuenta.id } })).primerAccesoPendiente, false);
    assert.equal((await db.hermano.findFirstOrThrow({ where: { userId: e.cuenta.id, nombre: 'Pablo' } })).activo, false);
  } finally {
    await e.recoger();
  }
});

test('el certificado de bautismo se abre a la cuenta pendiente; el resto del área sigue cerrado', async (t) => {
  if (!dbDisponible) { t.skip(SIN_DB); return; }
  const e = await escenario();
  try {
    // Sin certificado guardado puede dar 404, pero no el 403 de la revisión.
    const ver = await pedir(`/api/hermanos/mis-perfiles/${e.titular.id}/certificado-bautismo`, e.sesion, 'GET');
    assert.notEqual(ver.status, 403);
    const poner = await pedir(`/api/hermanos/mis-perfiles/${e.titular.id}/certificado-bautismo`, e.sesion, 'PUT');
    assert.notEqual(poner.status, 403);

    // La foto no la usa la revisión: sigue cerrada.
    for (const [metodo, ruta] of [['GET', `/api/hermanos/mis-perfiles/${e.titular.id}/foto`], ['PUT', `/api/hermanos/mis-perfiles/${e.titular.id}/foto`], ['GET', '/api/recibos/mis-recibos']]) {
      const res = await pedir(ruta, e.sesion, metodo);
      assert.equal(res.status, 403, `${metodo} ${ruta}`);
      assert.equal((await res.json() as { error?: string }).error, PRIMER_ACCESO_PENDIENTE);
    }
  } finally {
    await e.recoger();
  }
});
