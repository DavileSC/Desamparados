import catalogo from '../../../shared/secciones-del-cms.json'
import { rolesPorRutaCms } from './rolesCms'

/**
 * Qué puede hacer cada persona del equipo, igual que `domain/permisos.ts` del
 * servidor. Sin iconos ni componentes: `routes/index.tsx` lo carga en el trozo
 * de entrada (ver el comentario de `rolesCms.ts`).
 *
 * Un cargo fijo entra por su lista. Un rol creado desde Accesos tiene
 * secciones y, dentro de cada una, hace lo que haría su cargo titular. Esto es
 * solo lo que se pinta: el servidor vuelve a decidir en cada petición.
 */

/** La sesión del CMS tal como la necesitan las comprobaciones. */
export type SujetoCms = {
  role: string
  rolPersonalizado?: { id: number; nombre: string; secciones: readonly string[] } | null
}

const PERSONALIZADO = 'PERSONALIZADO'

interface EntradaCatalogo {
  clave: string
  rutasWeb: string[]
  titulares: string[]
}

const SECCIONES: readonly EntradaCatalogo[] = catalogo.secciones
const porClave = new Map(SECCIONES.map((s) => [s.clave, s]))

/** Nombre del cargo tal y como se enseña. Sin PERSONALIZADO: los avisos recorren estas claves para elegir destinatario. */
export const NOMBRE_CARGO: Record<string, string> = {
  ADMIN: 'Administración',
  HERMANO_MAYOR: 'Hermano Mayor',
  SECRETARIA: 'Secretaría',
  TESORERIA: 'Tesorería',
  REDES: 'Redes',
  ALBACERIA: 'Albacería',
}

/**
 * ¿Puede hacer lo que hacen estos `cargos`, en esta o estas secciones? La
 * misma regla que el servidor: cargo fijo, por estar en la lista; rol creado,
 * con alguna de las secciones y uno de sus titulares en la lista. Una clave
 * que el catálogo no conoce no da nada.
 */
export function puede(
  sujeto: SujetoCms | null | undefined,
  cargos: readonly string[],
  seccion: string | readonly string[],
): boolean {
  if (!sujeto) return false
  if (sujeto.role !== PERSONALIZADO) return cargos.includes(sujeto.role)
  const tiene = sujeto.rolPersonalizado?.secciones ?? []
  const pedidas = typeof seccion === 'string' ? [seccion] : seccion
  return pedidas.some((s) => tiene.includes(s) && (porClave.get(s)?.titulares ?? []).some((t) => cargos.includes(t)))
}

/** Rutas de todo el equipo: un rol creado entra sin llevar sección. */
const RUTAS_DEL_EQUIPO: readonly string[] = ['panel', 'marco', 'mi-seguridad']

/**
 * ¿Pasa la guarda de esta ruta del CMS? Un cargo fijo, por `rolesPorRutaCms`;
 * un rol creado, por las rutas que abren sus secciones. PERSONALIZADO no está
 * en ninguna lista de `rolesCms.ts` a propósito: por ahí nunca entra.
 */
export function puedeEntrar(sujeto: SujetoCms | null | undefined, ruta: keyof typeof rolesPorRutaCms): boolean {
  if (!sujeto) return false
  if (sujeto.role !== PERSONALIZADO) return (rolesPorRutaCms[ruta] as readonly string[]).includes(sujeto.role)
  if (RUTAS_DEL_EQUIPO.includes(ruta)) return true
  return (sujeto.rolPersonalizado?.secciones ?? []).some((s) => porClave.get(s)?.rutasWeb.includes(ruta))
}

/** El cargo que se enseña: el nombre del rol creado si lo hay. */
export function nombreDelCargo(role: string | undefined | null, rolPersonalizado?: { nombre: string } | null): string {
  if (rolPersonalizado?.nombre) return rolPersonalizado.nombre
  if (!role) return ''
  if (role === PERSONALIZADO) return 'Rol propio'
  return NOMBRE_CARGO[role] ?? role
}
