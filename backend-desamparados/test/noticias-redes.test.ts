// test/noticias-redes.test.ts
//
// Lo preparado para Instagram y X en la ficha de la noticia (01-12-2026): el
// esquema, que se guarda con la noticia, que la web pública no lo ve, y las
// listas de hashtags que ofrece la ficha.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomInt } from 'node:crypto';
import db from '../src/config/db.js';
import { actualizarNoticiaSchema, crearNoticiaSchema } from '../src/schemas/noticia.schema.js';
import { NoticiaService } from '../src/services/noticia.service.js';
import { CLAVE_HASHTAGS, ListasDeRedesService } from '../src/services/redes/listas.service.js';
import { SIN_DB } from './fixtures/sin-db.js';

const pasa = (esquema: typeof crearNoticiaSchema | typeof actualizarNoticiaSchema, body: Record<string, unknown>) =>
  !(esquema.onDeepUndeclaredKey('delete')({ body, query: {}, params: {} }) as { summary?: string }).summary;

const base = { titulo: 'Triduo', contenido: '<p>Texto</p>' };

describe('el esquema de los borradores de las redes', () => {
  test('un borrador a medias se guarda: vacío, largo de más para Instagram o con huecos', () => {
    assert.ok(pasa(actualizarNoticiaSchema, { igActiva: true, igTexto: '', xTexto: 'x'.repeat(400) }));
    assert.ok(pasa(actualizarNoticiaSchema, { igTexto: null, xTexto: null }));
    assert.ok(!pasa(actualizarNoticiaSchema, { igTexto: 'x'.repeat(5001) }));
  });

  test('los hashtags, con # y sin espacios ni signos, y treinta como mucho', () => {
    assert.ok(pasa(crearNoticiaSchema, { ...base, igHashtags: ['#Málaga', '#Semana_Santa'] }));
    assert.ok(!pasa(crearNoticiaSchema, { ...base, igHashtags: ['Málaga'] }));
    assert.ok(!pasa(actualizarNoticiaSchema, { xHashtags: ['#con espacio'] }));
    assert.ok(!pasa(actualizarNoticiaSchema, { igHashtags: Array.from({ length: 31 }, (_, i) => `#h${i}`) }));
  });

  test('el recorte es uno de los tres, y el cartel una imagen del propio sitio', () => {
    assert.ok(pasa(actualizarNoticiaSchema, { igRecorte: 'apaisada' }));
    assert.ok(!pasa(actualizarNoticiaSchema, { igRecorte: '16:9' }));
    assert.ok(pasa(crearNoticiaSchema, { ...base, igImagenUrl: '/storage/public/a.jpg' }));
    assert.ok(!pasa(crearNoticiaSchema, { ...base, igImagenUrl: 'https://ajena.com/a.jpg' }));
  });
});

describe('los borradores de las redes, en la base', () => {
  let dbDisponible = false;
  const marca = `Zred${Date.now().toString(36)}${randomInt(0, 1e6).toString(36)}`;
  const ids: number[] = [];
  let hashtagsAntes: string | null = null;
  let n = 0;
  const slug = () => `${marca.toLowerCase()}-${++n}`;

  before(async () => {
    const timeout = new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), 3000).unref());
    dbDisponible = (await Promise.race([db.$queryRaw`SELECT 1`.then(() => 'ok' as const).catch(() => 'error' as const), timeout])) === 'ok';
    if (dbDisponible) hashtagsAntes = (await db.configuracion.findUnique({ where: { key: CLAVE_HASHTAGS } }))?.value ?? null;
  });

  after(async () => {
    if (dbDisponible) {
      await db.noticia.deleteMany({ where: { id: { in: ids } } });
      // Como estaba: la base de desarrollo puede tener los hashtags de verdad.
      if (hashtagsAntes === null) await db.configuracion.deleteMany({ where: { key: CLAVE_HASHTAGS } });
      else await db.configuracion.update({ where: { key: CLAVE_HASHTAGS }, data: { value: hashtagsAntes } });
    }
    await db.$disconnect();
  });

  test('se guardan con la noticia, y desmarcar no tira lo preparado', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const creada = await NoticiaService.crear({
      ...base, slug: slug(), visible: false,
      igActiva: true, igTexto: '📆 AGENDA', igHashtags: ['#Uno'], igRecorte: 'cuadrada', igImagenUrl: '/storage/public/cartel.jpg',
      xActiva: true, xTexto: 'Corto', xHashtags: ['#Dos'], xConImagen: false,
    });
    ids.push(creada.id);
    assert.equal(creada.igImagenUrl, '/storage/public/cartel.jpg');
    const desmarcada = await NoticiaService.actualizar(creada.id, { igActiva: false, xActiva: false });
    assert.equal(desmarcada.igActiva, false);
    assert.equal(desmarcada.igTexto, '📆 AGENDA');
    assert.deepEqual(desmarcada.igHashtags, ['#Uno']);
    assert.equal(desmarcada.xTexto, 'Corto');
    assert.equal(desmarcada.xConImagen, false);
  });

  test('la web pública no recibe nada de lo preparado para las redes', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const publicada = await NoticiaService.crear({
      ...base, slug: slug(), imagenUrl: '/storage/public/a.jpg', igActiva: true, igTexto: 'Secreto a medias', xTexto: 'Otro',
    });
    ids.push(publicada.id);
    const sinRedes = (n: object) => ['igActiva', 'igTexto', 'igHashtags', 'igRecorte', 'igImagenUrl', 'xActiva', 'xTexto', 'xHashtags', 'xConImagen']
      .every((campo) => !(campo in n));
    const ficha = await NoticiaService.porDireccion(publicada.slug);
    assert.ok(ficha && sinRedes(ficha));
    const { data } = await NoticiaService.archivoPublico({ page: 1, limit: 50 });
    assert.ok(data.every(sinRedes));
    assert.ok((await NoticiaService.deLaPortada()).every(sinRedes));
    // El CMS, en cambio, sí.
    assert.equal((await NoticiaService.porId(publicada.id))?.igTexto, 'Secreto a medias');
  });

  test('un hashtag guardado para otras veces no se repite, aunque cambien las mayúsculas', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    await db.configuracion.deleteMany({ where: { key: CLAVE_HASHTAGS } });
    assert.deepEqual((await ListasDeRedesService.listas()).hashtags, []);
    await ListasDeRedesService.guardarHashtag('#SemanaSanta');
    const listas = await ListasDeRedesService.guardarHashtag('#semanasanta');
    assert.deepEqual(listas.hashtags, ['#SemanaSanta']);
  });

  test('una lista estropeada a mano se lee vacía en vez de romper la ficha', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    await db.configuracion.upsert({ where: { key: CLAVE_HASHTAGS }, create: { key: CLAVE_HASHTAGS, value: '{roto' }, update: { value: '{roto' } });
    assert.deepEqual((await ListasDeRedesService.listas()).hashtags, []);
  });
});
