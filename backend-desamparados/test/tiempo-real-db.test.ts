// El CMS en directo (docs/tiempo-real.md): el canal común, qué cargo recibe
// qué tema, los avisos tras cada escritura (y ninguno si falla), las listas
// compartidas de la mesa y la cifra de solicitudes del panel.
// Cada prueba siembra lo suyo y lo recoge al terminar.

import './fixtures/almacen-temporal.js';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { avisar, escucharCms, puedeVerElTema, CARGOS_DEL_TEMA, type AvisoCms, type TemaCms } from '../src/services/avisos-cms.js';
import { avisarALaMesa } from '../src/services/procesion/avisos-mesa.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba, crearMenorPendiente } from './fixtures/usuarios.js';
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

const espera = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const cookie = (id: number, rol: Role) => `${COOKIE_CMS}=${generateToken(id, rol)}`;

/** Lo que se avisa mientras corre `accion`. El aviso sale al terminar la respuesta: se le da un respiro. */
async function avisosDurante(accion: () => Promise<unknown>): Promise<AvisoCms[]> {
  const vistos: AvisoCms[] = [];
  const dejar = escucharCms((a) => vistos.push(a));
  try {
    await accion();
    await espera(150);
  } finally {
    dejar();
  }
  return vistos;
}

async function llamar(rol: Role, id: number, ruta: string, metodo = 'GET', cuerpo?: unknown) {
  return fetch(`${baseUrl}${ruta}`, {
    method: metodo,
    headers: { Cookie: cookie(id, rol), ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
}

describe('qué cargo recibe qué tema', () => {
  test('el mapa sale de los cargos de las rutas de cada sección', () => {
    const esperado: Record<TemaCms, Role[]> = {
      hermanos: [Role.ADMIN, Role.SECRETARIA, Role.HERMANO_MAYOR],
      inventario: [Role.ADMIN, Role.ALBACERIA, Role.HERMANO_MAYOR],
      noticias: [Role.ADMIN, Role.REDES, Role.HERMANO_MAYOR],
      mesa: [Role.ADMIN, Role.TESORERIA, Role.SECRETARIA, Role.ALBACERIA],
    };
    for (const tema of Object.keys(esperado) as TemaCms[]) {
      assert.deepEqual([...CARGOS_DEL_TEMA[tema]].sort(), [...esperado[tema]].sort(), tema);
    }
    assert.equal(puedeVerElTema(Role.REDES, 'hermanos'), false);
    assert.equal(puedeVerElTema(Role.TESORERIA, 'inventario'), false);
    assert.equal(puedeVerElTema(Role.HERMANO_MAYOR, 'mesa'), false);
    assert.equal(puedeVerElTema(Role.USER, 'noticias'), false);
    assert.equal(puedeVerElTema(undefined, 'noticias'), false);
  });

  test('avisarALaMesa es el tema mesa con los mismos campos', async () => {
    const vistos = await avisosDurante(async () => avisarALaMesa({ que: 'lista', hermanoId: 7, salidaId: 3, zona: 'TUNICAS' }));
    assert.deepEqual(vistos, [{ tema: 'mesa', que: 'lista', hermanoId: 7, salidaId: 3, zona: 'TUNICAS' }]);
  });
});

describe('el canal GET /api/cms/eventos', () => {
  /** Lee el canal durante `ms` y devuelve los avisos que llegaron. */
  async function leer(canal: Response, ms: number): Promise<AvisoCms[]> {
    const lector = canal.body!.getReader();
    const decodificador = new TextDecoder();
    let texto = '';
    const limite = Date.now() + ms;
    while (Date.now() < limite) {
      const leido = await Promise.race([lector.read(), espera(Math.max(1, limite - Date.now())).then(() => null)]);
      if (!leido || leido.done) break;
      texto += decodificador.decode(leido.value);
    }
    await lector.cancel().catch(() => undefined);
    return texto.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)) as AvisoCms);
  }

  test('sin sesión no abre (401)', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    assert.equal((await fetch(`${baseUrl}/api/cms/eventos`)).status, 401);
  });

  test('cada cargo recibe solo los temas de sus secciones', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const cargos = [Role.REDES, Role.ALBACERIA, Role.SECRETARIA, Role.TESORERIA, Role.HERMANO_MAYOR, Role.ADMIN];
    const usuarios = await Promise.all(cargos.map((c) => crearUsuarioPrueba(c)));
    const cortes = cargos.map(() => new AbortController());
    try {
      const canales = await Promise.all(usuarios.map((u, i) => fetch(`${baseUrl}/api/cms/eventos`, {
        headers: { Cookie: cookie(u.id, cargos[i]!) }, signal: cortes[i]!.signal,
      })));
      for (const c of canales) {
        assert.equal(c.status, 200);
        assert.match(c.headers.get('content-type') ?? '', /text\/event-stream/);
      }
      const lecturas = Promise.all(canales.map((c) => leer(c, 600)));
      await espera(100);
      for (const tema of ['hermanos', 'inventario', 'noticias', 'mesa'] as const) avisar(tema);
      const recibidos = (await lecturas).map((avisos) => avisos.map((a) => a.tema));

      assert.deepEqual(recibidos[0], ['noticias'], 'REDES');
      assert.deepEqual(recibidos[1], ['inventario', 'mesa'], 'ALBACERIA');
      assert.deepEqual(recibidos[2], ['hermanos', 'mesa'], 'SECRETARIA');
      assert.deepEqual(recibidos[3], ['mesa'], 'TESORERIA');
      assert.deepEqual(recibidos[4], ['hermanos', 'inventario', 'noticias'], 'HERMANO_MAYOR');
      assert.deepEqual(recibidos[5], ['hermanos', 'inventario', 'noticias', 'mesa'], 'ADMIN');
    } finally {
      cortes.forEach((c) => c.abort());
      for (const u of usuarios) await borrarUsuarioPrueba(u.id);
    }
  });

  test('la ruta antigua de la mesa ya no existe', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const admin = await crearUsuarioPrueba(Role.ADMIN);
    try {
      const res = await llamar(Role.ADMIN, admin.id, '/api/procesion/admin/mesa/eventos');
      assert.ok(res.status === 400 || res.status === 404, `responde ${res.status}`);
      assert.doesNotMatch(res.headers.get('content-type') ?? '', /event-stream/);
    } finally {
      await borrarUsuarioPrueba(admin.id);
    }
  });
});

describe('un aviso por escritura correcta y ninguno si falla', () => {
  test('noticias: crear, editar y borrar avisan; un 404 y un 400 no', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const redes = await crearUsuarioPrueba(Role.REDES);
    let id = 0;
    try {
      let res!: Response;
      const alCrear = await avisosDurante(async () => {
        res = await llamar(Role.REDES, redes.id, '/api/news', 'POST', { titulo: `Aviso en directo ${Date.now()}`, contenido: '<p>Prueba del canal.</p>', visible: false });
      });
      assert.equal(res.status, 201, await res.clone().text());
      id = ((await res.json()) as { id: number }).id;
      assert.deepEqual(alCrear, [{ tema: 'noticias' }]);

      const alEditar = await avisosDurante(async () => { res = await llamar(Role.REDES, redes.id, `/api/news/${id}`, 'PUT', { titulo: 'Otro título' }); });
      assert.equal(res.status, 200);
      assert.deepEqual(alEditar, [{ tema: 'noticias' }]);

      assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.REDES, redes.id, `/api/news/${id}`, 'PUT', { titulo: '' }); }), []);
      assert.equal(res.status, 400);
      assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.REDES, redes.id, '/api/news/2000000000', 'DELETE'); }), []);
      assert.equal(res.status, 404);
      // Leer no avisa.
      assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.REDES, redes.id, `/api/news/admin/${id}`); }), []);

      const alBorrar = await avisosDurante(async () => { res = await llamar(Role.REDES, redes.id, `/api/news/${id}`, 'DELETE'); });
      assert.equal(res.status, 200);
      assert.deepEqual(alBorrar, [{ tema: 'noticias' }]);
      id = 0;
    } finally {
      if (id) await db.noticia.deleteMany({ where: { id } });
      await db.auditLog.deleteMany({ where: { userId: redes.id } });
      await borrarUsuarioPrueba(redes.id);
    }
  });

  test('inventario: un enser nuevo avisa, uno inválido no; el ropero también es inventario', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const albaceria = await crearUsuarioPrueba(Role.ALBACERIA);
    let id = 0;
    try {
      let res!: Response;
      const alCrear = await avisosDurante(async () => {
        res = await llamar(Role.ALBACERIA, albaceria.id, '/api/inventario/enseres', 'POST', { nombre: `Enser en directo ${Date.now()}`, cantidadBueno: 1 });
      });
      assert.equal(res.status, 201, await res.clone().text());
      id = ((await res.json()) as { id: number }).id;
      assert.deepEqual(alCrear, [{ tema: 'inventario' }]);

      assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.ALBACERIA, albaceria.id, '/api/inventario/enseres', 'POST', { nombre: '' }); }), []);
      assert.equal(res.status, 400);

      // El ropero: una prenda inválida es 400 (sin aviso) y una prenda buena avisa.
      const numero = `D${process.pid}${Date.now() % 100000}`;
      assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.ALBACERIA, albaceria.id, '/api/ropero/prendas', 'POST', { tipo: 'NO_EXISTE' }); }), []);
      assert.equal(res.status, 400);
      const alCrearPrenda = await avisosDurante(async () => { res = await llamar(Role.ALBACERIA, albaceria.id, '/api/ropero/prendas', 'POST', { tipo: 'TUNICA', numero }); });
      assert.equal(res.status, 201, await res.clone().text());
      assert.deepEqual(alCrearPrenda, [{ tema: 'inventario' }]);
      await db.prenda.deleteMany({ where: { numero } });
    } finally {
      if (id) await db.enser.deleteMany({ where: { id } });
      await db.auditLog.deleteMany({ where: { userId: albaceria.id } });
      await borrarUsuarioPrueba(albaceria.id);
    }
  });

  test('hermanos: una lista guardada avisa, una inválida no; leer tampoco', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
    try {
      let res!: Response;
      const alGuardar = await avisosDurante(async () => { res = await llamar(Role.SECRETARIA, secretaria.id, '/api/hermanos/admin/listas', 'POST', { nombre: `Lista en directo ${Date.now()}`, consulta: 'q=a' }); });
      assert.equal(res.status, 200, await res.clone().text());
      assert.deepEqual(alGuardar, [{ tema: 'hermanos' }]);
      const { id } = (await res.json()) as { id: number };

      assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.SECRETARIA, secretaria.id, '/api/hermanos/admin/listas', 'POST', { nombre: '' }); }), []);
      assert.equal(res.status, 400);
      assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.SECRETARIA, secretaria.id, '/api/hermanos/admin/listas'); }), []);
      // Sin permiso, tampoco: el 403 no es una escritura que haya salido bien.
      const redes = await crearUsuarioPrueba(Role.REDES);
      try {
        assert.deepEqual(await avisosDurante(async () => { res = await llamar(Role.REDES, redes.id, '/api/hermanos/admin/listas', 'POST', { nombre: 'x', consulta: 'y' }); }), []);
        assert.equal(res.status, 403);
      } finally {
        await borrarUsuarioPrueba(redes.id);
      }

      const alBorrar = await avisosDurante(async () => { res = await llamar(Role.SECRETARIA, secretaria.id, `/api/hermanos/admin/listas/${id}`, 'DELETE'); });
      assert.equal(res.status, 200);
      assert.deepEqual(alBorrar, [{ tema: 'hermanos' }]);
    } finally {
      await db.auditLog.deleteMany({ where: { userId: secretaria.id } });
      await borrarUsuarioPrueba(secretaria.id);
    }
  });

  test('hermanos: la previa de la importación no avisa porque no escribe nada', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
    try {
      let res!: Response;
      // Sin fichero responde 400 igualmente; lo que cuenta es que la excepción por ruta no emite aunque saliera bien.
      const vistos = await avisosDurante(async () => { res = await llamar(Role.SECRETARIA, secretaria.id, '/api/hermanos/admin/censo/importar/previa', 'POST'); });
      assert.ok(res.status >= 400);
      assert.deepEqual(vistos, []);
    } finally {
      await borrarUsuarioPrueba(secretaria.id);
    }
  });

  test('hermanos: el registro público y el alta invitada que fallan no avisan', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    let res!: Response;
    const vistos = await avisosDurante(async () => {
      res = await fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    });
    assert.ok(res.status >= 400, `responde ${res.status}`);
    assert.deepEqual(vistos, []);
  });
});

describe('las listas compartidas de la mesa', () => {
  async function montar() {
    const admin = await crearUsuarioPrueba(Role.ADMIN, {});
    const albaceria = await crearUsuarioPrueba(Role.ALBACERIA);
    const redes = await crearUsuarioPrueba(Role.REDES);
    const dueno = await crearUsuarioPrueba(Role.USER);
    const salida = await db.salida.create({ data: { slug: `lista-${process.pid}-${Date.now()}`, nombre: 'Salida de prueba de la lista', fecha: 'MANUAL', puestos: [], activa: false } });
    const hermano = await db.hermano.create({
      data: { userId: dueno.id, nombre: 'Lista', apellidos: `Prueba ${Date.now()}`, fechaNacimiento: new Date(Date.UTC(1990, 0, 1)), activo: true },
    });
    const url = '/api/procesion/admin/mesa/lista';
    const cuerpo = (zona = 'TUNICAS', hermanoId = hermano.id) => ({ salidaId: salida.id, zona, hermanoId });
    const recoger = async () => {
      await db.hermano.deleteMany({ where: { userId: dueno.id } });
      await db.salida.deleteMany({ where: { id: salida.id } });
      for (const u of [admin, albaceria, redes, dueno]) {
        await db.auditLog.deleteMany({ where: { userId: u.id } });
        await borrarUsuarioPrueba(u.id);
      }
    };
    return { admin, albaceria, redes, salida, hermano, url, cuerpo, recoger };
  }

  test('añadir dos veces no falla ni duplica; la atiende quien llama y avisa cada vez', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const m = await montar();
    try {
      let res!: Response;
      const alAnadir = await avisosDurante(async () => { res = await llamar(Role.ADMIN, m.admin.id, m.url, 'POST', m.cuerpo()); });
      assert.equal(res.status, 201, await res.clone().text());
      assert.deepEqual(alAnadir, [{ tema: 'mesa', que: 'lista', hermanoId: m.hermano.id, salidaId: m.salida.id, zona: 'TUNICAS' }]);

      res = await llamar(Role.ALBACERIA, m.albaceria.id, m.url, 'POST', m.cuerpo());
      assert.equal(res.status, 201, 'si ya estaba, no falla');
      assert.equal(await db.personaEnMesa.count({ where: { salidaId: m.salida.id } }), 1);

      const lista = await (await llamar(Role.ADMIN, m.admin.id, `${m.url}?salidaId=${m.salida.id}&zona=TUNICAS`)).json() as { personas: Record<string, unknown>[] };
      assert.equal(lista.personas.length, 1);
      const [p] = lista.personas;
      assert.deepEqual(Object.keys(p!).sort(), ['apellidos', 'atiende', 'desde', 'hermanoId', 'nombre']);
      assert.equal(p!.hermanoId, m.hermano.id);
      assert.deepEqual(p!.atiende, { id: m.albaceria.id, nombre: 'Prueba' }, 'la atiende el último que la apuntó, y solo su nombre');
      assert.ok(!JSON.stringify(lista).includes('@'), 'ningún correo en la lista');
    } finally {
      await m.recoger();
    }
  });

  test('cada zona tiene su lista; atender cambia quién la atiende; quitar la que no está no falla', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const m = await montar();
    try {
      let res!: Response;
      await llamar(Role.ADMIN, m.admin.id, m.url, 'POST', m.cuerpo('INSCRIPCION'));
      const enTunicas = await (await llamar(Role.ADMIN, m.admin.id, `${m.url}?salidaId=${m.salida.id}&zona=TUNICAS`)).json() as { personas: unknown[] };
      assert.equal(enTunicas.personas.length, 0, 'Inscripción y Túnicas no se mezclan');

      const alAtender = await avisosDurante(async () => { res = await llamar(Role.ALBACERIA, m.albaceria.id, `${m.url}/atender`, 'POST', m.cuerpo('INSCRIPCION')); });
      assert.equal(res.status, 200);
      assert.deepEqual(alAtender, [{ tema: 'mesa', que: 'lista', hermanoId: m.hermano.id, salidaId: m.salida.id, zona: 'INSCRIPCION' }]);
      assert.equal((await db.personaEnMesa.findFirstOrThrow({ where: { salidaId: m.salida.id } })).atiendeId, m.albaceria.id);

      assert.equal((await llamar(Role.ADMIN, m.admin.id, `${m.url}/atender`, 'POST', m.cuerpo('TUNICAS'))).status, 404, 'atender a quien no está en esa lista');

      const alQuitar = await avisosDurante(async () => { res = await llamar(Role.ADMIN, m.admin.id, `${m.url}/quitar`, 'POST', m.cuerpo('INSCRIPCION')); });
      assert.equal(res.status, 200);
      assert.equal(alQuitar.length, 1);
      const alQuitarOtraVez = await avisosDurante(async () => { res = await llamar(Role.ADMIN, m.admin.id, `${m.url}/quitar`, 'POST', m.cuerpo('INSCRIPCION')); });
      assert.equal(res.status, 200, 'quitar lo que no está no falla');
      assert.deepEqual(alQuitarOtraVez, [], 'y no avisa: no cambió nada');
    } finally {
      await m.recoger();
    }
  });

  test('un cargo sin mesa recibe 403; datos mal formados, 400; salida u hermano que no existen, 404', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const m = await montar();
    try {
      for (const [ruta, metodo, cuerpo] of [
        [`${m.url}?salidaId=${m.salida.id}&zona=TUNICAS`, 'GET', undefined],
        [m.url, 'POST', m.cuerpo()],
        [`${m.url}/atender`, 'POST', m.cuerpo()],
        [`${m.url}/quitar`, 'POST', m.cuerpo()],
      ] as const) {
        assert.equal((await llamar(Role.REDES, m.redes.id, ruta, metodo, cuerpo)).status, 403, `${metodo} ${ruta}`);
      }
      assert.equal(await db.personaEnMesa.count({ where: { salidaId: m.salida.id } }), 0);

      assert.equal((await llamar(Role.ADMIN, m.admin.id, m.url, 'POST', { ...m.cuerpo(), zona: 'OTRA' })).status, 400);
      assert.equal((await llamar(Role.ADMIN, m.admin.id, `${m.url}?salidaId=abc&zona=TUNICAS`)).status, 400);
      assert.equal((await llamar(Role.ADMIN, m.admin.id, m.url, 'POST', { ...m.cuerpo(), hermanoId: 2_000_000_000 })).status, 404);
      assert.equal((await llamar(Role.ADMIN, m.admin.id, m.url, 'POST', { ...m.cuerpo(), salidaId: 2_000_000_000 })).status, 404);
      assert.equal((await llamar(Role.ADMIN, m.admin.id, `${m.url}?salidaId=2000000000&zona=TUNICAS`)).status, 404);

      const sinAviso = await avisosDurante(async () => { await llamar(Role.ADMIN, m.admin.id, m.url, 'POST', { ...m.cuerpo(), hermanoId: 2_000_000_000 }); });
      assert.deepEqual(sinAviso, [], 'un fallo no avisa');
    } finally {
      await m.recoger();
    }
  });

  test('se borran en cascada con el hermano y con la salida; sin cuenta, la persona sigue', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const m = await montar();
    try {
      await llamar(Role.ALBACERIA, m.albaceria.id, m.url, 'POST', m.cuerpo('TUNICAS'));
      await db.auditLog.deleteMany({ where: { userId: m.albaceria.id } });
      await borrarUsuarioPrueba(m.albaceria.id);
      const fila = await db.personaEnMesa.findFirstOrThrow({ where: { salidaId: m.salida.id } });
      assert.equal(fila.atiendeId, null, 'SetNull al borrar la cuenta');
      const lista = await (await llamar(Role.ADMIN, m.admin.id, `${m.url}?salidaId=${m.salida.id}&zona=TUNICAS`)).json() as { personas: { atiende: unknown }[] };
      assert.equal(lista.personas[0]?.atiende, null);

      await db.hermano.delete({ where: { id: m.hermano.id } });
      assert.equal(await db.personaEnMesa.count({ where: { salidaId: m.salida.id } }), 0, 'con el hermano');

      const otro = await db.hermano.create({ data: { userId: (await db.user.findFirstOrThrow({ where: { id: m.admin.id } })).id, nombre: 'Otro', apellidos: 'Cascada', fechaNacimiento: new Date(Date.UTC(1991, 0, 1)), activo: true } });
      await db.personaEnMesa.create({ data: { salidaId: m.salida.id, zona: 'INSCRIPCION', hermanoId: otro.id } });
      await db.salida.delete({ where: { id: m.salida.id } });
      assert.equal(await db.personaEnMesa.count({ where: { hermanoId: otro.id } }), 0, 'con la salida');
      await db.hermano.delete({ where: { id: otro.id } });
    } finally {
      await m.recoger();
    }
  });
});

describe('el panel cuenta lo que la pestaña «Solicitudes»', () => {
  test('censo.solicitudesPendientes = pendientes + retenidas del listado, y sube con cada una', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
    const cuenta = await crearUsuarioPrueba(Role.USER);
    let retenidaId = 0;
    const cifras = async () => {
      const panel = await (await llamar(Role.SECRETARIA, secretaria.id, '/api/panel')).json() as { censo: { solicitudesPendientes: number; sinNumeroHermano: number } };
      const lista = await (await llamar(Role.SECRETARIA, secretaria.id, '/api/hermanos/admin/solicitudes')).json() as { meta: { total: number }; retenidas: unknown[] };
      return { panel: panel.censo.solicitudesPendientes, pestana: lista.meta.total + lista.retenidas.length, sinNumero: panel.censo.sinNumeroHermano };
    };
    try {
      const antes = await cifras();
      assert.equal(antes.panel, antes.pestana);
      assert.equal(typeof antes.sinNumero, 'number', 'sinNumeroHermano se mantiene');

      await crearMenorPendiente(cuenta.id, { nombre: 'Pendiente', fechaNacimiento: '2015-01-01' });
      const conSolicitud = await cifras();
      assert.equal(conSolicitud.panel, conSolicitud.pestana);
      assert.equal(conSolicitud.panel, antes.panel + 1, 'una solicitud más');

      retenidaId = (await db.altaRetenida.create({
        data: {
          datos: { usuario: { nombre: 'Retenida', apellidos: 'Prueba', email: `retenida-${Date.now()}@ejemplo.test`, telefono: '600000000', dni: '00000000T', password: 'x' } },
          password: 'x', choques: [],
        },
      })).id;
      const conRetenida = await cifras();
      assert.equal(conRetenida.panel, conRetenida.pestana);
      assert.equal(conRetenida.panel, conSolicitud.panel + 1, 'una retenida más');
    } finally {
      if (retenidaId) await db.altaRetenida.deleteMany({ where: { id: retenidaId } });
      await db.hermano.deleteMany({ where: { userId: cuenta.id } });
      await borrarUsuarioPrueba(cuenta.id);
      await borrarUsuarioPrueba(secretaria.id);
    }
  });
});
