// La migración `20270112100000_vida_un_mes`: el `calendarioDePared` de la página
// `vida` pasa a `unMes` si estaba en `dosLados` o sin valor, y no si el Grupo
// lo dejó en `pared`. Se ejecuta su propio SQL dentro de una transacción que
// se deshace al final: las páginas de la base de desarrollo no se tocan.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import db from '../src/config/db.js';
import { SIN_DB } from './fixtures/sin-db.js';

const SQL = readFileSync(new URL('../prisma/migrations/20270112100000_vida_un_mes/migration.sql', import.meta.url), 'utf8');
const SENTENCIAS = SQL.split('\n').filter((l) => !l.startsWith('--')).join('\n').split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);

const DESHACER = new Error('deshacer');
let dbDisponible = false;

before(async () => {
  const timeout = new Promise<false>((r) => setTimeout(() => r(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
});
after(async () => { await db.$disconnect(); });

const pagina = (disposicion: string | null) => ({
  cabecera: { titulo: 'Vida', subtitulo: '', foto: '', fotoAlt: '' },
  bloques: [
    { tipo: 'texto', titulo: '', presentacion: {}, html: '<p>x</p>' },
    { tipo: 'calendarioDePared', titulo: 'Un año en el Grupo', presentacion: { fondo: 'vino', disposicion: disposicion ?? undefined }, meses: [] },
  ],
});

async function migrar(datos: unknown, veces = 1) {
  let resultado: any;
  try {
    await db.$transaction(async (tx) => {
      await tx.contenidoPagina.upsert({ where: { slug: 'vida' }, update: { datos: datos as never }, create: { slug: 'vida', datos: datos as never } });
      for (let i = 0; i < veces; i++) for (const sentencia of SENTENCIAS) await tx.$executeRawUnsafe(sentencia);
      resultado = (await tx.contenidoPagina.findUnique({ where: { slug: 'vida' } }))!.datos;
      throw DESHACER;
    });
  } catch (e) {
    if (e !== DESHACER) throw e;
  }
  return resultado as ReturnType<typeof pagina>;
}

test('pasa el calendario de dosLados a unMes, conservando el resto de la presentación', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  const { bloques } = await migrar(pagina('dosLados'));
  assert.deepEqual(bloques[1].presentacion, { fondo: 'vino', disposicion: 'unMes' });
});

test('sin valor también pasa a unMes', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  assert.equal((await migrar(pagina(null))).bloques[1].presentacion.disposicion, 'unMes');
});

test('respeta «pared» y es repetible', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  assert.equal((await migrar(pagina('pared'))).bloques[1].presentacion.disposicion, 'pared');
  assert.deepEqual(await migrar(pagina('dosLados'), 2), await migrar(pagina('dosLados'), 1));
});
