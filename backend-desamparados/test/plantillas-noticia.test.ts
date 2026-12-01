// test/plantillas-noticia.test.ts
//
// Las plantillas de noticias (etapa 2 de la ficha con redes, 02-12-2026): los
// huecos «[…]» que no dejan publicar, en la web y en las dos redes; las
// plantillas en la base, con las tres que siembra la migración; las listas de
// hashtags y emojis enteras, y quién puede tocar todo eso.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomInt } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { avisoDeHuecos, huecosDeLaWeb, huecosEn } from '../src/domain/redes.js';
import { problemaDelPie } from '../src/domain/instagram.js';
import { problemaDelTextoX } from '../../shared/x.mjs';
import { plantillaNoticiaSchema } from '../src/schemas/plantilla-noticia.schema.js';
import { NoticiaService } from '../src/services/noticia.service.js';
import { PlantillaNoticiaService } from '../src/services/plantilla-noticia.service.js';
import { CLAVE_EMOJIS, CLAVE_HASHTAGS, ListasDeRedesService } from '../src/services/redes/listas.service.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { SIN_DB } from './fixtures/sin-db.js';

describe('los huecos de una plantilla', () => {
  test('se encuentran entre corchetes, en una línea y con alguna letra', () => {
    assert.deepEqual(huecosEn('📆 AGENDA | [Qué], [cuándo]. [Horas].'), ['[Qué]', '[cuándo]', '[Horas]']);
    // El «[…]» de una cita recortada es escritura normal, no un hueco.
    assert.deepEqual(huecosEn('Dijo que «[…] es el día» y [3]'), []);
    assert.deepEqual(huecosEn('[abre aquí\ny cierra allí]'), []);
    assert.deepEqual(huecosEn('Sin nada que rellenar'), []);
  });

  test('el aviso dice cuántos quedan y cuáles, sin repetir', () => {
    assert.equal(avisoDeHuecos([]), null);
    assert.equal(avisoDeHuecos(['[lugar]']), 'Queda 1 hueco por rellenar: [lugar].');
    assert.equal(avisoDeHuecos(['[qué]', '[lugar]', '[qué]']), 'Quedan 3 huecos por rellenar: [qué] y [lugar].');
  });

  test('Instagram y X no dejan mandar un texto con huecos', () => {
    assert.match(problemaDelPie('ℹ️ COMUNICADO OFICIAL\n\n[Resumen].') ?? '', /Queda 1 hueco/);
    assert.match(problemaDelTextoX('📆 AGENDA | [Qué], [cuándo].') ?? '', /Quedan 2 huecos/);
    assert.equal(problemaDelTextoX('📆 AGENDA | Besamanos, el domingo.'), null);
  });

  test('en la web cuentan el título, el extracto y el texto, no el HTML', () => {
    assert.equal(huecosDeLaWeb({ titulo: 'Triduo', extracto: null, contenido: '<p>Sin huecos</p>' }), null);
    assert.match(huecosDeLaWeb({ titulo: '[Acto] el [día]', extracto: '', contenido: '<p>Texto</p>' }) ?? '', /\[Acto\] y \[día\]/);
    // Dos párrafos no forman un hueco entre los dos.
    assert.equal(huecosDeLaWeb({ titulo: 'T', extracto: null, contenido: '<p>a [b</p><p>c] d</p>' }), null);
  });
});

describe('el esquema de la plantilla', () => {
  const valida = {
    nombre: 'Agenda', etiqueta: '📆 AGENDA', uso: 'Cultos', igActiva: true, xActiva: false,
    webTitulo: '[Acto]', webExtracto: '', webContenido: '<p>[Lugar]</p>', igTexto: '[Qué]', igHashtags: ['#Uno'], xTexto: '', xHashtags: [],
  };
  const pasa = (body: Record<string, unknown>) => !(plantillaNoticiaSchema({ body }) as { summary?: string }).summary;

  test('con huecos y textos vacíos se guarda: es un punto de partida', () => {
    assert.ok(pasa(valida));
  });

  test('sin nombre, con ángulos fuera del HTML o con hashtags mal escritos, no', () => {
    assert.ok(!pasa({ ...valida, nombre: '  ' }));
    assert.ok(!pasa({ ...valida, webTitulo: '<b>Hola</b>' }));
    assert.ok(!pasa({ ...valida, igHashtags: ['sin almohadilla'] }));
    assert.ok(!pasa({ ...valida, igTexto: 'x'.repeat(2201) }));
  });
});

describe('las plantillas y las listas, en la base', () => {
  let dbDisponible = false;
  let server: Server;
  let baseUrl = '';
  const usuarios: Partial<Record<'ADMIN' | 'REDES' | 'SECRETARIA', number>> = {};
  const marca = `Zpl${Date.now().toString(36)}${randomInt(0, 1e6).toString(36)}`;
  const plantillas: number[] = [];
  const noticias: number[] = [];
  let listasAntes: Record<string, string | null> = {};
  let n = 0;
  const slug = () => `${marca.toLowerCase()}-${++n}`;

  const datos = (nombre: string) => ({
    nombre, etiqueta: '📆 AGENDA', uso: 'Para probar', igActiva: true, xActiva: true,
    webTitulo: ' [Acto] ', webExtracto: '[Cuándo]', webContenido: '<p onclick="x()">[Lugar]</p><script>alert(1)</script>',
    igTexto: '[Qué]', igHashtags: ['#Uno'], xTexto: '[Qué]', xHashtags: [],
  });

  async function pedir(ruta: string, { rol, metodo = 'GET', cuerpo }: { rol?: keyof typeof usuarios; metodo?: string; cuerpo?: unknown } = {}) {
    const res = await fetch(`${baseUrl}${ruta}`, {
      method: metodo,
      headers: {
        ...(rol ? { Cookie: `${COOKIE_CMS}=${generateToken(usuarios[rol]!, rol)}` } : {}),
        ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await res.text();
    return { status: res.status, cuerpo: texto ? JSON.parse(texto) : null };
  }

  before(async () => {
    const timeout = new Promise<false>((r) => setTimeout(() => r(false), 3000).unref());
    dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
    if (!dbDisponible) return;
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    for (const rol of ['ADMIN', 'REDES', 'SECRETARIA'] as const) usuarios[rol] = (await crearUsuarioPrueba(Role[rol])).id;
    for (const key of [CLAVE_HASHTAGS, CLAVE_EMOJIS]) listasAntes[key] = (await db.configuracion.findUnique({ where: { key } }))?.value ?? null;
  });

  after(async () => {
    if (dbDisponible) {
      server.close();
      await db.plantillaNoticia.deleteMany({ where: { OR: [{ id: { in: plantillas } }, { nombre: { startsWith: marca } }] } });
      await db.noticia.deleteMany({ where: { id: { in: noticias } } });
      // Como estaban: la base de desarrollo puede tener las listas de verdad.
      for (const [key, value] of Object.entries(listasAntes)) {
        if (value === null) await db.configuracion.deleteMany({ where: { key } });
        else await db.configuracion.upsert({ where: { key }, create: { key, value }, update: { value } });
      }
      await db.auditLog.deleteMany({ where: { userId: { in: Object.values(usuarios) } } });
      for (const id of Object.values(usuarios)) await borrarUsuarioPrueba(id);
    }
    await db.$disconnect();
  });

  test('la migración deja las tres de partida, sin la corporación escrita ni hashtags', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const todas = await PlantillaNoticiaService.listar();
    const nombres = todas.map((p) => p.nombre);
    for (const nombre of ['Agenda', 'Comunicado oficial', 'Merchandising']) assert.ok(nombres.includes(nombre), nombre);
    const agenda = todas.find((p) => p.nombre === 'Agenda')!;
    assert.equal(agenda.etiqueta, '📆 AGENDA');
    assert.ok(agenda.igTexto.includes('\n🕙 [Primera cita y hora]'));
    for (const p of todas.filter((x) => ['Agenda', 'Comunicado oficial', 'Merchandising'].includes(x.nombre))) {
      assert.deepEqual(p.igHashtags, []);
      assert.ok(!/Grupo|Hermandad|Cofrad|Desamparados/.test(JSON.stringify(p)), p.nombre);
    }
  });

  test('sin sesión no se ve nada, y Secretaría tampoco entra', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    assert.equal((await pedir('/api/plantillas-noticia')).status, 401);
    assert.equal((await pedir('/api/plantillas-noticia', { rol: 'SECRETARIA' })).status, 403);
    assert.equal((await pedir('/api/plantillas-noticia', { rol: 'REDES' })).status, 200);
    assert.equal((await pedir('/api/redes/listas', { metodo: 'PUT', cuerpo: { hashtags: [], emojis: [] } })).status, 401);
    assert.equal((await pedir('/api/redes/listas', { rol: 'SECRETARIA', metodo: 'PUT', cuerpo: { hashtags: [], emojis: [] } })).status, 403);
  });

  test('crear la pone al final, con el HTML saneado; editar y borrar', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const creada = await pedir('/api/plantillas-noticia', { rol: 'REDES', metodo: 'POST', cuerpo: datos(`${marca} uno`) });
    assert.equal(creada.status, 201);
    plantillas.push(creada.cuerpo.id);
    assert.equal(creada.cuerpo.webTitulo, '[Acto]');
    assert.equal(creada.cuerpo.webContenido, '<p>[Lugar]</p>');
    assert.deepEqual(creada.cuerpo.igHashtags, ['#Uno']);
    const ultima = Math.max(...(await PlantillaNoticiaService.listar()).map((p) => p.orden));
    assert.equal(creada.cuerpo.orden, ultima);

    const repetida = await pedir('/api/plantillas-noticia', { rol: 'ADMIN', metodo: 'POST', cuerpo: datos(`${marca} uno`) });
    assert.equal(repetida.status, 409);
    assert.match(repetida.cuerpo.error ?? repetida.cuerpo.message ?? '', /ese nombre/);

    const editada = await pedir(`/api/plantillas-noticia/${creada.cuerpo.id}`, { rol: 'REDES', metodo: 'PUT', cuerpo: { ...datos(`${marca} dos`), xActiva: false } });
    assert.equal(editada.status, 200);
    assert.equal(editada.cuerpo.nombre, `${marca} dos`);
    assert.equal(editada.cuerpo.xActiva, false);

    assert.equal((await pedir(`/api/plantillas-noticia/${creada.cuerpo.id}`, { rol: 'REDES', metodo: 'DELETE' })).status, 204);
    assert.equal((await pedir(`/api/plantillas-noticia/${creada.cuerpo.id}`, { rol: 'REDES', metodo: 'DELETE' })).status, 404);
  });

  test('las listas se guardan enteras, sin repetidos y con emojis de verdad', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const res = await pedir('/api/redes/listas', { rol: 'REDES', metodo: 'PUT', cuerpo: { hashtags: ['#Uno', '#uno', '#Dos'], emojis: ['📆', '🕯️', '📆'] } });
    assert.equal(res.status, 200);
    assert.deepEqual(res.cuerpo, { hashtags: ['#Uno', '#Dos'], emojis: ['📆', '🕯️'] });
    assert.equal((await pedir('/api/redes/listas', { rol: 'REDES', metodo: 'PUT', cuerpo: { hashtags: [], emojis: ['hola'] } })).status, 400);
    assert.deepEqual(await ListasDeRedesService.listas(), { hashtags: ['#Uno', '#Dos'], emojis: ['📆', '🕯️'] });
  });

  test('una noticia con huecos se guarda de borrador, pero no se publica', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const conHuecos = { titulo: '[Acto] el [día]', contenido: '<p>En [lugar].</p>', imagenUrl: '/storage/public/a.jpg' };
    const borrador = await NoticiaService.crear({ ...conHuecos, slug: slug(), visible: false });
    noticias.push(borrador.id);
    await assert.rejects(NoticiaService.crear({ ...conHuecos, slug: slug(), visible: true }), /Quedan 3 huecos por rellenar/);
    await assert.rejects(NoticiaService.actualizar(borrador.id, { visible: true }), /Quedan 3 huecos/);
    const rellena = await NoticiaService.actualizar(borrador.id, { titulo: 'Besamanos el domingo', contenido: '<p>En la parroquia.</p>', visible: true });
    assert.equal(rellena.visible, true);
  });

  test('una publicada con corchetes de antes se sigue pudiendo tocar en lo demás', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const antigua = await db.noticia.create({
      data: { slug: slug(), titulo: 'Cartel [actualizado]', contenido: '<p>Texto</p>', visible: true, imagenUrl: '/storage/public/a.jpg' },
    });
    noticias.push(antigua.id);
    const cambiada = await NoticiaService.actualizar(antigua.id, { titulo: 'Cartel [actualizado]', encuadreX: 30 });
    assert.equal(cambiada.encuadreX, 30);
    await assert.rejects(NoticiaService.actualizar(antigua.id, { titulo: 'Cartel [de nuevo]' }), /Queda 1 hueco/);
  });
});
