// El alta de Secretaría en CMS → Hermanos contra MariaDB: un adulto (con y sin
// correo, con menores), solo menores con un tutor del censo o nuevo, los 409,
// las edades y el documento de los menores, el número oculto y visible, las
// invitaciones y el aviso al tutor, los permisos, y que si falla a mitad no
// queda nada a medias. Cada prueba siembra lo suyo y lo recoge al terminar.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { ponerTransporte } from '../src/services/correos/envio.js';
import { PrimerAccesoService } from '../src/services/primer-acceso.service.js';
import { ModulosService } from '../src/services/modulos.service.js';
import { AltaEnSecretariaService } from '../src/services/hermanos/alta-en-secretaria.service.js';
import { ACCIONES_AUDITORIA } from '../src/services/auditoria.service.js';
import { CUENTA_CENSO_IMPORTADO } from '../src/domain/cuenta-de-custodia.js';
import { cuentaDeCustodia } from '../src/services/censo-hoja.service.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { encenderModulos } from './fixtures/modulos.js';
import { ponerNumeroVisible } from './fixtures/numero-visible.js';
import { SIN_DB } from './fixtures/sin-db.js';

let dbDisponible = false;
let server: Server;
let baseUrl: string;
let restaurarModulos: (() => Promise<void>) | null = null;
const enviados: { to?: unknown; subject?: unknown; html?: unknown }[] = [];
const pausaAntes = process.env.COMUNICADOS_PAUSA_MS;

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  ponerTransporte({ sendMail: async (correo) => { enviados.push(correo); } });
  process.env.COMUNICADOS_PAUSA_MS = '0';
  if (dbDisponible) restaurarModulos = await encenderModulos(['area-hermanos', 'remesas']);
});

after(async () => {
  await restaurarModulos?.();
  ponerTransporte(undefined);
  if (pausaAntes === undefined) delete process.env.COMUNICADOS_PAUSA_MS;
  else process.env.COMUNICADOS_PAUSA_MS = pausaAntes;
  await new Promise<void>((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
  await db.$disconnect();
});

// --- Datos de prueba ------------------------------------------------------------

const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';
let serie = 0;
const dniNuevo = () => {
  const n = 30_000_000 + Math.floor(Math.random() * 50_000_000) + (serie += 1);
  return `${n}${LETRAS[n % 23]}`;
};
const correoNuevo = () => `alta-${Date.now()}-${process.pid}-${(serie += 1)}@ejemplo.test`;
const IBAN = 'ES9121000418450200051332';
const haceAnios = (anios: number) => `${new Date().getUTCFullYear() - anios}-03-15`;

const adultoBase = (extra: Record<string, unknown> = {}) => ({
  nombre: 'Rafael', primerApellido: 'Alta', segundoApellido: 'Secretaría', dni: dniNuevo(), fechaNacimiento: '1980-05-10',
  sexo: 'HOMBRE', estadoCivil: 'CASADO', telefono: '600111222', email: correoNuevo(),
  direccion: 'Calle Lagunillas 34', poblacion: 'Málaga', codigoPostal: '29012', provincia: 'Málaga',
  pago: { forma: 'EFECTIVO' }, ...extra,
});
const menorBase = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  nombre: 'Lucía', primerApellido: 'Alta', fechaNacimiento: haceAnios(10), parentesco: 'HIJO', ...extra,
});
const tutorNuevoBase = (extra: Record<string, unknown> = {}) => ({
  nombre: 'Tomás', primerApellido: 'Tutor', dni: dniNuevo(), telefono: '600333444', email: correoNuevo(), ...extra,
});

/** Quien firma, una sesión por rol y lo que hay que recoger al terminar. */
async function escenario() {
  const staff = await crearUsuarioPrueba(Role.SECRETARIA);
  const creadas: { fichas: number[]; correos: string[]; dnis: string[]; usuarios: number[] } = { fichas: [], correos: [], dnis: [], usuarios: [] };
  const custodiaAntes = await db.user.findUnique({ where: { email: CUENTA_CENSO_IMPORTADO.email }, select: { id: true } });
  const sesion = (usuario: { id: number }, rol: Role = Role.SECRETARIA) => `${COOKIE_CMS}=${generateToken(usuario.id, rol, false, 'cms')}`;
  /** Lo que se crea se apunta para recogerlo: las fichas de la respuesta, los correos y documentos que mandamos. */
  const apuntar = (cuerpo: { adulto?: Record<string, unknown>; tutor?: { nuevo?: Record<string, unknown> }; menores?: Record<string, unknown>[] }, hermanoIds: number[] = []) => {
    creadas.fichas.push(...hermanoIds);
    for (const p of [cuerpo.adulto, cuerpo.tutor?.nuevo, ...(cuerpo.menores ?? [])]) {
      if (typeof p?.email === 'string') creadas.correos.push(p.email);
      if (typeof p?.dni === 'string') creadas.dnis.push(p.dni);
    }
  };
  const pedir = async (cuerpo: object, cookie = sesion(staff)) => {
    const res = await fetch(`${baseUrl}/api/hermanos/admin/alta`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(cuerpo),
    });
    const json = await res.json() as { hermanoIds?: number[]; titularId?: number | null; correo?: string };
    apuntar(cuerpo, json.hermanoIds);
    return { status: res.status, json };
  };
  const recoger = async () => {
    await PrimerAccesoService.esperarCola();
    const dnis = creadas.dnis.map((d) => d.toUpperCase());
    await db.hermano.deleteMany({ where: { OR: [{ id: { in: creadas.fichas } }, { dni: { in: dnis } }] } });
    await db.user.deleteMany({ where: { OR: [{ email: { in: creadas.correos } }, { dni: { in: dnis } }, { id: { in: creadas.usuarios } }] } });
    await db.auditLog.deleteMany({ where: { userId: staff.id } });
    await borrarUsuarioPrueba(staff.id);
    // La custodia solo se va si la creó esta prueba y se ha quedado vacía.
    const custodia = await db.user.findUnique({ where: { email: CUENTA_CENSO_IMPORTADO.email }, select: { id: true } });
    if (custodia && !custodiaAntes && (await db.hermano.count({ where: { userId: custodia.id } })) === 0) await db.user.delete({ where: { id: custodia.id } });
  };
  return { staff, sesion, pedir, recoger, creadas };
}

const SIN_BASE = (t: { skip: (m: string) => void }) => { t.skip(SIN_DB); };

// --- Un adulto -----------------------------------------------------------------------

test('un adulto con correo: ficha activa, cuenta pendiente de primer acceso e invitación por correo', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const adulto = adultoBase();
    const { status, json } = await e.pedir({ adulto });
    assert.equal(status, 201);
    assert.equal(json.correo, 'invitacion');
    assert.equal(json.hermanoIds?.length, 1);
    assert.equal(json.titularId, json.hermanoIds![0]);

    const ficha = await db.hermano.findUniqueOrThrow({ where: { id: json.titularId! }, include: { user: true } });
    assert.equal(ficha.activo, true);
    assert.equal(ficha.esTitular, true);
    assert.equal(ficha.dni, adulto.dni);
    assert.equal(ficha.tipoDocumento, 'DNI');
    assert.equal(ficha.apellidos, 'Alta Secretaría');
    assert.equal(ficha.autorizaImagen, false);
    assert.equal(ficha.boletin, false);
    assert.equal(ficha.formaPagoPref, 'EFECTIVO');
    assert.equal(ficha.provincia, 'Málaga');
    assert.equal(ficha.user.email, adulto.email);
    assert.equal(ficha.user.role, Role.USER);
    assert.equal(ficha.user.active, true);
    assert.equal(ficha.user.primerAccesoPendiente, true);

    await PrimerAccesoService.esperarCola();
    const correo = enviados.find((c) => c.to === adulto.email);
    assert.ok(correo, 'la invitación sale sola');
    assert.match(String(correo.html), /\/primer-acceso\?token=[a-f0-9]{64}/);

    const auditoria = await db.auditLog.findFirst({ where: { action: ACCIONES_AUDITORIA.ALTA_EN_SECRETARIA, userId: e.staff.id } });
    assert.ok(auditoria, 'queda en la auditoría');
    assert.ok(!JSON.stringify(auditoria.detalles ?? '').includes(IBAN));
  } finally { await e.recoger(); }
});

test('con el área de hermanos apagada el alta se hace y no se invita', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  const antes = await db.modulo.findUnique({ where: { clave: 'area-hermanos' }, select: { activo: true } });
  await db.modulo.update({ where: { clave: 'area-hermanos' }, data: { activo: false } });
  ModulosService.olvidar();
  try {
    const adulto = adultoBase();
    const { status, json } = await e.pedir({ adulto });
    assert.equal(status, 201);
    assert.equal(json.correo, 'area-apagada');
    await PrimerAccesoService.esperarCola();
    assert.equal(enviados.some((c) => c.to === adulto.email), false);
    const cuenta = await db.user.findUniqueOrThrow({ where: { email: adulto.email } });
    assert.equal(cuenta.primerAccesoPendiente, true);
    assert.equal(cuenta.invitadoEn, null, 'queda «sin invitar» para mandarla luego desde Primer acceso');
  } finally {
    await db.modulo.update({ where: { clave: 'area-hermanos' }, data: { activo: antes?.activo ?? true } });
    ModulosService.olvidar();
    await e.recoger();
  }
});

test('un adulto sin correo cuelga de la cuenta de custodia y no recibe correo; la cuota domiciliada queda guardada', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const adulto = adultoBase({ email: undefined, pago: { forma: 'DOMICILIACION', iban: IBAN, titularidad: 'PROPIA' } });
    const { status, json } = await e.pedir({ adulto });
    assert.equal(status, 201);
    assert.equal(json.correo, 'sin-correo');
    const ficha = await db.hermano.findUniqueOrThrow({ where: { id: json.titularId! }, include: { user: true } });
    assert.equal(ficha.user.email, CUENTA_CENSO_IMPORTADO.email);
    assert.equal(ficha.email, null);
    assert.equal(ficha.activo, true);
    assert.equal(ficha.formaPagoPref, 'DOMICILIACION');
    assert.equal(ficha.iban, IBAN);
    assert.equal(ficha.titularidadCuenta, 'PROPIA');
    assert.equal(ficha.titularCuenta, null);
    assert.ok(ficha.fechaMandato, 'dar la cuenta es autorizar el adeudo');
  } finally { await e.recoger(); }
});

test('domiciliar sin el módulo de remesas es un 400 y no crea nada', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  const antes = await db.modulo.findUnique({ where: { clave: 'remesas' }, select: { activo: true } });
  await db.modulo.update({ where: { clave: 'remesas' }, data: { activo: false } });
  ModulosService.olvidar();
  try {
    const adulto = adultoBase({ pago: { forma: 'DOMICILIACION', iban: IBAN, titularidad: 'PROPIA' } });
    assert.equal((await e.pedir({ adulto })).status, 400);
    assert.equal(await db.user.count({ where: { email: adulto.email } }), 0);
  } finally {
    await db.modulo.update({ where: { clave: 'remesas' }, data: { activo: antes?.activo ?? true } });
    ModulosService.olvidar();
    await e.recoger();
  }
});

test('un adulto con menores: todos activos, en su cuenta, con parentesco y documento guardados', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const adulto = adultoBase();
    const menores = [menorBase(), menorBase({ nombre: 'Pablo', parentesco: 'SOBRINO', fechaNacimiento: haceAnios(15), dni: dniNuevo(), sexo: 'HOMBRE' })];
    const { status, json } = await e.pedir({ adulto, menores });
    assert.equal(status, 201);
    assert.equal(json.hermanoIds?.length, 3);
    assert.equal(json.titularId, json.hermanoIds![0], 'el adulto va primero');
    const fichas = await db.hermano.findMany({ where: { id: { in: json.hermanoIds! } }, orderBy: { id: 'asc' } });
    assert.equal(new Set(fichas.map((f) => f.userId)).size, 1);
    assert.deepEqual(fichas.map((f) => f.activo), [true, true, true]);
    assert.deepEqual(fichas.map((f) => f.esTitular), [true, false, false]);
    assert.deepEqual(fichas.map((f) => f.parentesco), [null, 'HIJO', 'SOBRINO']);
    assert.equal(fichas[2].tipoDocumento, 'DNI');
    assert.equal(fichas[1].dni, null);
    assert.equal(fichas[1].telefono, adulto.telefono, 'el menor hereda el contacto del adulto');
    assert.equal(fichas[1].direccion, adulto.direccion);
  } finally { await e.recoger(); }
});

test('la cuenta domiciliada del adulto paga también la cuota de sus menores, como en el formulario público', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const adulto = adultoBase({ pago: { forma: 'DOMICILIACION', iban: IBAN, titularidad: 'PROPIA' } });
    const { status, json } = await e.pedir({ adulto, menores: [menorBase()] });
    assert.equal(status, 201);
    const [suya, delMenor] = await db.hermano.findMany({ where: { id: { in: json.hermanoIds! } }, orderBy: { id: 'asc' } });
    assert.equal(suya.titularidadCuenta, 'PROPIA');
    assert.equal(delMenor.formaPagoPref, 'DOMICILIACION');
    assert.equal(delMenor.iban, IBAN);
    assert.equal(delMenor.titularidadCuenta, 'FAMILIAR_HERMANO', 'para el menor la cuenta es de un familiar');
    assert.match(delMenor.titularCuenta ?? '', new RegExp(adulto.nombre));
    assert.ok(delMenor.fechaMandato);
  } finally { await e.recoger(); }
});

// --- Solo menores ---------------------------------------------------------------------

test('solo menores con un tutor del censo: a su cuenta y con el aviso por correo', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const tutor = adultoBase();
    const primera = await e.pedir({ adulto: tutor });
    assert.equal(primera.status, 201);
    await PrimerAccesoService.esperarCola();
    enviados.length = 0;

    const { status, json } = await e.pedir({ tutor: { hermanoId: primera.json.titularId }, menores: [menorBase({ nombre: 'Marta', parentesco: 'NIETO' })] });
    assert.equal(status, 201);
    assert.equal(json.correo, 'aviso-al-tutor');
    assert.equal(json.titularId, null);
    const ficha = await db.hermano.findUniqueOrThrow({ where: { id: json.hermanoIds![0] } });
    const cuentaDelTutor = (await db.hermano.findUniqueOrThrow({ where: { id: primera.json.titularId! } })).userId;
    assert.equal(ficha.userId, cuentaDelTutor);
    assert.equal(ficha.esTitular, false);
    assert.equal(ficha.parentesco, 'NIETO');
    assert.equal(ficha.telefono, tutor.telefono);

    const aviso = enviados.find((c) => c.to === tutor.email);
    assert.ok(aviso, 'el tutor recibe el aviso');
    assert.match(String(aviso.html), /Marta/);
    assert.doesNotMatch(String(aviso.html), /primer-acceso/, 'no es una invitación');
    assert.equal(await db.user.count({ where: { email: tutor.email } }), 1, 'no se abre otra cuenta');
  } finally { await e.recoger(); }
});

test('solo menores con un tutor nuevo: su cuenta sin ficha, invitación, y su primer acceso se confirma', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const nuevo = tutorNuevoBase();
    const { status, json } = await e.pedir({ tutor: { nuevo }, menores: [menorBase(), menorBase({ nombre: 'Álvaro', parentesco: 'AHIJADO' })] });
    assert.equal(status, 201);
    assert.equal(json.correo, 'invitacion');
    assert.equal(json.titularId, null);
    const cuenta = await db.user.findUniqueOrThrow({ where: { email: nuevo.email }, include: { hermanos: true } });
    assert.equal(cuenta.primerAccesoPendiente, true);
    assert.equal(cuenta.active, true);
    assert.equal(cuenta.dni, nuevo.dni);
    assert.equal(cuenta.hermanos.length, 2);
    assert.ok(cuenta.hermanos.every((h) => !h.esTitular && h.activo));
    await PrimerAccesoService.esperarCola();
    assert.ok(enviados.some((c) => c.to === nuevo.email), 'recibe su invitación');

    // El primer acceso de una cuenta sin ficha titular que solo lleva menores.
    assert.deepEqual(await PrimerAccesoService.confirmar(cuenta.id, { aceptarPolitica: true, autorizaImagenMenores: true }, { userId: e.staff.id }), { confirmada: true });
    const despues = await db.user.findUniqueOrThrow({ where: { id: cuenta.id } });
    assert.equal(despues.primerAccesoPendiente, false);
    assert.ok(despues.fichaConfirmadaEn);
    assert.equal(despues.dni, nuevo.dni);
  } finally { await e.recoger(); }
});

// --- Los rechazos ---------------------------------------------------------------------

test('409: el documento ya en una ficha, el correo con cuenta y el documento con cuenta; no se crea nada', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const primero = adultoBase();
    assert.equal((await e.pedir({ adulto: primero })).status, 201);

    // DNI ya en una ficha.
    const mismoDni = adultoBase({ dni: primero.dni });
    const r1 = await e.pedir({ adulto: mismoDni });
    assert.equal(r1.status, 409);
    assert.equal(await db.user.count({ where: { email: mismoDni.email } }), 0);

    // Correo ya con cuenta (la de la prueba).
    const cuenta = await crearUsuarioPrueba(Role.USER);
    e.creadas.usuarios.push(cuenta.id);
    const mismoCorreo = adultoBase({ email: cuenta.email });
    const r2 = await e.pedir({ adulto: mismoCorreo });
    assert.equal(r2.status, 409);
    assert.match(String((r2.json as { error?: string }).error), /censo/);
    assert.equal(await db.hermano.count({ where: { dni: mismoCorreo.dni } }), 0);

    // Documento ya con cuenta, aunque la ficha no lo tenga: también sin correo.
    const dniDeCuenta = dniNuevo();
    await db.user.update({ where: { id: cuenta.id }, data: { dni: dniDeCuenta } });
    const r3 = await e.pedir({ adulto: adultoBase({ dni: dniDeCuenta, email: undefined }) });
    assert.equal(r3.status, 409);
    assert.equal(await db.hermano.count({ where: { dni: dniDeCuenta } }), 0);

    // Y un tutor nuevo con el correo de una cuenta.
    const r4 = await e.pedir({ tutor: { nuevo: tutorNuevoBase({ email: cuenta.email }) }, menores: [menorBase()] });
    assert.equal(r4.status, 409);
  } finally { await e.recoger(); }
});

test('un tutor de baja o de la cuenta de custodia es un 400', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const tutor = adultoBase();
    const alta = await e.pedir({ adulto: tutor });
    await db.hermano.update({ where: { id: alta.json.titularId! }, data: { activo: false } });
    const deBaja = await e.pedir({ tutor: { hermanoId: alta.json.titularId }, menores: [menorBase()] });
    assert.equal(deBaja.status, 400);

    const custodia = await db.$transaction((tx) => cuentaDeCustodia(tx));
    const ficha = await db.hermano.create({
      data: { userId: custodia, nombre: 'Importado', apellidos: 'Del Censo', fechaNacimiento: new Date(Date.UTC(1970, 0, 1)), activo: true, esTitular: true },
    });
    e.creadas.fichas.push(ficha.id);
    const enCustodia = await e.pedir({ tutor: { hermanoId: ficha.id }, menores: [menorBase()] });
    assert.equal(enCustodia.status, 400);
    assert.equal(await db.hermano.count({ where: { userId: custodia, parentesco: 'HIJO' } }), 0);

    // La ficha de un menor cuelga de la cuenta de otro: no puede ser tutora.
    const otro = await e.pedir({ adulto: adultoBase(), menores: [menorBase()] });
    const fichaDelMenor = otro.json.hermanoIds![1];
    const deMenor = await e.pedir({ tutor: { hermanoId: fichaDelMenor }, menores: [menorBase({ nombre: 'Otra' })] });
    assert.equal(deMenor.status, 400);
  } finally { await e.recoger(); }
});

test('400: menor de 14 o más sin documento, mayor de edad entre los menores, documentos repetidos y cuerpos sin sentido', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  try {
    const adulto = adultoBase();
    const sinDocumento = await e.pedir({ adulto, menores: [menorBase({ nombre: 'Quinceañero', fechaNacimiento: haceAnios(15) })] });
    assert.equal(sinDocumento.status, 400);
    assert.match(String((sinDocumento.json as { error?: string }).error), /documento/);
    assert.equal(await db.user.count({ where: { email: adulto.email } }), 0, 'no se queda la cuenta a medias');

    assert.equal((await e.pedir({ adulto, menores: [menorBase({ fechaNacimiento: '1990-01-01' })] })).status, 400);
    assert.equal((await e.pedir({ adulto: adultoBase({ fechaNacimiento: haceAnios(10) }) })).status, 400, 'el adulto tiene que serlo');

    const repetido = dniNuevo();
    assert.equal((await e.pedir({ adulto: adultoBase(), menores: [menorBase({ dni: repetido, fechaNacimiento: haceAnios(16) }), menorBase({ dni: repetido, fechaNacimiento: haceAnios(16) })] })).status, 400);
    assert.equal((await e.pedir({ adulto: adultoBase({ dni: repetido }), menores: [menorBase({ dni: repetido, fechaNacimiento: haceAnios(16) })] })).status, 400);

    // Adulto y tutor a la vez, ninguno de los dos, tutor sin menores.
    assert.equal((await e.pedir({ adulto: adultoBase(), tutor: { nuevo: tutorNuevoBase() }, menores: [menorBase()] })).status, 400);
    assert.equal((await e.pedir({ menores: [menorBase()] })).status, 400);
    assert.equal((await e.pedir({ tutor: { nuevo: tutorNuevoBase() } })).status, 400);
    assert.equal((await e.pedir({ tutor: { nuevo: tutorNuevoBase() }, menores: Array.from({ length: 9 }, () => menorBase()) })).status, 400, 'tope de menores');
  } finally { await e.recoger(); }
});

// --- Números y permisos -----------------------------------------------------------------

test('con el número oculto las fichas entran sin él; visible, cada una recibe el siguiente', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  const volver = await ponerNumeroVisible(false);
  try {
    const oculto = await e.pedir({ adulto: adultoBase(), menores: [menorBase()] });
    const sin = await db.hermano.findMany({ where: { id: { in: oculto.json.hermanoIds! } } });
    assert.deepEqual(sin.map((f) => f.numeroHermano), [null, null]);

    await ponerNumeroVisible(true);
    const visible = await e.pedir({ adulto: adultoBase(), menores: [menorBase()] });
    const con = await db.hermano.findMany({ where: { id: { in: visible.json.hermanoIds! } }, orderBy: { id: 'asc' } });
    assert.ok(con[0].numeroHermano && con[1].numeroHermano);
    assert.equal(con[1].numeroHermano, con[0].numeroHermano! + 1);
  } finally { await volver(); await e.recoger(); }
});

test('Tesorería no da de alta (403); el Hermano Mayor sí (201)', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  const tesoreria = await crearUsuarioPrueba(Role.TESORERIA);
  const mayor = await crearUsuarioPrueba(Role.HERMANO_MAYOR);
  try {
    const denegado = adultoBase();
    assert.equal((await e.pedir({ adulto: denegado }, e.sesion(tesoreria, Role.TESORERIA))).status, 403);
    assert.equal(await db.user.count({ where: { email: denegado.email } }), 0);
    assert.equal((await e.pedir({ adulto: adultoBase() }, e.sesion(mayor, Role.HERMANO_MAYOR))).status, 201);
  } finally {
    await e.recoger();
    await db.auditLog.deleteMany({ where: { userId: { in: [tesoreria.id, mayor.id] } } });
    await borrarUsuarioPrueba(tesoreria.id);
    await borrarUsuarioPrueba(mayor.id);
  }
});

test('si falla a mitad de la transacción no queda nada: ni la cuenta ni las fichas', async (t) => {
  if (!dbDisponible) return SIN_BASE(t);
  const e = await escenario();
  const original = db.$transaction.bind(db) as (fn: (tx: any) => Promise<unknown>, opciones?: unknown) => Promise<unknown>;
  // La tercera ficha revienta: la cuenta y las dos primeras ya estaban escritas.
  Object.defineProperty(db, '$transaction', { configurable: true, writable: true, value: ((fn: (tx: any) => Promise<unknown>, opciones?: unknown) => original((tx) => {
    let creadas = 0;
    const hermano = new Proxy(tx.hermano, {
      get: (objetivo, clave) => clave === 'create'
        ? async (...args: unknown[]) => { creadas += 1; if (creadas === 3) throw new Error('fallo a mitad'); return objetivo.create(...args); }
        : Reflect.get(objetivo, clave),
    });
    return fn(new Proxy(tx, { get: (objetivo, clave) => clave === 'hermano' ? hermano : Reflect.get(objetivo, clave) }));
  }, opciones)) as never });
  try {
    const adulto = adultoBase();
    const menores = [menorBase({ dni: dniNuevo(), fechaNacimiento: haceAnios(16) }), menorBase({ nombre: 'Otra' })];
    await assert.rejects(AltaEnSecretariaService.alta({ adulto, menores } as never, { userId: e.staff.id }), /fallo a mitad/);
    e.creadas.correos.push(adulto.email);
    e.creadas.dnis.push(adulto.dni, menores[0].dni as string);
    assert.equal(await db.user.count({ where: { email: adulto.email } }), 0);
    assert.equal(await db.hermano.count({ where: { dni: { in: [adulto.dni, menores[0].dni as string] } } }), 0);
  } finally {
    delete (db as unknown as Record<string, unknown>).$transaction;
    await e.recoger();
  }
});
