// Roles creados desde Accesos (docs/roles-personalizados.md): la API de roles,
// asignarlos, y que cada sección abra sus rutas y ninguna otra. Cada prueba
// siembra lo suyo y lo recoge al terminar.

import './fixtures/almacen-temporal.js';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken, verifyToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { FALTA_DOBLE_FACTOR } from '../src/middleware/checkRole.js';
import { validateSessionAgainstDb } from '../src/middleware/session.js';
import { SECCIONES_CMS } from '../src/domain/permisos.js';
import { puedeVerElTema } from '../src/services/avisos-cms.js';
import { canalSigueValiendo } from '../src/controllers/cms-eventos.controller.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba, crearUsuarioConRol, borrarUsuarioConRol } from './fixtures/usuarios.js';
import { ModulosService } from '../src/services/modulos.service.js';
import { SIN_DB } from './fixtures/sin-db.js';

let dbDisponible = false;
let server: Server;
let baseUrl: string;
let foto: { clave: string; activo: boolean }[] = [];

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (dbDisponible) {
    // Con un módulo apagado la ruta responde 404 antes de llegar a `checkRole`
    // y no probaría nada: se enciende todo y se deja como estaba al terminar.
    foto = await db.modulo.findMany({ select: { clave: true, activo: true } });
    await db.modulo.updateMany({ data: { activo: true } });
    await ModulosService.cargar();
  }
});

after(async () => {
  if (dbDisponible) {
    for (const fila of foto) await db.modulo.update({ where: { clave: fila.clave }, data: { activo: fila.activo } });
    await ModulosService.cargar();
  }
  await new Promise<void>((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
  await db.$disconnect();
});

const cookie = (id: number, rol: Role) => `${COOKIE_CMS}=${generateToken(id, rol)}`;

async function llamar(c: string, ruta: string, metodo = 'GET', cuerpo?: unknown) {
  return fetch(`${baseUrl}/api${ruta}`, {
    method: metodo,
    headers: { Cookie: c, ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
}

/** Los nombres de los roles de estas pruebas: los que quedaran de una ejecución cortada se barren al empezar. */
const NOMBRE = 'Prueba roles ';
const limpiarRoles = () => db.rolPersonalizado.deleteMany({ where: { nombre: { startsWith: NOMBRE }, personas: { none: {} } } });

describe('la API de roles (solo Administración)', () => {
  test('crear, repetir, validar, editar y borrar', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    await limpiarRoles();
    const admin = await crearUsuarioPrueba(Role.ADMIN);
    const c = cookie(admin.id, Role.ADMIN);
    let id: number | undefined;
    try {
      const creado = await llamar(c, '/admin/roles', 'POST', { nombre: `${NOMBRE}Mesa`, secciones: ['mesa'] });
      assert.equal(creado.status, 201);
      const rol = await creado.json() as { id: number; nombre: string; secciones: string[]; personas: number };
      id = rol.id;
      assert.deepEqual({ nombre: rol.nombre, secciones: rol.secciones, personas: rol.personas }, { nombre: `${NOMBRE}Mesa`, secciones: ['mesa'], personas: 0 });

      assert.equal((await llamar(c, '/admin/roles', 'POST', { nombre: `${NOMBRE}Mesa`, secciones: ['agenda'] })).status, 409, 'nombre repetido');
      // Sistema no se marca; una clave inventada, una lista vacía o con repetidas tampoco.
      for (const secciones of [['accesos'], ['mesa', 'modulos'], ['no-existe'], [], ['mesa', 'mesa']]) {
        assert.equal((await llamar(c, '/admin/roles', 'POST', { nombre: `${NOMBRE}Otro`, secciones })).status, 400, JSON.stringify(secciones));
      }
      assert.equal((await llamar(c, '/admin/roles', 'POST', { nombre: 'a', secciones: ['mesa'] })).status, 400, 'nombre demasiado corto');
      assert.equal((await llamar(c, '/admin/roles', 'POST', { nombre: 'x'.repeat(41), secciones: ['mesa'] })).status, 400, 'nombre demasiado largo');

      const editado = await llamar(c, `/admin/roles/${id}`, 'PUT', { nombre: `${NOMBRE}Mesa y puerta`, secciones: ['mesa', 'puerta'] });
      assert.equal(editado.status, 200);
      assert.deepEqual((await editado.json() as { secciones: string[] }).secciones, ['mesa', 'puerta']);
      assert.equal((await llamar(c, '/admin/roles/999999999', 'PUT', { nombre: `${NOMBRE}Nada`, secciones: ['mesa'] })).status, 404);

      const lista = await (await llamar(c, '/admin/roles')).json() as { id: number; personas: number }[];
      assert.equal(lista.find((r) => r.id === id)?.personas, 0);

      const acciones = await db.auditLog.findMany({ where: { entityId: String(id), action: { in: ['ROL_CREAR', 'ROL_CAMBIAR'] } }, select: { action: true } });
      assert.deepEqual(acciones.map((a) => a.action).sort(), ['ROL_CAMBIAR', 'ROL_CREAR']);

      assert.equal((await llamar(c, `/admin/roles/${id}`, 'DELETE')).status, 204);
      id = undefined;
      assert.equal((await db.auditLog.count({ where: { action: 'ROL_BORRAR' } })) > 0, true);
    } finally {
      if (id) await db.rolPersonalizado.deleteMany({ where: { id } });
      await borrarUsuarioPrueba(admin.id);
    }
  });

  test('un rol con personas no se borra (409); sin ellas, sí', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const admin = await crearUsuarioPrueba(Role.ADMIN);
    const { usuario, rol } = await crearUsuarioConRol(['agenda']);
    try {
      const c = cookie(admin.id, Role.ADMIN);
      const lista = await (await llamar(c, '/admin/roles')).json() as { id: number; personas: number }[];
      assert.equal(lista.find((r) => r.id === rol.id)?.personas, 1);
      assert.equal((await llamar(c, `/admin/roles/${rol.id}`, 'DELETE')).status, 409);
      assert.ok(await db.rolPersonalizado.findUnique({ where: { id: rol.id } }));
      await db.user.update({ where: { id: usuario.id }, data: { role: Role.USER, rolPersonalizadoId: null } });
      assert.equal((await llamar(c, `/admin/roles/${rol.id}`, 'DELETE')).status, 204);
    } finally {
      await borrarUsuarioConRol(usuario.id, rol.id);
      await borrarUsuarioPrueba(admin.id);
    }
  });

  test('solo Administración: ni el Hermano Mayor, ni Secretaría, ni un rol creado', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const hm = await crearUsuarioPrueba(Role.HERMANO_MAYOR);
    const sec = await crearUsuarioPrueba(Role.SECRETARIA);
    const { usuario, rol } = await crearUsuarioConRol(SECCIONES_CMS.map((s) => s.clave));
    try {
      for (const c of [cookie(hm.id, Role.HERMANO_MAYOR), cookie(sec.id, Role.SECRETARIA), cookie(usuario.id, Role.PERSONALIZADO)]) {
        assert.equal((await llamar(c, '/admin/roles')).status, 403);
        assert.equal((await llamar(c, '/admin/roles', 'POST', { nombre: `${NOMBRE}X`, secciones: ['mesa'] })).status, 403);
        assert.equal((await llamar(c, '/admin/roles/1', 'DELETE')).status, 403);
      }
      assert.equal((await llamar('', '/admin/roles')).status, 401);
    } finally {
      await borrarUsuarioConRol(usuario.id, rol.id);
      await borrarUsuarioPrueba(hm.id);
      await borrarUsuarioPrueba(sec.id);
    }
  });
});

describe('asignar y quitar el rol a una persona', () => {
  test('promote con rol creado, con cargo fijo, y demote', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const admin = await crearUsuarioPrueba(Role.ADMIN);
    const persona = await crearUsuarioPrueba(Role.USER);
    const rol = await db.rolPersonalizado.create({ data: { nombre: `${NOMBRE}Asignable ${Date.now()}`, secciones: ['agenda'] } });
    const c = cookie(admin.id, Role.ADMIN);
    const leer = () => db.user.findUniqueOrThrow({ where: { id: persona.id }, select: { role: true, rolPersonalizadoId: true, tokenValidAfter: true } });
    try {
      const antes = await leer();
      // O un cargo, o un rol creado: ni los dos ni ninguno.
      assert.equal((await llamar(c, '/admin/staff/promote', 'POST', { userId: persona.id, role: 'REDES', rolPersonalizadoId: rol.id })).status, 400);
      assert.equal((await llamar(c, '/admin/staff/promote', 'POST', { userId: persona.id })).status, 400);
      assert.equal((await llamar(c, '/admin/staff/promote', 'POST', { userId: persona.id, role: 'PERSONALIZADO' })).status, 400);
      assert.equal((await llamar(c, '/admin/staff/promote', 'POST', { userId: persona.id, rolPersonalizadoId: 999999999 })).status, 404);

      assert.equal((await llamar(c, '/admin/staff/promote', 'POST', { userId: persona.id, rolPersonalizadoId: rol.id })).status, 200);
      const conRol = await leer();
      assert.equal(conRol.role, Role.PERSONALIZADO);
      assert.equal(conRol.rolPersonalizadoId, rol.id);
      assert.ok(conRol.tokenValidAfter > antes.tokenValidAfter, 'cambiar de cargo cierra sus sesiones, como hoy');

      const staff = await (await llamar(c, '/admin/staff')).json() as { id: number; rolPersonalizado: { id: number; nombre: string } | null }[];
      assert.equal(staff.find((u) => u.id === persona.id)?.rolPersonalizado?.id, rol.id);

      assert.equal((await llamar(c, '/admin/staff/promote', 'POST', { userId: persona.id, role: 'REDES' })).status, 200);
      const fijo = await leer();
      assert.equal(fijo.role, Role.REDES);
      assert.equal(fijo.rolPersonalizadoId, null, 'un cargo fijo suelta el rol creado');

      await llamar(c, '/admin/staff/promote', 'POST', { userId: persona.id, rolPersonalizadoId: rol.id });
      assert.equal((await llamar(c, '/admin/staff/demote', 'POST', { userId: persona.id })).status, 200);
      const base = await leer();
      assert.equal(base.role, Role.USER);
      assert.equal(base.rolPersonalizadoId, null);
    } finally {
      await borrarUsuarioPrueba(persona.id);
      await db.rolPersonalizado.deleteMany({ where: { id: rol.id } });
      await borrarUsuarioPrueba(admin.id);
    }
  });

  test('cambiar las secciones de un rol vale en la siguiente petición, sin cerrar la sesión', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { usuario, rol } = await crearUsuarioConRol(['hermanos', 'agenda']);
    try {
      const c = cookie(usuario.id, Role.PERSONALIZADO);
      assert.notEqual((await llamar(c, '/hermanos/admin/all')).status, 403);
      assert.notEqual((await llamar(c, '/events/admin')).status, 403);
      await db.rolPersonalizado.update({ where: { id: rol.id }, data: { secciones: ['agenda'] } });
      assert.equal((await llamar(c, '/hermanos/admin/all')).status, 403, 'la sección quitada ya no abre');
      assert.notEqual((await llamar(c, '/events/admin')).status, 403, 'la otra sigue');
      assert.notEqual((await llamar(c, '/panel')).status, 401, 'la sesión sigue viva');
    } finally {
      await borrarUsuarioConRol(usuario.id, rol.id);
    }
  });
});

/**
 * Una ruta representativa por sección (más las compartidas) y qué secciones la
 * abren. Siempre detrás del checkRole de su router: pasar es «no 401 ni 403»
 * (la ruta puede contestar 400 o 404 por lo que se le manda: no importa).
 */
const RUTAS: { metodo?: string; ruta: string; cuerpo?: unknown; abren: string[] }[] = [
  { ruta: '/contenido/x/versiones', abren: ['paginas'] },
  { metodo: 'PUT', ruta: '/portada/imagenes', cuerpo: {}, abren: ['portada'] },
  { ruta: '/news/admin/archive', abren: ['noticias'] },
  { ruta: '/plantillas-noticia', abren: ['noticias'] },
  { ruta: '/publications/admin', abren: ['publicaciones'] },
  { ruta: '/comunicados', abren: ['comunicados'] },
  { ruta: '/plantillas-correo', abren: ['emails'] },
  { ruta: '/plantillas-correo/libres', abren: ['emails', 'comunicados'] },
  { ruta: '/estadisticas-de-visitas', abren: ['estadisticas'] },
  { ruta: '/events/admin', abren: ['agenda'] },
  { ruta: '/hermanos/admin/all', abren: ['hermanos'] },
  { ruta: '/cartas', abren: ['cartas'] },
  { ruta: '/procesion/admin/cuadrante', abren: ['procesion', 'mesa'] },
  { ruta: '/cms/salidas', abren: ['salidas'] },
  { ruta: '/procesion/admin/mesa/colas', abren: ['mesa'] },
  { ruta: '/procesion/admin/puerta', abren: ['puerta'] },
  { ruta: '/cortejo-directo/admin', abren: ['directo'] },
  { ruta: '/inventario/dashboard', abren: ['inventario'] },
  { ruta: '/ropero/recuento', abren: ['inventario'] },
  { ruta: '/apadrinamientos/admin/campanas', abren: ['apadrinamientos'] },
  { ruta: '/recibos/admin/panel', abren: ['tesoreria'] },
  { ruta: '/recibos/admin/impagos', abren: ['tesoreria', 'hermanos'] },
  { ruta: '/cms/cuotas-de-hermano', abren: ['tesoreria', 'mesa'] },
  { ruta: '/tienda/admin/productos', abren: ['tienda'] },
  { ruta: '/loteria', abren: ['loteria'] },
  { ruta: '/transacciones/categorias', abren: ['contabilidad'] },
  { ruta: '/datos', abren: ['datos'] },
  { ruta: '/datos/informe-anual/2026', abren: ['informe-anual'] },
  { ruta: '/cabildos', abren: ['cabildos'] },
  { ruta: '/cms/corporacion', abren: ['corporacion'] },
  { ruta: '/cms/menu', metodo: 'PUT', cuerpo: {}, abren: ['paginas'] },
  { ruta: '/secciones', abren: ['paginas', 'noticias', 'publicaciones', 'portada'] },
  { metodo: 'POST', ruta: '/upload/private', abren: ['hermanos'] },
  // Activar o aprobar en la mesa es del censo (Hermanos), no de quien solo atiende la mesa.
  { metodo: 'POST', ruta: '/procesion/admin/mesa/personas/999999999/activar', abren: ['hermanos'] },
];

/** Lo de Sistema y lo que solo es de Administración o del Hermano Mayor: ningún rol creado entra. */
const SOLO_DEL_EQUIPO_FIJO: { metodo?: string; ruta: string; cuerpo?: unknown }[] = [
  { ruta: '/admin/staff' },
  { ruta: '/admin/roles' },
  { ruta: '/admin/audit-logs' },
  { ruta: '/admin/config' },
  { ruta: '/cms/modulos' },
  { metodo: 'PUT', ruta: '/cms/web', cuerpo: {} },
  { ruta: '/panel/retablo' },
  { metodo: 'POST', ruta: '/auth/admin/reset-2fa/1' },
  { ruta: '/cms/corporacion/marca' },
  // Dentro de una sección marcada, lo que es solo del Hermano Mayor o de Administración sigue siéndolo.
  { metodo: 'POST', ruta: '/recibos/admin/1/perdida', cuerpo: {} },
];

describe('cada sección abre sus rutas y ninguna otra', () => {
  test('un rol con solo una sección: entra en las suyas y recibe 403 en el resto', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const fallos: string[] = [];
    for (const { clave } of SECCIONES_CMS) {
      const { usuario, rol } = await crearUsuarioConRol([clave]);
      try {
        const c = cookie(usuario.id, Role.PERSONALIZADO);
        let entrada = 0;
        for (const r of RUTAS) {
          const res = await llamar(c, r.ruta, r.metodo, r.cuerpo);
          const entra = res.status !== 403 && res.status !== 401;
          const debe = r.abren.includes(clave);
          if (debe) entrada += 1;
          if (entra !== debe) fallos.push(`${clave} → ${r.metodo ?? 'GET'} ${r.ruta}: ${res.status} (debía ${debe ? 'entrar' : '403'})`);
        }
        assert.ok(entrada > 0, `la sección ${clave} no tiene ninguna ruta de prueba`);
      } finally {
        await borrarUsuarioConRol(usuario.id, rol.id);
      }
    }
    assert.deepEqual(fallos, []);
  });

  test('con todas las secciones marcadas, Sistema y lo reservado siguen cerrados', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { usuario, rol } = await crearUsuarioConRol(SECCIONES_CMS.map((s) => s.clave));
    try {
      const c = cookie(usuario.id, Role.PERSONALIZADO);
      const abiertas: string[] = [];
      for (const r of SOLO_DEL_EQUIPO_FIJO) {
        const res = await llamar(c, r.ruta, r.metodo, r.cuerpo);
        if (res.status !== 403) abiertas.push(`${r.metodo ?? 'GET'} ${r.ruta}: ${res.status}`);
      }
      assert.deepEqual(abiertas, []);
    } finally {
      await borrarUsuarioConRol(usuario.id, rol.id);
    }
  });

  test('un rol sin secciones solo pasa por las rutas de todo el equipo', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { usuario, rol } = await crearUsuarioConRol([]);
    try {
      const c = cookie(usuario.id, Role.PERSONALIZADO);
      assert.equal((await llamar(c, '/hermanos/admin/all')).status, 403);
      assert.equal((await llamar(c, '/datos')).status, 403);
      assert.equal((await llamar(c, '/panel')).status, 200, 'el Inicio es de todo el equipo');
      assert.equal((await llamar(c, '/auth/2fa/disable', 'POST', {})).status !== 403, true, 'su 2FA es suyo');
      const me = await (await llamar(c, '/auth/me')).json() as { cms: { role: string; rolPersonalizado: { id: number; nombre: string; secciones: string[] } | null } };
      assert.equal(me.cms.role, 'PERSONALIZADO');
      assert.deepEqual(me.cms.rolPersonalizado, { id: rol.id, nombre: rol.nombre, secciones: [] });
    } finally {
      await borrarUsuarioConRol(usuario.id, rol.id);
    }
  });

  test('sin doble factor, 403 FALTA_DOBLE_FACTOR como a los cargos', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { usuario, rol } = await crearUsuarioConRol(['hermanos'], { dobleFactor: false });
    try {
      const c = cookie(usuario.id, Role.PERSONALIZADO);
      const res = await llamar(c, '/hermanos/admin/all');
      assert.equal(res.status, 403);
      assert.equal((await res.json() as { error?: string }).error, FALTA_DOBLE_FACTOR);
      assert.equal((await llamar(c, '/auth/2fa/generate', 'POST')).status, 200, 'y sí puede activarlo');
    } finally {
      await borrarUsuarioConRol(usuario.id, rol.id);
    }
  });

  test('un aviso de la junta no se puede dirigir a un rol creado', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const sec = await crearUsuarioPrueba(Role.SECRETARIA);
    try {
      const res = await llamar(cookie(sec.id, Role.SECRETARIA), '/panel/avisos', 'POST', { texto: 'Prueba', para: 'PERSONALIZADO' });
      assert.equal(res.status, 400);
    } finally {
      await borrarUsuarioPrueba(sec.id);
    }
  });
});

describe('el canal en directo', () => {
  test('filtra los temas por las secciones del rol y se cierra si cambian', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { usuario, rol } = await crearUsuarioConRol(['mesa', 'noticias']);
    try {
      const token = generateToken(usuario.id, Role.PERSONALIZADO);
      const sesion = await validateSessionAgainstDb(verifyToken(token, 'session')!, 'cms');
      assert.ok(sesion);
      assert.equal(puedeVerElTema(sesion, 'mesa'), true);
      assert.equal(puedeVerElTema(sesion, 'noticias'), true);
      assert.equal(puedeVerElTema(sesion, 'hermanos'), false);
      assert.equal(puedeVerElTema(sesion, 'inventario'), false);
      assert.equal(await canalSigueValiendo(sesion), true);

      await db.rolPersonalizado.update({ where: { id: rol.id }, data: { secciones: ['mesa', 'noticias', 'inventario'] } });
      assert.equal(await canalSigueValiendo(sesion), false, 'otras secciones: que el canal vuelva a abrirse');
      const nueva = await validateSessionAgainstDb(verifyToken(token, 'session')!, 'cms');
      assert.equal(puedeVerElTema(nueva, 'inventario'), true);
    } finally {
      await borrarUsuarioConRol(usuario.id, rol.id);
    }
  });
});
