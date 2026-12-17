import { describe, expect, it } from 'vitest'
import catalogo from '../../../../shared/secciones-del-cms.json'
import { itemsMenu, menuCmsVisible } from '../cmsNavegacion'
import { nombreDelCargo, puede, puedeEntrar, type SujetoCms } from '../permisos'
import { rolesPorRutaCms } from '../rolesCms'
import { CLAVES_MODULO } from '../../domain/modulos'

const rol = (...secciones: string[]): SujetoCms => ({ role: 'PERSONALIZADO', rolPersonalizado: { id: 1, nombre: 'Mesa', secciones } })
const RUTAS = Object.keys(rolesPorRutaCms) as (keyof typeof rolesPorRutaCms)[]
const TODOS = new Set<string>(CLAVES_MODULO)

describe('puede', () => {
  it('un cargo fijo pasa por estar en la lista, sin mirar secciones', () => {
    expect(puede({ role: 'SECRETARIA' }, ['ADMIN', 'SECRETARIA'], 'hermanos')).toBe(true)
    expect(puede({ role: 'TESORERIA' }, ['ADMIN', 'SECRETARIA'], 'hermanos')).toBe(false)
  })

  it('sin sesión no pasa nadie', () => {
    expect(puede(null, ['ADMIN'], 'mesa')).toBe(false)
    expect(puede(undefined, ['ADMIN'], 'mesa')).toBe(false)
  })

  it('un rol creado necesita la sección y que uno de sus titulares esté en la lista', () => {
    const conMesa = rol('mesa')
    expect(puede(conMesa, ['ADMIN', 'SECRETARIA', 'TESORERIA', 'ALBACERIA'], 'mesa')).toBe(true)
    // Perdonar es de Tesorería (titular de la mesa) con ADMIN y el Hermano Mayor.
    expect(puede(conMesa, ['ADMIN', 'TESORERIA', 'HERMANO_MAYOR'], 'mesa')).toBe(true)
    expect(puede(conMesa, ['ADMIN', 'SECRETARIA'], 'hermanos')).toBe(false)
  })

  it('lo que solo es de Administración o del Hermano Mayor sigue siéndolo', () => {
    expect(puede(rol('datos'), ['ADMIN', 'HERMANO_MAYOR'], 'datos')).toBe(true)
    expect(puede(rol('tesoreria'), ['ADMIN', 'HERMANO_MAYOR'], 'tesoreria')).toBe(false)
  })

  it('con varias secciones basta una', () => {
    expect(puede(rol('mesa'), ['ADMIN', 'SECRETARIA'], ['procesion', 'mesa'])).toBe(true)
    expect(puede(rol('inventario'), ['ADMIN', 'SECRETARIA'], ['procesion', 'mesa'])).toBe(false)
  })

  it('una clave que el catálogo no conoce no da nada', () => {
    expect(puede(rol('inventada'), ['ADMIN', 'SECRETARIA', 'REDES'], 'inventada')).toBe(false)
    expect(puede(rol('accesos'), ['ADMIN'], 'accesos')).toBe(false)
  })
})

describe('puedeEntrar', () => {
  it('un cargo fijo entra por la lista de rolesPorRutaCms, como siempre', () => {
    for (const ruta of RUTAS) {
      for (const role of ['ADMIN', 'HERMANO_MAYOR', 'SECRETARIA', 'TESORERIA', 'REDES', 'ALBACERIA']) {
        expect(puedeEntrar({ role }, ruta)).toBe((rolesPorRutaCms[ruta] as readonly string[]).includes(role))
      }
    }
  })

  it('PERSONALIZADO no está en ninguna lista de cargos', () => {
    for (const ruta of RUTAS) expect(rolesPorRutaCms[ruta]).not.toContain('PERSONALIZADO')
  })

  it('un rol con solo la mesa entra en la mesa y en lo de todo el equipo, y en nada más', () => {
    const entra = RUTAS.filter((r) => puedeEntrar(rol('mesa'), r))
    expect(entra.sort()).toEqual(['mi-seguridad', 'marco', 'panel', 'procesion/mesa'].sort())
  })

  it('un rol sin secciones solo entra en lo de todo el equipo', () => {
    expect(RUTAS.filter((r) => puedeEntrar(rol(), r)).sort()).toEqual(['marco', 'mi-seguridad', 'panel'])
  })

  it('Sistema no se abre con ninguna sección, ni con claves inventadas', () => {
    const todas = [...catalogo.secciones.map((s) => s.clave), 'accesos', 'modulos', 'auditoria', 'web', 'ajustes-inicio', 'bienvenida']
    for (const ruta of ['accesos', 'modulos', 'auditoria', 'web', 'ajustes-inicio', 'bienvenida'] as const) {
      expect(puedeEntrar(rol(...todas), ruta)).toBe(false)
    }
  })

  it('sin sesión no entra nadie', () => {
    expect(puedeEntrar(null, 'panel')).toBe(false)
  })
})

describe('el catálogo y las guardas no divergen', () => {
  it('cada ruta web del catálogo existe en rolesPorRutaCms', () => {
    for (const s of catalogo.secciones) for (const r of s.rutasWeb) expect(rolesPorRutaCms, `${s.clave}: ${r}`).toHaveProperty(r)
  })

  it('cada titular está en la lista de cada una de las rutas de su sección', () => {
    for (const s of catalogo.secciones) {
      for (const r of s.rutasWeb) {
        for (const t of s.titulares) {
          expect(rolesPorRutaCms[r as keyof typeof rolesPorRutaCms] as readonly string[], `${s.clave} → ${r}`).toContain(t)
        }
      }
    }
  })

  it('cada ruta del catálogo tiene su entrada de menú, salvo las internas', () => {
    const internas = ['paginas/:slug', 'emails/:id', 'informe-anual/:anio', 'plantillas-noticia']
    const delMenu = new Set(itemsMenu.map((i) => i.ruta))
    for (const s of catalogo.secciones) {
      for (const r of s.rutasWeb) {
        expect(internas.includes(r) || delMenu.has(r as keyof typeof rolesPorRutaCms), `${s.clave}: ${r} sin entrada`).toBe(true)
      }
    }
  })

  it('ninguna sección del catálogo es de Sistema', () => {
    const claves = catalogo.secciones.map((s) => s.clave)
    for (const sistema of ['accesos', 'modulos', 'auditoria', 'web', 'ajustes-inicio', 'bienvenida']) expect(claves).not.toContain(sistema)
  })
})

describe('menuCmsVisible con un rol creado', () => {
  it('ve Inicio, Mi seguridad y las entradas de sus secciones, y nada más', () => {
    const etiquetas = menuCmsVisible(itemsMenu, rol('mesa', 'noticias'), TODOS).map((i) => i.label)
    expect(etiquetas.sort()).toEqual(['Inicio', 'Mesa de reparto', 'Mi seguridad', 'Noticias', 'Plantillas de noticias'].sort())
  })

  it('un cargo fijo ve lo mismo que antes y sin sesión no se ve nada', () => {
    const tesorero = menuCmsVisible(itemsMenu, { role: 'TESORERIA' }, TODOS).map((i) => i.label)
    expect(tesorero).toContain('Tesorería')
    expect(tesorero).not.toContain('Hermanos')
    expect(menuCmsVisible(itemsMenu, undefined, TODOS)).toEqual([])
  })
})

describe('nombreDelCargo', () => {
  it('enseña el nombre del rol creado, el del cargo fijo o «Rol propio»', () => {
    expect(nombreDelCargo('PERSONALIZADO', { nombre: 'Mesa' })).toBe('Mesa')
    expect(nombreDelCargo('TESORERIA')).toBe('Tesorería')
    expect(nombreDelCargo('PERSONALIZADO')).toBe('Rol propio')
    expect(nombreDelCargo(undefined)).toBe('')
  })
})
