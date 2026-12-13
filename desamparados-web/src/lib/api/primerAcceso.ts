import { llamarApi } from './cliente'
import { altaFamiliar, type AdultoAlta, type MenorAlta } from './auth'
import { paramsPagina, type RespuestaPaginada } from './tipos'

/**
 * El hermano da su ficha (y las de quien cuelga de su cuenta) por revisada, con
 * la política aceptada y lo que responde sobre las fotos: la suya si tiene
 * ficha titular, y la de los menores a su cargo si los hay.
 */
export interface RespuestasDeConfirmacion {
  aceptarPolitica: true
  autorizaImagen?: boolean
  autorizaImagenMenores?: boolean
}

export function confirmarFicha(respuestas: RespuestasDeConfirmacion) {
  return llamarApi<{ confirmada: true }>('/hermanos/primer-acceso/confirmar', { method: 'POST', json: respuestas })
}

/** «No es de mi familia»: la ficha vuelve a Secretaría. */
export function devolverFichaAjena(id: number) {
  return llamarApi<{ devuelta: true }>(`/hermanos/primer-acceso/fichas/${id}/ajena`, { method: 'POST' })
}

export type EstadoPrimerAcceso = 'sin-invitar' | 'invitado' | 'confirmado'

/**
 * En qué está la invitación, según el servidor: el enlace comparte campo con
 * «¿Has olvidado tu contraseña?» y desde aquí no se puede deducir.
 * `sustituida`: pidió una recuperación y el enlace del correo ya no vale.
 * `estrenada`: ya puso su contraseña y falta que confirme la ficha.
 */
export type EstadoInvitacion = 'sin-invitar' | 'vigente' | 'caducada' | 'sustituida' | 'estrenada'

/** Una cuenta del censo importado, como la ve Secretaría. */
export interface CuentaPrimerAcceso {
  id: number
  nombre: string
  apellidos: string
  email: string
  numeroHermano: number | null
  /** Cuántas fichas cuelgan de ella además de la suya. */
  aCargo: number
  invitadoEn: string | null
  /** Null si ya confirmó. `caducaEn` (ISO) solo en `vigente` y `caducada`. */
  invitacion: { estado: EstadoInvitacion; caducaEn: string | null } | null
  fichaConfirmadaEn: string | null
  /** Su invitación espera turno para salir. */
  enCola: boolean
}

export interface CifrasPrimerAcceso {
  sinInvitar: number
  invitados: number
  confirmados: number
  enCola: number
}

export function listarPrimerAcceso(filtros: { estado?: EstadoPrimerAcceso; q?: string }, pagina: { pagina: number; porPagina: number }) {
  return llamarApi<RespuestaPaginada<CuentaPrimerAcceso> & { cifras: CifrasPrimerAcceso }>(
    `/hermanos/admin/primer-acceso?${paramsPagina(pagina, { estado: filtros.estado, q: filtros.q?.trim() || undefined })}`,
  )
}

/** Sin `ids`, a todos los que faltan; con ellos, solo a esos (reenviar). Los correos salen después. */
export function invitarPrimerAcceso(ids?: number[]) {
  return llamarApi<{ encoladas: number }>('/hermanos/admin/primer-acceso/invitar', { method: 'POST', json: ids ? { ids } : {} })
}

/**
 * Apunta a un familiar sin salir de la revisión: la misma solicitud que desde
 * «Mi familia» pero sin `pago`, porque la cuota la pone el servidor desde la
 * ficha del titular. Va a Solicitudes y la aprueba Secretaría.
 */
export function apuntarFamiliaEnElPrimerAcceso(data: { menores: MenorAlta[]; adultos: AdultoAlta[] }) {
  return altaFamiliar<{ message: string; menores: number; adultos: number }>('/hermanos/primer-acceso/familia', data.menores, data.adultos)
}
