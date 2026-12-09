// Las migraciones del 09-12-2026 de contenido de producción: los cuatro sitios
// de interés del recorrido, los tres estandartes de Enseres y el trono a dos
// columnas. Se ejecuta su
// propio SQL, no una copia, sobre las filas `recorrido` y `patrimonio` (que se
// restauran al terminar).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import db from '../src/config/db.js';
import { problemaDeBloque } from '../src/schemas/bloques.schema.js';
import { SIN_DB } from './fixtures/sin-db.js';

// El cliente no admite varias sentencias en una llamada: se parte por sentencias
// y van todas en una transacción, para que las variables `@ruta` sigan en la
// misma conexión, como en `prisma migrate deploy`.
const sentencias = (carpeta: string) =>
  readFileSync(new URL(`../prisma/migrations/${carpeta}/migration.sql`, import.meta.url), 'utf8')
    .split(/\r?\n/).filter((l) => !l.startsWith('--')).join('\n').split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
const migrar = (lista: string[]) => db.$transaction(async (tx) => { for (const s of lista) await tx.$executeRawUnsafe(s); });
const SITIOS = sentencias('20270108100000_recorrido_sitios_de_interes');
const ESTANDARTES = sentencias('20270109100000_enseres_estandartes');
const TRONO = sentencias('20270110100000_trono_a_dos_columnas');

type Bloque = Record<string, unknown> & { tipo: string };
let dbDisponible = false;
const antes = new Map<string, unknown>();

/** Escribe la página con espacios en el JSON, como lo deja un `JSON_SET`: la migración no puede depender del formato. */
const guardar = (slug: string, bloques: Bloque[]) =>
  db.$executeRawUnsafe('UPDATE `ContenidoPagina` SET `datos` = ? WHERE `slug` = ?', JSON.stringify({ cabecera: { titulo: slug }, bloques }, null, 1), slug);
const leer = async (slug: string) => ((await db.contenidoPagina.findUnique({ where: { slug } }))!.datos as { bloques: Bloque[] }).bloques;

before(async () => {
  const timeout = new Promise<false>((r) => setTimeout(() => r(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (!dbDisponible) return;
  for (const slug of ['recorrido', 'patrimonio']) antes.set(slug, (await db.contenidoPagina.findUnique({ where: { slug } }))?.datos ?? null);
});

after(async () => {
  for (const [slug, datos] of antes) if (datos !== null) await db.contenidoPagina.update({ where: { slug }, data: { datos: datos as never } });
  await db.$disconnect();
});

// El itinerario tal como está en producción, con un recorrido mínimo (la línea real tiene 174 puntos).
const peña = { hora: '', lugar: 'Peña de C. Río Duratón', enRuta: 0.7356, nota: 'Saetas a la Virgen', minutos: 10 };
const itinerario = (paradas: unknown[]): Bloque => ({
  tipo: 'itinerario', titulo: 'Itinerario y horarios aproximados', presentacion: {}, paradas,
  recorrido: { linea: [[-4.449227, 36.711919], [-4.449263, 36.712047]], esquinas: [], rectos: [], pegado: true, calles: [{ nombre: 'C. Alozaina', desde: 0 }], salida: '18:00', entrada: '00:00' },
});
const texto: Bloque = { tipo: 'texto', titulo: '', presentacion: {}, html: '<p>Hola</p>' };

test('recorrido: de la peña sola a los cuatro sitios, en orden, y no se repite', async (t) => {
  if (!dbDisponible || antes.get('recorrido') == null) return t.skip(SIN_DB);
  await guardar('recorrido', [texto, itinerario([peña])]);
  await migrar(SITIOS);
  const bloques = await leer('recorrido');
  const paradas = bloques[1].paradas as { lugar: string; enRuta: number }[];
  assert.deepEqual(paradas.map((p) => p.lugar), ['Parroquia Sagrada Familia', 'Calle Alozaina', 'Peña de C. Río Duratón', 'Calle Río Mao']);
  assert.deepEqual(paradas[2], peña, 'la peña se queda como estaba');
  assert.deepEqual(paradas.map((p) => p.enRuta), [...paradas.map((p) => p.enRuta)].sort((a, b) => a - b), 'en el orden del recorrido');

  await migrar(SITIOS);
  assert.deepEqual(await leer('recorrido'), bloques);
});

test('recorrido: si los sitios ya se cambiaron en el CMS, no se toca', async (t) => {
  if (!dbDisponible || antes.get('recorrido') == null) return t.skip(SIN_DB);
  for (const paradas of [[], [{ ...peña, lugar: 'Otra peña' }], [peña, peña]]) {
    await guardar('recorrido', [itinerario(paradas)]);
    const guardado = await leer('recorrido');
    await migrar(SITIOS);
    assert.deepEqual(await leer('recorrido'), guardado);
  }
});

const pieza = (titulo: string) => ({ familia: '', titulo, texto: 'Texto.', foto: { url: '', alt: '', pie: '' }, datos: [] });
const catalogo = (n: number): Bloque => ({ tipo: 'carrusel', titulo: '', presentacion: { disposicion: 'catalogo' }, piezas: Array.from({ length: n }, (_, i) => pieza(`Pieza ${i}`)) });

test('enseres: los tres estandartes al final del catálogo, válidos, y no se repiten', async (t) => {
  if (!dbDisponible || antes.get('patrimonio') == null) return t.skip(SIN_DB);
  await guardar('patrimonio', [texto, catalogo(3), texto]);
  await migrar(ESTANDARTES);
  const bloques = await leer('patrimonio');
  const piezas = bloques[1].piezas as { titulo: string }[];
  assert.deepEqual(piezas.slice(3).map((p) => p.titulo), ['Estandartes del Vía Crucis', 'Estandarte de la Sagrada Titular', 'Estandarte Sine Labe Concepta']);
  assert.equal(problemaDeBloque(bloques[1]), null, 'el bloque que escribe la migración tiene que pasar la validación');

  await migrar(ESTANDARTES);
  assert.deepEqual(await leer('patrimonio'), bloques);
});

test('enseres: sin catálogo o sin sitio para tres más, no se toca', async (t) => {
  if (!dbDisponible || antes.get('patrimonio') == null) return t.skip(SIN_DB);
  for (const bloques of [[texto], [catalogo(18)], [{ ...catalogo(2), presentacion: { disposicion: 'pase' } }]]) {
    await guardar('patrimonio', bloques);
    const guardado = await leer('patrimonio');
    await migrar(ESTANDARTES);
    assert.deepEqual(await leer('patrimonio'), guardado);
  }
});

const textoDelTrono = (presentacion: Record<string, string>): Bloque => ({
  tipo: 'texto', titulo: '', presentacion,
  html: '<p>El trono de Nuestra Señora de los Desamparados procede de la Archicofradía de los Dolores de San Juan, que en 2015 cedió el antiguo trono.</p><p>Su historia.</p>',
});

test('trono: de estrecho a dos columnas con ancho normal, solo su texto, y no se repite', async (t) => {
  if (!dbDisponible || antes.get('patrimonio') == null) return t.skip(SIN_DB);
  const otroEstrecho = { ...texto, presentacion: { ancho: 'estrecho' } };
  await guardar('patrimonio', [otroEstrecho, catalogo(1), textoDelTrono({ ancho: 'estrecho' })]);
  await migrar(TRONO);
  const bloques = await leer('patrimonio');
  assert.deepEqual(bloques[2].presentacion, { columnas: '2' });
  assert.deepEqual(bloques[0], otroEstrecho, 'otro texto estrecho de la página no se toca');
  assert.equal(problemaDeBloque(bloques[2]), null);

  await migrar(TRONO);
  assert.deepEqual(await leer('patrimonio'), bloques);
});

test('trono: si su texto ya se cambió de forma en el CMS, o no está, no se toca', async (t) => {
  if (!dbDisponible || antes.get('patrimonio') == null) return t.skip(SIN_DB);
  for (const bloques of [[texto], [textoDelTrono({})], [textoDelTrono({ ancho: 'ancho' })], [textoDelTrono({ ancho: 'estrecho', columnas: '1' })]]) {
    await guardar('patrimonio', bloques);
    const guardado = await leer('patrimonio');
    await migrar(TRONO);
    assert.deepEqual(await leer('patrimonio'), guardado);
  }
});
