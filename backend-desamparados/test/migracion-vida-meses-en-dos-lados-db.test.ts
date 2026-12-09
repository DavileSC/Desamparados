// La migración `20270106110000_vida_meses_en_dos_lados`: la página Vida cambia
// su bloque de ocho tarjetas por el calendario de pared en «dos lados», y solo
// en ese caso. Se ejecuta su propio SQL, no una copia, sobre la fila `vida`
// (que se restaura al terminar).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import db from '../src/config/db.js';
import { problemaDeBloque } from '../src/schemas/bloques.schema.js';
import { SIN_DB } from './fixtures/sin-db.js';

const SQL = readFileSync(new URL('../prisma/migrations/20270106110000_vida_meses_en_dos_lados/migration.sql', import.meta.url), 'utf8');
let dbDisponible = false;
let antes: unknown = null;

type Bloque = { tipo: string; presentacion?: Record<string, unknown>; meses?: { titulo: string; texto: string; foto: string }[]; tarjetas?: unknown[] };

const tarjeta = (n: number) => ({ titulo: `T${n}`, descripcion: '', enlace: '', etiqueta: '', foto: '', fotoAlt: '' });
const tarjetas = (n: number, fondo = 'vino'): Bloque => ({ tipo: 'tarjetas', presentacion: { fondo, estilo: 'redondeadas' }, tarjetas: Array.from({ length: n }, (_, i) => tarjeta(i)) });
const texto: Bloque = { tipo: 'texto', presentacion: { fondo: 'vino' } };

/** Escribe `vida` con espacios en el JSON, como lo deja un `JSON_SET`: la migración no puede depender del formato. */
const guardar = (bloques: Bloque[]) =>
  db.$executeRawUnsafe("UPDATE `ContenidoPagina` SET `datos` = ? WHERE `slug` = 'vida'", JSON.stringify({ cabecera: { titulo: 'Vida' }, bloques }, null, 1));
const leer = async () => ((await db.contenidoPagina.findUnique({ where: { slug: 'vida' } }))!.datos as { bloques: Bloque[] }).bloques;

before(async () => {
  const timeout = new Promise<false>((r) => setTimeout(() => r(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (dbDisponible) antes = (await db.contenidoPagina.findUnique({ where: { slug: 'vida' } }))?.datos ?? null;
});

after(async () => {
  if (dbDisponible && antes !== null) await db.contenidoPagina.update({ where: { slug: 'vida' }, data: { datos: antes as never } });
  await db.$disconnect();
});

test('cambia las ocho tarjetas por los doce meses en dos lados, heredando el fondo, y no se repite', async (t) => {
  if (!dbDisponible || antes === null) return t.skip(SIN_DB);
  await guardar([texto, tarjetas(8, 'oscuro'), texto]);
  await db.$executeRawUnsafe(SQL);
  const bloques = await leer();
  assert.deepEqual(bloques.map((b) => b.tipo), ['texto', 'calendarioDePared', 'texto']);
  const calendario = bloques[1];
  assert.equal(calendario.presentacion?.disposicion, 'dosLados');
  assert.equal(calendario.presentacion?.fondo, 'oscuro');
  assert.equal(calendario.meses?.length, 12);
  assert.equal(calendario.meses?.[2].titulo, 'Sábado de Pasión');
  assert.match(calendario.meses?.[2].foto ?? '', /^\/images\//);
  assert.equal(calendario.meses?.[0].foto, '');
  assert.equal(problemaDeBloque(calendario), null, 'el bloque que escribe la migración tiene que pasar la validación');

  await db.$executeRawUnsafe(SQL);
  assert.deepEqual(await leer(), bloques);
});

test('un fondo de foto (que pide su foto) se queda en «ninguno»', async (t) => {
  if (!dbDisponible || antes === null) return t.skip(SIN_DB);
  await guardar([tarjetas(8, 'foto')]);
  await db.$executeRawUnsafe(SQL);
  const [calendario] = await leer();
  assert.equal(calendario.presentacion?.fondo, 'ninguno');
  assert.equal(problemaDeBloque(calendario), null);
});

test('no toca la página si ya tiene calendario, si las tarjetas no son ocho o si hay dos bloques de tarjetas', async (t) => {
  if (!dbDisponible || antes === null) return t.skip(SIN_DB);
  const calendario: Bloque = { tipo: 'calendarioDePared', presentacion: {}, meses: [] };
  for (const bloques of [[calendario, tarjetas(8)], [texto, tarjetas(3)], [tarjetas(8), tarjetas(8)], [texto]]) {
    await guardar(bloques);
    const guardado = await leer();
    await db.$executeRawUnsafe(SQL);
    assert.deepEqual(await leer(), guardado);
  }
});
