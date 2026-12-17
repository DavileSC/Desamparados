// El catálogo de secciones y la regla `puede` (domain/permisos.ts), sin base de datos.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Role } from '@prisma/client';
import { SECCIONES_CMS, esSeccionCms, puede, rolDeSesion, titularesDe } from '../src/domain/permisos.js';

const CARGOS_FIJOS: string[] = Object.values(Role).filter((r) => r !== Role.USER && r !== Role.PERSONALIZADO);

test('el catálogo: 25 secciones con clave única, sin Sistema y con titulares reales', () => {
  assert.equal(SECCIONES_CMS.length, 25);
  assert.equal(new Set(SECCIONES_CMS.map((s) => s.clave)).size, SECCIONES_CMS.length);
  for (const s of SECCIONES_CMS) {
    assert.ok(s.titulares.length > 0, s.clave);
    for (const t of s.titulares) {
      assert.ok(CARGOS_FIJOS.includes(t), `${s.clave}: ${t} no es un cargo`);
      // Administración lo ve todo y no es titular de nada; el Hermano Mayor solo
      // lo es de lo que ningún otro cargo lleva.
      assert.notEqual(t, Role.ADMIN, s.clave);
      if (t === Role.HERMANO_MAYOR) assert.deepEqual(s.titulares, [Role.HERMANO_MAYOR], s.clave);
    }
    assert.ok(s.rutasWeb.length > 0, s.clave);
  }
  // Lo de Sistema no se marca: ni Accesos, Módulos, Auditoría, Abrir la web ni Ajustes del Inicio.
  for (const prohibida of ['accesos', 'modulos', 'auditoria', 'web', 'ajustes-inicio']) {
    assert.equal(esSeccionCms(prohibida), false, prohibida);
  }
});

test('los titulares de cada sección están en los roles de su entrada del menú web', () => {
  // `rolesCms.ts` es la fuente de la guarda de la web: si un titular no pasa la
  // guarda, la sección marcada dejaría ver el menú a quien la pantalla rebota.
  const fuente = readFileSync(new URL('../../desamparados-web/src/app/rolesCms.ts', import.meta.url), 'utf8');
  const roles = new Map<string, string[]>();
  for (const m of fuente.matchAll(/^\s*'?([a-z][a-z/:-]*)'?:\s*\[([^\]]*)\]/gm)) {
    roles.set(m[1], [...m[2].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]));
  }
  assert.ok(roles.size > 20, 'no se ha podido leer rolesCms.ts');
  for (const s of SECCIONES_CMS) {
    for (const ruta of s.rutasWeb) {
      const lista = roles.get(ruta);
      assert.ok(lista, `${s.clave}: la ruta web «${ruta}» no existe en rolesCms.ts`);
      assert.ok(s.titulares.some((t) => lista.includes(t)), `${s.clave}: ningún titular entra en «${ruta}»`);
    }
  }
});

test('titularesDe: los de la sección; vacío si no existe', () => {
  assert.deepEqual(titularesDe('mesa'), ['SECRETARIA', 'TESORERIA', 'ALBACERIA']);
  assert.deepEqual(titularesDe('datos'), ['HERMANO_MAYOR']);
  assert.deepEqual(titularesDe('no-existe'), []);
});

test('puede: un cargo fijo entra por su lista, las secciones no cuentan', () => {
  assert.equal(puede({ role: 'TESORERIA' }, [Role.ADMIN, Role.TESORERIA], 'tesoreria'), true);
  assert.equal(puede({ role: 'TESORERIA', secciones: ['datos'] }, [Role.ADMIN], 'datos'), false);
  assert.equal(puede('SECRETARIA', [Role.SECRETARIA], 'hermanos'), true);
  assert.equal(puede(undefined, [Role.ADMIN], 'hermanos'), false);
});

test('puede: un rol creado necesita la sección Y que un titular esté en los cargos', () => {
  const mesa = { role: 'PERSONALIZADO', secciones: ['mesa'] };
  assert.equal(puede(mesa, [Role.ADMIN, Role.TESORERIA, Role.SECRETARIA, Role.ALBACERIA], 'mesa'), true);
  assert.equal(puede(mesa, [Role.ADMIN, Role.TESORERIA], 'mesa'), true, 'Tesorería es titular de la mesa');
  // Lo que es solo de Administración o del Hermano Mayor sigue siéndolo.
  assert.equal(puede(mesa, [Role.ADMIN], 'mesa'), false);
  assert.equal(puede(mesa, [Role.ADMIN, Role.HERMANO_MAYOR], 'mesa'), false);
  // Sin la sección, aunque el titular esté en la lista.
  assert.equal(puede({ role: 'PERSONALIZADO', secciones: ['hermanos'] }, [Role.SECRETARIA], 'mesa'), false);
});

test('puede: con varias secciones basta una, cada una con sus titulares', () => {
  const tes = { role: 'PERSONALIZADO', secciones: ['tesoreria'] };
  assert.equal(puede(tes, [Role.ADMIN, Role.TESORERIA], ['mesa', 'tesoreria']), true);
  assert.equal(puede(tes, [Role.ADMIN, Role.SECRETARIA], ['mesa', 'tesoreria']), false, 'Secretaría no es titular de Tesorería');
});

test('puede: claves desconocidas, sin secciones o un PERSONALIZADO suelto no dan nada', () => {
  assert.equal(puede({ role: 'PERSONALIZADO', secciones: ['retirada'] }, [Role.SECRETARIA], 'retirada'), false);
  assert.equal(puede({ role: 'PERSONALIZADO' }, [Role.SECRETARIA], 'hermanos'), false);
  assert.equal(puede({ role: 'PERSONALIZADO', secciones: null }, [Role.SECRETARIA], 'hermanos'), false);
  assert.equal(puede('PERSONALIZADO', [Role.PERSONALIZADO], 'hermanos'), false);
  assert.equal(puede({ role: 'PERSONALIZADO', secciones: ['hermanos'] }, [Role.SECRETARIA], []), false);
});

test('rolDeSesion: filtra lo que el catálogo no conoce y tolera un JSON raro', () => {
  assert.deepEqual(rolDeSesion({ id: 3, nombre: 'Mesa', secciones: ['mesa', 'accesos', 7] }), { id: 3, nombre: 'Mesa', secciones: ['mesa'] });
  assert.deepEqual(rolDeSesion({ id: 3, nombre: 'Mesa', secciones: 'mesa' }), { id: 3, nombre: 'Mesa', secciones: [] });
  assert.equal(rolDeSesion(null), null);
});
