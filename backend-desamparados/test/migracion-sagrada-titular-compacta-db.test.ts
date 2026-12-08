// La migración `20270106100000_sagrada_titular_detalles_compactos`: quita la
// cronología «De Valencia a los Corazones», pone los detalles en compacto, la
// galería en mosaico y añade «El manto» y «El rosario» con las fotos del ajuar.
// Se ejecuta su propio SQL, no una copia, y dentro de una transacción que se
// deshace al final: las páginas de la base de desarrollo no se tocan.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import db from '../src/config/db.js';
import { SIN_DB } from './fixtures/sin-db.js';

const SQL = readFileSync(new URL('../prisma/migrations/20270106100000_sagrada_titular_detalles_compactos/migration.sql', import.meta.url), 'utf8');
// Sin los comentarios, y sentencia a sentencia: las variables `@ruta` viven en
// la conexión y la transacción las mantiene en la misma.
const SENTENCIAS = SQL.split('\n').filter((l) => !l.startsWith('--')).join('\n').split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);

const DESHACER = new Error('deshacer');
let dbDisponible = false;

before(async () => {
  const timeout = new Promise<false>((r) => setTimeout(() => r(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
});
after(async () => { await db.$disconnect(); });

const detalle = (titulo: string) => ({ titulo, texto: 'x', foto: { url: `/images/ajuar/${titulo}.webp`, alt: titulo } });
const SAGRADA = {
  cabecera: { titulo: 'Sagrada titular', subtitulo: '', foto: '', fotoAlt: '' },
  bloques: [
    { tipo: 'texto', titulo: '', html: '<p>Hola</p>' },
    { tipo: 'detalles', titulo: '', presentacion: { ancla: 'ajuar' }, detalles: [detalle('El rostro'), detalle('La saya')] },
    { tipo: 'cronologia', titulo: 'De Valencia a los Corazones', hitos: [] },
    { tipo: 'galeria', titulo: 'Galería', medios: [] },
    { tipo: 'cronologia', titulo: 'Otra cronología', hitos: [] },
  ],
};
const AJUAR = {
  cabecera: { titulo: 'Ajuar', subtitulo: '', foto: '', fotoAlt: '' },
  bloques: [{ tipo: 'carrusel', titulo: '', piezas: [
    { titulo: 'Manto', texto: 'T', foto: { url: '/images/ajuar/manto.webp', alt: 'El manto azul', pie: '' } },
    { titulo: 'Rosario', texto: 'T', foto: { url: '/images/ajuar/rosario.webp', alt: 'El rosario negro', pie: '' } },
  ] }],
};

/** Prepara las dos páginas, pasa la migración las veces pedidas y devuelve cómo queda la de la Sagrada titular. */
async function migrar(sagrada: unknown, ajuar: unknown, veces = 1) {
  let resultado: any;
  try {
    await db.$transaction(async (tx) => {
      for (const [slug, datos] of [['sagrada-titular', sagrada], ['ajuar', ajuar]] as const) {
        await tx.contenidoPagina.upsert({ where: { slug }, update: { datos: datos as never }, create: { slug, datos: datos as never } });
      }
      for (let i = 0; i < veces; i++) for (const sentencia of SENTENCIAS) await tx.$executeRawUnsafe(sentencia);
      resultado = (await tx.contenidoPagina.findUnique({ where: { slug: 'sagrada-titular' } }))!.datos;
      throw DESHACER;
    });
  } catch (e) {
    if (e !== DESHACER) throw e;
  }
  return resultado as typeof SAGRADA;
}

test('quita la cronología de Valencia, compacta los detalles, pone la galería en mosaico y añade manto y rosario', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const { bloques } = await migrar(SAGRADA, AJUAR);
  assert.deepEqual(bloques.map((b) => b.titulo), ['', '', 'Galería', 'Otra cronología'], 'solo cae la cronología de Valencia');
  const detalles = bloques[1] as any;
  assert.deepEqual(detalles.presentacion, { ancla: 'ajuar', tamano: 'compacto' }, 'el ancla se conserva');
  assert.deepEqual(detalles.detalles.map((d: any) => d.titulo), ['El rostro', 'La saya', 'El manto', 'El rosario']);
  assert.deepEqual(detalles.detalles[2], { titulo: 'El manto', texto: '', foto: { url: '/images/ajuar/manto.webp', alt: 'El manto azul' } });
  assert.equal(detalles.detalles[3].foto.url, '/images/ajuar/rosario.webp');
  assert.deepEqual((bloques[2] as any).presentacion, { disposicion: 'mosaico' });
});

test('es idempotente: pasarla dos veces deja lo mismo que una', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  assert.deepEqual(await migrar(SAGRADA, AJUAR, 2), await migrar(SAGRADA, AJUAR, 1));
});

test('sin la pieza del ajuar no inventa los dos detalles, y sin galería ni cronología no falla', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const sin = { ...SAGRADA, bloques: [SAGRADA.bloques[0], SAGRADA.bloques[1]] };
  const { bloques } = await migrar(sin, { ...AJUAR, bloques: [] });
  const detalles = bloques[1] as any;
  assert.equal(detalles.presentacion.tamano, 'compacto');
  assert.deepEqual(detalles.detalles.map((d: any) => d.titulo), ['El rostro', 'La saya']);
});
