// La migración `20270111100000_ajuar_una_a_una`: el bloque `detalles` con ancla
// `ajuar` de Sagrada titular pasa de `compacto` a `unaAUna`, y solo si seguía
// en `compacto`. Se ejecuta su propio SQL dentro de una transacción que se
// deshace al final: las páginas de la base de desarrollo no se tocan.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import db from '../src/config/db.js';
import { SIN_DB } from './fixtures/sin-db.js';

const SQL = readFileSync(new URL('../prisma/migrations/20270111100000_ajuar_una_a_una/migration.sql', import.meta.url), 'utf8');
const SENTENCIAS = SQL.split('\n').filter((l) => !l.startsWith('--')).join('\n').split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);

const DESHACER = new Error('deshacer');
let dbDisponible = false;

before(async () => {
  const timeout = new Promise<false>((r) => setTimeout(() => r(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
});
after(async () => { await db.$disconnect(); });

const detalle = (titulo: string) => ({ titulo, texto: 'x', foto: { url: `/images/ajuar/${titulo}.webp`, alt: titulo } });
const pagina = (tamano: string | null) => ({
  cabecera: { titulo: 'Sagrada titular', subtitulo: '', foto: '', fotoAlt: '' },
  bloques: [
    { tipo: 'detalles', titulo: 'Otros', presentacion: { ancla: 'otros', tamano: 'compacto' }, detalles: [detalle('A')] },
    { tipo: 'detalles', titulo: '', presentacion: { ancla: 'ajuar', ...(tamano ? { tamano } : {}) }, detalles: [detalle('El rostro')] },
  ],
});

async function migrar(datos: unknown, veces = 1) {
  let resultado: any;
  try {
    await db.$transaction(async (tx) => {
      await tx.contenidoPagina.upsert({ where: { slug: 'sagrada-titular' }, update: { datos: datos as never }, create: { slug: 'sagrada-titular', datos: datos as never } });
      for (let i = 0; i < veces; i++) for (const sentencia of SENTENCIAS) await tx.$executeRawUnsafe(sentencia);
      resultado = (await tx.contenidoPagina.findUnique({ where: { slug: 'sagrada-titular' } }))!.datos;
      throw DESHACER;
    });
  } catch (e) {
    if (e !== DESHACER) throw e;
  }
  return resultado as ReturnType<typeof pagina>;
}

test('pasa el ajuar de compacto a unaAUna y no toca los otros detalles', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const { bloques } = await migrar(pagina('compacto'));
  assert.deepEqual(bloques[1].presentacion, { ancla: 'ajuar', tamano: 'unaAUna' });
  assert.equal((bloques[0].presentacion as any).tamano, 'compacto');
});

test('es repetible, y respeta lo que el Grupo ya cambió', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  assert.deepEqual(await migrar(pagina('compacto'), 2), await migrar(pagina('compacto'), 1));
  assert.equal((await migrar(pagina('grande'))).bloques[1].presentacion.tamano, 'grande');
  assert.equal((await migrar(pagina(null))).bloques[1].presentacion.tamano, undefined);
});
