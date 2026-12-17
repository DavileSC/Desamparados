import { llamarApi } from './cliente'

/**
 * Quién tiene acceso al CMS y con qué cargo.
 *
 * Todas estas rutas son solo de ADMIN (`adminRoutes` las estrecha con
 * `checkRole(SOLO_ADMIN)`): dar y quitar acceso es repartir privilegios, y no
 * le toca ni al Hermano Mayor.
 */

/** Los cargos que dan acceso al CMS. `USER` es el hermano raso: no entra. */
export const CARGOS_CMS = ['ADMIN', 'HERMANO_MAYOR', 'SECRETARIA', 'TESORERIA', 'ALBACERIA', 'REDES'] as const
export type CargoCms = (typeof CARGOS_CMS)[number]

export interface MiembroDelStaff {
  id: number
  email: string
  /** `PERSONALIZADO` cuando lleva un rol creado: el detalle va en `rolPersonalizado`. */
  role: CargoCms | 'PERSONALIZADO'
  rolPersonalizado: { id: number; nombre: string } | null
  nombre: string
  apellidos: string
  dni: string | null
  telefono: string
}

/** Un hermano raso, candidato a recibir un cargo. */
export interface CandidatoACargo {
  id: number
  nombre: string
  apellidos: string
  dni: string | null
  email: string
}

export const cuentasDeStaff = () => llamarApi<MiembroDelStaff[]>('/admin/staff')

export const buscarCandidatos = (q: string) =>
  llamarApi<CandidatoACargo[]>(`/admin/users/search${q ? `?q=${encodeURIComponent(q)}` : ''}`)

/** Un cargo fijo o un rol creado: nunca los dos. */
export type CargoAAsignar = { role: CargoCms } | { rolPersonalizadoId: number }

/**
 * Da acceso, o cambia el cargo de quien ya lo tiene. Es la misma ruta: el
 * backend no distingue entre ascender a un hermano raso y mover a un cargo de
 * un puesto a otro, ni entre un cargo fijo y un rol creado.
 *
 * Corta las sesiones abiertas de esa persona, así que el cambio es inmediato.
 */
export const darAcceso = (userId: number, cargo: CargoAAsignar) =>
  llamarApi<{ message: string }>('/admin/staff/promote', { method: 'POST', json: { userId, ...cargo } })

/** Quita el cargo: vuelve a ser hermano raso y sale del CMS al momento. */
export const quitarAcceso = (userId: number) =>
  llamarApi<{ message: string }>('/admin/staff/demote', { method: 'POST', json: { userId } })

/** Un rol creado desde Accesos: nombre y las claves de `shared/secciones-del-cms.json` que marca. */
export interface RolCreado {
  id: number
  nombre: string
  secciones: string[]
  /** Cuántas personas lo llevan; con alguna, el servidor no deja borrarlo. */
  personas: number
  creadoEn: string
  actualizadoEn: string
}

export interface DatosDeRol {
  nombre: string
  secciones: string[]
}

export const listarRoles = () => llamarApi<RolCreado[]>('/admin/roles')

export const crearRol = (datos: DatosDeRol) =>
  llamarApi<RolCreado>('/admin/roles', { method: 'POST', json: datos })

export const editarRol = (id: number, datos: DatosDeRol) =>
  llamarApi<RolCreado>(`/admin/roles/${id}`, { method: 'PUT', json: datos })

export const borrarRol = (id: number) =>
  llamarApi<unknown>(`/admin/roles/${id}`, { method: 'DELETE' })
