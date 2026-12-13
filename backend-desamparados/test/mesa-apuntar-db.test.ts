// La mesa de reparto con el cargo «Mesa: apuntar»: solo busca, ve la ficha,
// da de alta y apunta (sin puesto); no cobra, no entrega ni toca nada más.
// Del alta en la mesa a Secretaría («Alta en la mesa», revisada) y de la cuota
// de salida a 0 €. Cada prueba siembra lo suyo y lo recoge al terminar.

import './fixtures/almacen-temporal.js';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { EstadoPago, Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { ModulosService } from '../src/services/modulos.service.js';
import { PrimerAccesoService } from '../src/services/primer-acceso.service.js';
import { ZonasService, anioDeLaMesa } from '../src/services/procesion/zonas.service.js';
import { MesaService } from '../src/services/procesion/mesa.service.js';
import { PASION, salida, idDeSalida } from './fixtures/salidas.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { encenderModulos } from './fixtures/modulos.js';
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
let serie = 0;

/** Quien firma cada petición: la cookie de la sesión del CMS de ese usuario. */
const cookie = (id: number, rol: Role) => ({ Cookie: `${COOKIE_CMS}=${generateToken(id, rol)}` });

async function escenario() {
  const apuntar = await crearUsuarioPrueba(Role.MESA_APUNTAR);
  const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
  const tesoreria = await crearUsuarioPrueba(Role.TESORERIA);
  const titulares: number[] = [];
  const fichas: number[] = [];
  const cuotaAntes = (await salida(PASION)).importeCuota;
  await db.salida.update({ where: { slug: PASION }, data: { importeCuota: 0 } });
  const restaurar = await encenderModulos(['area-hermanos']);

  /** Una cuenta sin estrenar (la del importador o la de una alta de la mesa) con su ficha. */
  const hermano = async (extra: { estrenada?: boolean; nombre?: string } = {}) => {
    serie += 1;
    const cuenta = await crearUsuarioPrueba(Role.USER);
    titulares.push(cuenta.id);
    await db.user.update({
      where: { id: cuenta.id },
      data: extra.estrenada ? {} : { primerAccesoPendiente: true },
    });
    const h = await db.hermano.create({
      data: {
        userId: cuenta.id, esTitular: true, nombre: extra.nombre ?? 'Apuntar', apellidos: `Prueba ${SUFIJO}${serie}`,
        fechaNacimiento: new Date(Date.UTC(1990, 0, 1)), activo: true, email: cuenta.email, telefono: '600111222',
      },
    });
    fichas.push(h.id);
    return h;
  };

  const llamar = async (quien: { id: number; role: Role } | null, metodo: string, ruta: string, cuerpo?: unknown) => {
    const respuesta = await fetch(`${baseUrl}/api${ruta}`, {
      method: metodo,
      headers: { ...(quien ? cookie(quien.id, quien.role) : {}), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await respuesta.text();
    let json: unknown = null;
    try { json = texto ? JSON.parse(texto) : null; } catch { /* no era JSON */ }
    return { status: respuesta.status, json: json as any };
  };

  const recoger = async () => {
    await PrimerAccesoService.esperarCola();
    const delAlta = await db.hermano.findMany({ where: { dni: { startsWith: `PA${SUFIJO}` } }, select: { id: true, userId: true } });
    const todos = [...fichas, ...delAlta.map((h) => h.id)];
    const hijos = await db.hermano.findMany({ where: { userId: { in: delAlta.map((h) => h.userId) } }, select: { id: true } });
    const ids = [...new Set([...todos, ...hijos.map((h) => h.id)])];
    await db.auditLog.deleteMany({ where: { userId: { in: [apuntar.id, secretaria.id, tesoreria.id] } } });
    await db.solicitud.deleteMany({ where: { hermanoId: { in: ids } } });
    await db.transaccion.deleteMany({ where: { hermanoId: { in: ids } } });
    await db.papeletaSitio.deleteMany({ where: { hermanoId: { in: ids } } });
    await db.recibo.deleteMany({ where: { hermanoId: { in: ids } } });
    await db.hermano.deleteMany({ where: { id: { in: ids } } });
    for (const id of [...titulares, ...delAlta.map((h) => h.userId)]) await borrarUsuarioPrueba(id);
    for (const u of [apuntar, secretaria, tesoreria]) await borrarUsuarioPrueba(u.id);
    await db.salida.update({ where: { slug: PASION }, data: { importeCuota: cuotaAntes } });
    await restaurar();
  };

  return { apuntar, secretaria, tesoreria, hermano, llamar, recoger };
}

const comoApuntar = (e: Awaited<ReturnType<typeof escenario>>) => ({ id: e.apuntar.id, role: Role.MESA_APUNTAR });

test('sin sesión, las rutas nuevas responden 401', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    for (const [metodo, ruta] of [
      ['GET', '/hermanos/admin/altas-en-mesa'],
      ['POST', '/hermanos/admin/altas-en-mesa/1/revisada'],
      ['GET', `/procesion/admin/mesa/personas?q=ab&salida=${PASION}`],
      ['POST', '/procesion/admin/mesa/personas'],
      ['POST', '/procesion/admin/mesa/inscribir'],
      ['GET', `/procesion/admin/mesa/colas?salida=${PASION}`],
    ]) {
      assert.equal((await e.llamar(null, metodo, ruta, metodo === 'POST' ? {} : undefined)).status, 401, `${metodo} ${ruta}`);
    }
  } finally {
    await e.recoger();
  }
});

test('Mesa: apuntar recibe 403 en cobrar, entregar, perdonar, listado, activar, solicitudes y aviso de Secretaría', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const yo = comoApuntar(e);
    const h = await e.hermano();
    for (const [metodo, ruta, cuerpo] of [
      ['POST', '/procesion/admin/mesa/cobrar', { hermanoId: h.id, reciboIds: [], metodoPago: 'EFECTIVO' }],
      ['POST', '/procesion/admin/mesa/entregar', { solicitudId: 1 }],
      ['POST', '/procesion/admin/mesa/perdonar', { reciboIds: [1] }],
      ['POST', '/procesion/admin/mesa/devolver', { hermanoId: h.id, prendas: [], cingulos: [] }],
      ['GET', `/procesion/admin/mesa/apuntados?salida=${PASION}`, undefined],
      ['GET', `/procesion/admin/mesa/esperados?salida=${PASION}`, undefined],
      ['GET', '/procesion/admin/mesa/sin-devolver', undefined],
      ['GET', '/procesion/admin/mesa/cingulos', undefined],
      ['POST', `/procesion/admin/mesa/personas/${h.id}/activar`, undefined],
      ['PATCH', '/procesion/admin/solicitudes/1', { puesto: 'Nazareno' }],
      ['DELETE', '/procesion/admin/solicitudes/1', undefined],
      ['GET', `/procesion/admin/hoy?salida=${PASION}`, undefined],
      ['GET', '/hermanos/admin/altas-en-mesa', undefined],
      ['POST', `/hermanos/admin/altas-en-mesa/${h.id}/revisada`, undefined],
    ] as const) {
      assert.equal((await e.llamar(yo, metodo, ruta, cuerpo)).status, 403, `${metodo} ${ruta}`);
    }
    // Y no puede poner puesto, donativo ni ropa al apuntar, ni corregir más que el contacto.
    const conPuesto = await e.llamar(yo, 'POST', '/procesion/admin/mesa/inscribir', { hermanoId: h.id, salida: PASION, puesto: 'Nazareno' });
    assert.equal(conPuesto.status, 403);
    assert.equal(await db.solicitud.count({ where: { hermanoId: h.id } }), 0, 'no se apuntó nada');
    const corrige = await e.llamar(yo, 'PATCH', `/procesion/admin/mesa/personas/${h.id}`, { nombre: 'Otro' });
    assert.equal(corrige.status, 403);
  } finally {
    await e.recoger();
  }
});

test('buscar fuerza la zona Apuntar; la ficha dice si tiene cuenta, si se le puede invitar y cómo salió el año pasado', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const yo = comoApuntar(e);
    const libre = await e.hermano({ nombre: 'Libre' });
    const apuntado = await e.hermano({ nombre: 'Apuntado' });
    await ZonasService.inscribir({ hermanoId: apuntado.id, salida: await salida(PASION) }, undefined, { userId: e.secretaria.id });

    // Pide la zona de Túnicas (donde sale el apuntado) y el servidor la cambia por la suya.
    const q = encodeURIComponent(`Prueba ${SUFIJO}`);
    const r = await e.llamar(yo, 'GET', `/procesion/admin/mesa/personas?q=${q}&salida=${PASION}&zona=tunicas`);
    assert.equal(r.status, 200);
    const ids = (r.json as { id: number }[]).map((p) => p.id);
    assert.ok(ids.includes(libre.id));
    assert.ok(!ids.includes(apuntado.id), 'el ya apuntado no sale en Apuntar');

    // Salió el año pasado de otro puesto.
    const recibo = await db.recibo.create({ data: { hermanoId: libre.id, year: YEAR - 1, concepto: 'Papeleta previa', importe: 0, tipo: 'PAPELETA_SITIO', estado: EstadoPago.EXENTO } });
    await db.papeletaSitio.create({ data: { year: YEAR - 1, salidaId: await idDeSalida(PASION), hermanoId: libre.id, reciboId: recibo.id, puesto: 'Cirio' } });
    const ficha = await e.llamar(yo, 'GET', `/procesion/admin/mesa/personas/${libre.id}?salida=${PASION}`);
    assert.equal(ficha.status, 200);
    assert.equal(ficha.json.cuentaWeb, 'sin-cuenta');
    assert.equal(ficha.json.invitable, true);
    assert.deepEqual(ficha.json.salidaAnterior, { anio: YEAR - 1, puesto: 'Cirio' });
    assert.equal(ficha.json.dni, null, 'esta ficha aún no tiene documento');
    assert.equal(ficha.json.telefono, '600111222', 'pero sí el teléfono, entero');

    // Con la cuenta ya estrenada no hay a quién invitar.
    const estrenado = await e.hermano({ estrenada: true });
    const f2 = await e.llamar(yo, 'GET', `/procesion/admin/mesa/personas/${estrenado.id}?salida=${PASION}`);
    assert.equal(f2.json.cuentaWeb, 'activa');
    assert.equal(f2.json.invitable, false);
    assert.equal(f2.json.salidaAnterior, null);

    // Corrige el teléfono y el correo, y nada más.
    const ok = await e.llamar(yo, 'PATCH', `/procesion/admin/mesa/personas/${libre.id}`, { telefono: '699888777' });
    assert.equal(ok.status, 200);
    assert.equal((await db.hermano.findUniqueOrThrow({ where: { id: libre.id } })).telefono, '699888777');
  } finally {
    await e.recoger();
  }
});

test('apuntar sin puesto con invitación: se encola; Túnicas acepta la solicitud y pide el puesto', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const yo = comoApuntar(e);
    const h = await e.hermano();
    const r = await e.llamar(yo, 'POST', '/procesion/admin/mesa/inscribir', { hermanoId: h.id, salida: PASION, invitar: true });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.invitacion, 'encolada');
    assert.equal(r.json.puesto, null);
    await PrimerAccesoService.esperarCola();
    // Dentro de los tests el correo no sale: basta con que la cola lo aceptara y se vaciara.

    const s = await db.solicitud.findUniqueOrThrow({ where: { id: r.json.solicitudId } });
    assert.equal(s.puesto, null);
    assert.equal(s.origen, 'MESA');

    // Túnicas: sin puesto no entrega; con él, sí.
    const tesoreria = { id: e.tesoreria.id, role: Role.TESORERIA };
    const sinPuesto = await e.llamar(tesoreria, 'POST', '/procesion/admin/mesa/entregar', { solicitudId: s.id, origenTunica: 'PROPIA' });
    assert.equal(sinPuesto.status, 400);
    assert.match(sinPuesto.json.message ?? sinPuesto.json.error ?? JSON.stringify(sinPuesto.json), /Falta el puesto/);
    const conPuesto = await e.llamar(tesoreria, 'POST', '/procesion/admin/mesa/entregar', { solicitudId: s.id, origenTunica: 'PROPIA', puesto: 'Nazareno' });
    assert.equal(conPuesto.status, 200, JSON.stringify(conPuesto.json));
  } finally {
    await e.recoger();
  }
});

test('la invitación nunca rompe la inscripción: cuenta ya estrenada o área de hermanos apagada devuelven «no»', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  const antes = await db.modulo.findUnique({ where: { clave: 'area-hermanos' }, select: { activo: true } });
  try {
    const yo = comoApuntar(e);
    const estrenado = await e.hermano({ estrenada: true });
    const a = await e.llamar(yo, 'POST', '/procesion/admin/mesa/inscribir', { hermanoId: estrenado.id, salida: PASION, invitar: true });
    assert.equal(a.status, 201);
    assert.equal(a.json.invitacion, 'no');

    const sinEstrenar = await e.hermano();
    await db.modulo.update({ where: { clave: 'area-hermanos' }, data: { activo: false } });
    ModulosService.olvidar();
    const b = await e.llamar(yo, 'POST', '/procesion/admin/mesa/inscribir', { hermanoId: sinEstrenar.id, salida: PASION, invitar: true });
    assert.equal(b.status, 201, JSON.stringify(b.json));
    assert.equal(b.json.invitacion, 'no');
    assert.equal(await db.solicitud.count({ where: { hermanoId: sinEstrenar.id } }), 1, 'queda apuntado');

    // Sin pedirla, tampoco hay invitación.
    const otro = await e.hermano();
    const c = await e.llamar(yo, 'POST', '/procesion/admin/mesa/inscribir', { hermanoId: otro.id, salida: PASION });
    assert.equal(c.json.invitacion, 'no');
  } finally {
    if (antes) await db.modulo.update({ where: { clave: 'area-hermanos' }, data: { activo: antes.activo } });
    ModulosService.olvidar();
    await e.recoger();
  }
});

test('alta en la mesa por Apuntar: cuenta con primer acceso pendiente, ficha sin número y marcada, apuntada sin puesto y con invitación', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const yo = comoApuntar(e);
    const dni = `PA${SUFIJO}`;
    const r = await e.llamar(yo, 'POST', '/procesion/admin/mesa/personas', {
      nombre: 'Nueva', primerApellido: 'Alta', fechaNacimiento: '1985-05-05', telefono: '655443322',
      email: `alta-${SUFIJO}@ejemplo.test`, tipoDocumento: 'PASAPORTE', dni, invitar: true, salida: PASION,
    });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.invitacion, 'encolada');
    assert.equal(r.json.numeroHermano, null);
    assert.ok(r.json.solicitud?.solicitudId, 'apuntada en la misma operación');

    const ficha = await db.hermano.findUniqueOrThrow({ where: { id: r.json.id }, include: { user: true } });
    assert.equal(ficha.activo, true);
    assert.equal(ficha.numeroHermano, null);
    assert.ok(ficha.altaEnMesaEn);
    assert.equal(ficha.user.primerAccesoPendiente, true);
    assert.equal(ficha.user.contrasenaPuestaEn, null);
    const s = await db.solicitud.findUniqueOrThrow({ where: { id: r.json.solicitud.solicitudId } });
    assert.equal(s.puesto, null);
    assert.equal(s.origen, 'MESA');
    await PrimerAccesoService.esperarCola();

    // En las colas sale como «alta» (con la cuota a 0 espera ya en Túnicas).
    const colas = await e.llamar({ id: e.tesoreria.id, role: Role.TESORERIA }, 'GET', `/procesion/admin/mesa/colas?salida=${PASION}`);
    const fila = [...colas.json.porCobrar, ...colas.json.porRecoger].find((f: { solicitudId: number }) => f.solicitudId === s.id);
    assert.equal(fila?.origen, 'alta');
  } finally {
    await e.recoger();
  }
});

test('el origen de la cola: web si la pidió él, apuntar si la hizo la mesa', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const delaWeb = await e.hermano();
    const deLaMesa = await e.hermano();
    const sal = await salida(PASION);
    await db.solicitud.create({ data: { hermanoId: delaWeb.id, year: YEAR, salidaId: sal.id, puesto: 'Nazareno', origen: 'WEB' } });
    await ZonasService.inscribir({ hermanoId: deLaMesa.id, salida: sal }, undefined, { userId: e.secretaria.id });
    const colas = await ZonasService.colas(sal);
    const todas = [...colas.porCobrar, ...colas.porRecoger];
    assert.equal(todas.find((f) => f.hermano.id === delaWeb.id)?.origen, 'web');
    assert.equal(todas.find((f) => f.hermano.id === deLaMesa.id)?.origen, 'apuntar');
  } finally {
    await e.recoger();
  }
});

test('si apuntar falla tras el alta, el alta responde 201 sin solicitud: la mesa no la repite', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    t.mock.method(ZonasService, 'inscribir', async () => { throw new Error('fallo forzado al apuntar'); });
    const r = await e.llamar(comoApuntar(e), 'POST', '/procesion/admin/mesa/personas', {
      nombre: 'Sin', primerApellido: 'Apuntar', fechaNacimiento: '1986-06-06', telefono: '655443323',
      email: `alta-falla-${SUFIJO}@ejemplo.test`, tipoDocumento: 'PASAPORTE', dni: `PA${SUFIJO}F`, salida: PASION,
    });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.solicitud, null);
    assert.ok(await db.hermano.findUnique({ where: { id: r.json.id } }), 'el alta queda hecha');
  } finally {
    t.mock.restoreAll();
    await e.recoger();
  }
});

test('Secretaría ve las altas de la mesa y las da por revisadas', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const dni = `PA${SUFIJO}`;
    const alta = await e.llamar(comoApuntar(e), 'POST', '/procesion/admin/mesa/personas', {
      nombre: 'Revisable', primerApellido: 'Alta', fechaNacimiento: '1980-01-01', telefono: '655000111',
      email: `revisable-${SUFIJO}@ejemplo.test`, tipoDocumento: 'PASAPORTE', dni,
    });
    assert.equal(alta.status, 201, JSON.stringify(alta.json));
    const secretaria = { id: e.secretaria.id, role: Role.SECRETARIA };

    const lista = await e.llamar(secretaria, 'GET', '/hermanos/admin/altas-en-mesa');
    assert.equal(lista.status, 200);
    const suya = lista.json.find((a: { id: number }) => a.id === alta.json.id);
    assert.ok(suya);
    assert.equal(suya.nombreCompleto, 'Revisable Alta');
    assert.ok(suya.altaEnMesaEn);
    assert.equal(suya.titularId, undefined, 'un adulto es su propio titular');
    const fechas = lista.json.map((a: { altaEnMesaEn: string }) => a.altaEnMesaEn);
    assert.deepEqual(fechas, [...fechas].sort(), 'las más antiguas primero');

    // Un menor cuelga de su tutor y lo dice.
    const menor = await MesaService.darDeAlta({ nombre: 'Peque', primerApellido: 'Alta', fechaNacimiento: '2020-01-01', tutor: { hermanoId: alta.json.id }, parentesco: 'HIJO' }, { userId: e.secretaria.id });
    const lista2 = await e.llamar(secretaria, 'GET', '/hermanos/admin/altas-en-mesa');
    const delMenor = lista2.json.find((a: { id: number }) => a.id === menor.id);
    assert.equal(delMenor.titularId, alta.json.id);
    assert.equal(delMenor.tutorNombre, 'Revisable Alta');

    const revisada = await e.llamar(secretaria, 'POST', `/hermanos/admin/altas-en-mesa/${alta.json.id}/revisada`);
    assert.equal(revisada.status, 200);
    const despues = await e.llamar(secretaria, 'GET', '/hermanos/admin/altas-en-mesa');
    assert.ok(!despues.json.some((a: { id: number }) => a.id === alta.json.id), 'ya no sale');
    assert.equal((await db.hermano.findUniqueOrThrow({ where: { id: alta.json.id } })).altaEnMesaEn, null);
    assert.equal((await e.llamar(secretaria, 'POST', `/hermanos/admin/altas-en-mesa/${alta.json.id}/revisada`)).status, 404, 'dos veces, no');
  } finally {
    await e.recoger();
  }
});

test('con la cuota de salida a 0 € no hay nada por cobrar: queda saldada y Túnicas la recibe', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const h = await e.hermano();
    const sal = await salida(PASION);
    const { solicitudId } = await ZonasService.inscribir({ hermanoId: h.id, salida: sal }, undefined, { userId: e.secretaria.id });

    const ficha = await MesaService.ficha(h.id, sal);
    assert.equal(ficha.cuotaSalida, 0);
    assert.equal(ficha.solicitud?.cobrada, true, 'no hay línea que cobrar');
    assert.equal(ficha.solicitud?.pendiente, 0);
    assert.equal(ficha.requisitos.puedeRecoger, true);
    const colas = await ZonasService.colas(sal);
    assert.ok(!colas.porCobrar.some((f) => f.solicitudId === solicitudId), 'no está por cobrar');
    assert.ok(colas.porRecoger.some((f) => f.solicitudId === solicitudId));

    // Con precio, la línea vuelve a ser de Tesorería.
    await db.salida.update({ where: { slug: PASION }, data: { importeCuota: 12.5 } });
    const conPrecio = await MesaService.ficha(h.id, await salida(PASION));
    assert.equal(conPrecio.solicitud?.cobrada, false);
    assert.equal(conPrecio.solicitud?.pendiente, 12.5);
  } finally {
    await e.recoger();
  }
});

test('la preparación de ropa ya no existe', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const r = await e.llamar({ id: e.secretaria.id, role: Role.SECRETARIA }, 'GET', `/procesion/admin/mesa/preparacion?salida=${PASION}`);
    assert.equal(r.status, 404);
  } finally {
    await e.recoger();
  }
});

const PATCH = (id: number) => `/procesion/admin/mesa/personas/${id}`;

test('Tesorería y Albacería dan de alta y buscan por un trozo de DNI, como Secretaría', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  const albaceria = await crearUsuarioPrueba(Role.ALBACERIA);
  try {
    const dni = `PA${SUFIJO}T1`;
    const alta = await e.llamar({ id: e.tesoreria.id, role: Role.TESORERIA }, 'POST', '/procesion/admin/mesa/personas', {
      nombre: 'Tesorera', primerApellido: 'Alta', fechaNacimiento: '1985-05-05', telefono: '655443322',
      email: `tesoreria-alta-${SUFIJO}@ejemplo.test`, tipoDocumento: 'PASAPORTE', dni,
    });
    assert.equal(alta.status, 201, JSON.stringify(alta.json));
    const alb = await e.llamar({ id: albaceria.id, role: Role.ALBACERIA }, 'POST', '/procesion/admin/mesa/personas', {
      nombre: 'Albacera', primerApellido: 'Alta', fechaNacimiento: '1985-05-05', telefono: '655443323',
      email: `albaceria-alta-${SUFIJO}@ejemplo.test`, tipoDocumento: 'PASAPORTE', dni: `PA${SUFIJO}T2`,
    });
    assert.equal(alb.status, 201, JSON.stringify(alb.json));

    // Por un trozo del documento (antes solo con el dato entero) y con la ficha entera.
    const busca = await e.llamar({ id: e.tesoreria.id, role: Role.TESORERIA }, 'GET', `/procesion/admin/mesa/personas?q=${encodeURIComponent(dni.slice(0, 8))}&salida=${PASION}&zona=apuntar`);
    assert.ok((busca.json as { id: number }[]).some((p) => p.id === alta.json.id));
    const ficha = await e.llamar({ id: albaceria.id, role: Role.ALBACERIA }, 'GET', `${PATCH(alta.json.id)}?salida=${PASION}`);
    assert.equal(ficha.json.dni, dni);
    assert.equal(ficha.json.telefono, '655443322');
    // Y reactivar sigue sin ser suyo.
    assert.equal((await e.llamar({ id: e.tesoreria.id, role: Role.TESORERIA }, 'POST', `${PATCH(alta.json.id)}/activar`)).status, 403);
  } finally {
    await db.auditLog.deleteMany({ where: { userId: albaceria.id } });
    await e.recoger();
    await borrarUsuarioPrueba(albaceria.id);
  }
});

test('Mesa: apuntar ve el documento y lo corrige o lo añade; el nombre sigue vedado; un documento ajeno es 409', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const yo = comoApuntar(e);
    const a = await e.hermano({ nombre: 'Primera' });
    const b = await e.hermano({ nombre: 'Segunda' });
    await db.hermano.update({ where: { id: b.id }, data: { dni: `PA${SUFIJO}B`, tipoDocumento: 'PASAPORTE' } });

    const ok = await e.llamar(yo, 'PATCH', PATCH(a.id), { tipoDocumento: 'PASAPORTE', dni: `pa${SUFIJO}a` });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    const guardada = await db.hermano.findUniqueOrThrow({ where: { id: a.id }, include: { user: true } });
    assert.equal(guardada.dni, `PA${SUFIJO}A`);
    assert.equal(guardada.tipoDocumento, 'PASAPORTE');
    assert.notEqual(guardada.user.dni, guardada.dni, 'la cuenta no se toca: lo copia el primer acceso');
    const ficha = await e.llamar(yo, 'GET', `${PATCH(a.id)}?salida=${PASION}`);
    assert.equal(ficha.json.dni, `PA${SUFIJO}A`);
    const rastro = await db.auditLog.findFirst({ where: { userId: e.apuntar.id, entityType: 'hermano', entityId: String(a.id) }, orderBy: { id: 'desc' } });
    assert.ok(rastro, 'la corrección queda en la auditoría');

    assert.equal((await e.llamar(yo, 'PATCH', PATCH(a.id), { nombre: 'Otra' })).status, 403);
    // Mismo documento que la otra ficha: 409 sin decir de quién, y nada cambia.
    const choque = await e.llamar(yo, 'PATCH', PATCH(a.id), { tipoDocumento: 'PASAPORTE', dni: `PA${SUFIJO}B` });
    assert.equal(choque.status, 409);
    assert.ok(!JSON.stringify(choque.json).includes('Segunda'));
    assert.equal((await db.hermano.findUniqueOrThrow({ where: { id: a.id } })).dni, `PA${SUFIJO}A`);
    // Un documento mal formado no pasa el esquema.
    assert.equal((await e.llamar(yo, 'PATCH', PATCH(a.id), { tipoDocumento: 'DNI', dni: '1234' })).status, 400);
  } finally {
    await e.recoger();
  }
});

test('corregir el correo de una titular sin estrenar cambia el de su cuenta y anula su invitación; estrenada, no; otro correo ya usado, 409', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const e = await escenario();
  try {
    const yo = comoApuntar(e);
    const sinEstrenar = await e.hermano({ nombre: 'Sinestrenar' });
    await db.user.update({ where: { id: sinEstrenar.userId }, data: { invitadoEn: new Date(), resetPasswordToken: 'token-viejo', resetPasswordExpires: new Date(Date.now() + 1e7), invitacionCaducaEn: new Date(Date.now() + 1e7) } });
    const nuevo = `corregido-${SUFIJO}@ejemplo.test`;
    const ok = await e.llamar(yo, 'PATCH', PATCH(sinEstrenar.id), { email: nuevo.toUpperCase() });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    const cuenta = await db.user.findUniqueOrThrow({ where: { id: sinEstrenar.userId }, omit: { resetPasswordToken: false } });
    assert.equal(cuenta.email, nuevo);
    assert.equal(cuenta.resetPasswordToken, null, 'la invitación al buzón viejo ya no vale');
    assert.equal(cuenta.invitacionCaducaEn, null);
    assert.equal(cuenta.invitadoEn, null);
    const ficha = await e.llamar(yo, 'GET', `${PATCH(sinEstrenar.id)}?salida=${PASION}`);
    assert.equal(ficha.json.invitable, true, 'se le puede volver a invitar, ya al correo bueno');
    const rastro = await db.auditLog.findFirst({ where: { userId: e.apuntar.id, entityType: 'hermano', entityId: String(sinEstrenar.id) }, orderBy: { id: 'desc' } });
    assert.match(JSON.stringify(rastro?.detalles), /correoDeLaCuenta/);
    assert.ok(!JSON.stringify(rastro?.detalles).includes(`correoDeLaCuenta":{"antes":"${sinEstrenar.email}`), 'el correo de la cuenta va enmascarado');

    // Cuenta ya estrenada: la ficha cambia, la cuenta no.
    const estrenada = await e.hermano({ estrenada: true });
    const antes = (await db.user.findUniqueOrThrow({ where: { id: estrenada.userId } })).email;
    assert.equal((await e.llamar(yo, 'PATCH', PATCH(estrenada.id), { email: `ficha-${SUFIJO}@ejemplo.test` })).status, 200);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: estrenada.userId } })).email, antes);
    assert.equal((await db.hermano.findUniqueOrThrow({ where: { id: estrenada.id } })).email, `ficha-${SUFIJO}@ejemplo.test`);

    // Correo de otra cuenta: 409 y nada cambia, ni la ficha.
    const otra = await e.hermano({ nombre: 'Otra' });
    const choque = await e.llamar(yo, 'PATCH', PATCH(otra.id), { email: nuevo });
    assert.equal(choque.status, 409);
    assert.equal((await db.hermano.findUniqueOrThrow({ where: { id: otra.id } })).email, otra.email);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: otra.userId } })).email, otra.email);
  } finally {
    await e.recoger();
  }
});
