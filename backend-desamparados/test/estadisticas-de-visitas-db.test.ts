// Estadísticas de visitas en el CMS: el informe técnico de GoAccess (solo
// Administración) y el resumen para la Junta (que la API hace leyendo el
// registro de nginx). El informe lo escribe el servidor (docker/servidor/
// estadisticas.sh): aquí se deja uno de mentira y se quita al acabar. El
// resumen se prueba en 2020, un año sin datos reales, y se borra al acabar.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { EstadisticasDeVisitasService, RUTA_DEL_INFORME } from '../src/services/estadisticas-de-visitas.service.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { borrarUsuarioPrueba, crearUsuarioPrueba } from './fixtures/usuarios.js';
import { encenderModulos } from './fixtures/modulos.js';
import { SIN_DB } from './fixtures/sin-db.js';

let server: Server;
let baseUrl: string;
let dbDisponible = false;
let restaurarModulos: (() => Promise<void>) | null = null;
// Si en este PC ya había un informe de verdad, se guarda y se devuelve.
let informeDeAntes: Buffer | null = null;
const usuarios: Partial<Record<Role, number>> = {};

before(async () => {
  try { await db.$queryRaw`SELECT 1`; dbDisponible = true; } catch { dbDisponible = false; }
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  if (!dbDisponible) return;
  restaurarModulos = await encenderModulos(['estadisticas-de-visitas']);
  for (const rol of [Role.ADMIN, Role.HERMANO_MAYOR, Role.SECRETARIA, Role.REDES]) usuarios[rol] = (await crearUsuarioPrueba(rol)).id;
  informeDeAntes = await readFile(RUTA_DEL_INFORME).catch(() => null);
});

const DEL_2020 = { gte: new Date('2020-01-01T00:00:00Z'), lte: new Date('2020-12-31T00:00:00Z') };
const borrarDel2020 = async () => {
  await db.visitasDeRuta.deleteMany({ where: { fecha: DEL_2020 } });
  await db.visitasDeOrigen.deleteMany({ where: { fecha: DEL_2020 } });
  await db.visitasDelDia.deleteMany({ where: { fecha: DEL_2020 } });
};
let actoDePrueba: number | null = null;

after(async () => {
  if (dbDisponible) {
    await borrarDel2020();
    if (actoDePrueba) await db.evento.deleteMany({ where: { id: actoDePrueba } });
    if (informeDeAntes) await writeFile(RUTA_DEL_INFORME, informeDeAntes);
    else await rm(RUTA_DEL_INFORME, { force: true });
    for (const id of Object.values(usuarios)) await borrarUsuarioPrueba(id);
    await restaurarModulos?.();
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.$disconnect();
});

const pedir = (ruta: string, rol?: Role) => fetch(`${baseUrl}/api/estadisticas-de-visitas${ruta}`, {
  headers: rol ? { Cookie: `${COOKIE_CMS}=${generateToken(usuarios[rol]!, rol)}` } : {},
});

test('sin sesión, 401', async () => {
  assert.equal((await pedir('')).status, 401);
  assert.equal((await pedir('/informe')).status, 401);
  assert.equal((await pedir('/resumen')).status, 401);
});

test('solo Administración y el Hermano Mayor', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  assert.equal((await pedir('', Role.SECRETARIA)).status, 403);
  assert.equal((await pedir('/informe', Role.SECRETARIA)).status, 403);
  assert.equal((await pedir('', Role.ADMIN)).status, 200);
  assert.equal((await pedir('', Role.HERMANO_MAYOR)).status, 200);
});

test('el informe técnico es solo de Administración; el resumen, también del Hermano Mayor', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await mkdir(path.dirname(RUTA_DEL_INFORME), { recursive: true });
  await writeFile(RUTA_DEL_INFORME, '<!doctype html><title>Informe</title>');
  assert.equal((await pedir('/informe', Role.HERMANO_MAYOR)).status, 403);
  assert.equal((await pedir('/informe', Role.ADMIN)).status, 200);
  assert.equal((await pedir('/resumen', Role.REDES)).status, 403);
  assert.equal((await pedir('/resumen', Role.SECRETARIA)).status, 403);
  assert.equal((await pedir('/resumen', Role.ADMIN)).status, 200);
  assert.equal((await pedir('/resumen', Role.HERMANO_MAYOR)).status, 200);
  assert.equal((await pedir('/resumen?periodo=siempre', Role.ADMIN)).status, 400);
  assert.equal((await pedir('/resumen?periodo=anio&anio=abc', Role.ADMIN)).status, 400);
});

test('sin informe, lo dice y no da 500', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await rm(RUTA_DEL_INFORME, { force: true });
  assert.deepEqual(await (await pedir('', Role.ADMIN)).json(), { hay: false, actualizado: null });
  assert.equal((await pedir('/informe', Role.ADMIN)).status, 404);
});

test('el informe se sirve aislado: sin origen propio, sin llamar a nada y enmarcable solo desde el CMS', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await mkdir(path.dirname(RUTA_DEL_INFORME), { recursive: true });
  await writeFile(RUTA_DEL_INFORME, '<!doctype html><title>Informe</title><p>visitas</p>');

  const estado = await (await pedir('', Role.ADMIN)).json() as { hay: boolean; actualizado: string };
  assert.equal(estado.hay, true);
  assert.ok(!Number.isNaN(Date.parse(estado.actualizado)));

  const res = await pedir('/informe', Role.ADMIN);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/html/);
  assert.match(await res.text(), /visitas/);
  const politica = res.headers.get('content-security-policy') ?? '';
  // Sin allow-same-origin: con él, un script colado en el informe tendría la sesión del CMS.
  assert.match(politica, /sandbox allow-scripts(;|$)/);
  assert.doesNotMatch(politica, /allow-same-origin/);
  assert.match(politica, /connect-src 'none'/);
  assert.match(politica, /frame-ancestors 'self'/);
  assert.equal(res.headers.get('x-frame-options'), null, 'el CMS lo enseña en un marco');
  assert.match(res.headers.get('cache-control') ?? '', /no-store/);
});

const dia = (fecha: string) => new Date(`${fecha}T00:00:00Z`);

test('la semana se cuenta de lunes a hoy y se compara con la pasada hasta el mismo día', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await borrarDel2020();
  // 2020-06-24 es miércoles: esta semana, del 22 al 24; la pasada, del 15 al 17.
  const filas: [string, number, number, number][] = [
    ['2020-06-22', 10, 30, 8], ['2020-06-23', 20, 50, 10], ['2020-06-24', 30, 60, 15],
    ['2020-06-15', 5, 9, 1], ['2020-06-16', 5, 9, 1], ['2020-06-17', 5, 9, 1],
    ['2020-06-18', 100, 100, 100], // jueves de la semana pasada: aún no tocaba, no cuenta
  ];
  for (const [fecha, personas, paginas, personasMovil] of filas) {
    await db.visitasDelDia.create({ data: { fecha: dia(fecha), personas, paginas, personasMovil } });
  }
  await db.visitasDeRuta.createMany({ data: [
    { fecha: dia('2020-06-22'), ruta: '/', personas: 8, paginas: 9 },
    { fecha: dia('2020-06-23'), ruta: '/', personas: 7, paginas: 7 },
    { fecha: dia('2020-06-22'), ruta: '/tienda/pedido/:token', personas: 3, paginas: 3 },
  ] });
  await db.visitasDeOrigen.createMany({ data: [
    { fecha: dia('2020-06-22'), origen: 'Instagram', personas: 6 },
    { fecha: dia('2020-06-23'), origen: 'Instagram', personas: 4 },
    { fecha: dia('2020-06-23'), origen: 'Google', personas: 9 },
  ] });

  const r = await EstadisticasDeVisitasService.resumen('semana', undefined, new Date('2020-06-24T09:00:00Z'));
  assert.equal(r.personas, 60);
  assert.equal(r.personasAntes, 15);
  assert.equal(r.paginas, 140);
  assert.deepEqual(r.diaConMas, { fecha: '2020-06-24', personas: 30 });
  assert.equal(r.movil, 33 / 60);
  assert.deepEqual(r.dias, [
    { fecha: '2020-06-22', personas: 10 }, { fecha: '2020-06-23', personas: 20 }, { fecha: '2020-06-24', personas: 30 },
  ]);
  assert.deepEqual(r.origenes, [{ nombre: 'Instagram', personas: 10 }, { nombre: 'Google', personas: 9 }]);
  assert.deepEqual(r.loMasVisto.map((p) => [p.nombre, p.ruta, p.personas]), [
    ['Inicio', '/', 15],
    ['Seguimiento de un pedido', '/tienda/pedido/:token', 3],
  ]);
  assert.ok(r.aniosConDatos.includes(2020));
  assert.deepEqual(r.meses, []);

  // Sin datos de la semana anterior no hay comparación, y no es un cero.
  await db.visitasDelDia.deleteMany({ where: { fecha: { gte: dia('2020-06-15'), lte: dia('2020-06-18') } } });
  assert.equal((await EstadisticasDeVisitasService.resumen('semana', undefined, new Date('2020-06-24T09:00:00Z'))).personasAntes, null);
  // Y por HTTP, el mismo contrato (el periodo por defecto es la semana).
  const http = await (await pedir('/resumen?periodo=anio&anio=2020', Role.HERMANO_MAYOR)).json() as { periodo: string; anio: number; meses: unknown[]; personasAntes: unknown };
  assert.equal(http.periodo, 'anio');
  assert.equal(http.anio, 2020);
  assert.equal(http.meses.length, 12);
  assert.equal(http.personasAntes, null);
});

test('el año: doce meses y, en los de más gente, el acto de la Agenda más cercano antes del día fuerte', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await borrarDel2020();
  const acto = await db.evento.create({ data: { title: 'Reparto de papeletas de Semana Santa', startDate: new Date('2020-03-10T10:00:00Z') } });
  actoDePrueba = acto.id;
  await db.visitasDelDia.createMany({ data: [
    { fecha: dia('2020-01-15'), personas: 10, paginas: 12, personasMovil: 5 },
    { fecha: dia('2020-03-12'), personas: 90, paginas: 200, personasMovil: 70 },
    { fecha: dia('2020-03-13'), personas: 20, paginas: 30, personasMovil: 10 },
  ] });
  const r = await EstadisticasDeVisitasService.resumen('anio', 2020, new Date('2020-12-01T09:00:00Z'));
  assert.equal(r.meses.length, 12);
  assert.deepEqual(r.meses[0], { mes: 1, personas: 10, paginas: 12, hito: null });
  assert.deepEqual(r.meses[2], { mes: 3, personas: 110, paginas: 230, hito: 'Reparto de papele…' });
  assert.equal(r.personasAntes, null);
  assert.deepEqual(r.dias, []);
});

test('el registro se lee entero cada vez sin contar dos veces, y un día que ya no está entero no se pisa', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await borrarDel2020();
  const carpeta = await mkdtemp(path.join(os.tmpdir(), 'visitas-'));
  try {
    const PC = 'Mozilla/5.0 (Windows NT 10.0) Chrome/120';
    const l = (ip: string, ruta: string, cuando = '22/Jun/2020:10:00:00 +0200') =>
      `${ip} - - [${cuando}] "GET ${ruta} HTTP/1.1" 200 0 "https://www.instagram.com/" "${PC}"`;
    // El `.1` trae el día anterior y parte de hoy; basura y robots en medio.
    await writeFile(path.join(carpeta, 'visitas.log.1'), [l('1.1.1.0', '/', '21/Jun/2020:12:00:00 +0200'), 'linea rota'].join('\n'));
    await writeFile(path.join(carpeta, 'visitas.log'), [l('1.1.1.0', '/'), l('1.1.1.0', '/historia'), l('2.2.2.0', '/')].join('\n'));

    assert.equal(await EstadisticasDeVisitasService.actualizarDesdeElRegistro(carpeta), 2);
    assert.equal(await EstadisticasDeVisitasService.actualizarDesdeElRegistro(carpeta), 2);
    const guardados = await db.visitasDelDia.findMany({ where: { fecha: DEL_2020 }, orderBy: { fecha: 'asc' } });
    assert.deepEqual(guardados.map((d) => [d.fecha.toISOString().slice(0, 10), d.personas, d.paginas]), [['2020-06-21', 1, 1], ['2020-06-22', 2, 3]]);
    assert.equal(await db.visitasDeRuta.count({ where: { fecha: DEL_2020 } }), 3);
    assert.deepEqual(await db.visitasDeOrigen.findMany({ where: { fecha: dia('2020-06-22') }, select: { origen: true, personas: true } }), [{ origen: 'Instagram', personas: 2 }]);

    // El registro rotó y de hoy solo quedan dos páginas: lo guardado (3) es lo bueno.
    await writeFile(path.join(carpeta, 'visitas.log'), l('1.1.1.0', '/') + '\n');
    await rm(path.join(carpeta, 'visitas.log.1'));
    assert.equal(await EstadisticasDeVisitasService.actualizarDesdeElRegistro(carpeta), 0);
    assert.equal((await db.visitasDelDia.findUnique({ where: { fecha: dia('2020-06-22') } }))?.paginas, 3);

    // Sin registro, no hace nada ni falla.
    assert.equal(await EstadisticasDeVisitasService.actualizarDesdeElRegistro(path.join(carpeta, 'no-existe')), 0);
  } finally {
    await rm(carpeta, { recursive: true, force: true });
  }
});
