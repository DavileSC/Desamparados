import { llamarApi } from './cliente'
import type { ApunteManual } from './contabilidad'

/**
 * Las cuentas de la tesorera (`/api/cuentas`). Los importes viajan como texto
 * decimal («85.00», «-12.50»): la web los formatea, no los suma.
 */
export type DondeDelMovimiento = 'CAJA' | 'BANCO' | 'CAJA_A_BANCO' | 'BANCO_A_CAJA'
export type DeshacerDeMovimiento = 'apunte' | 'cobro' | 'traspaso'
export type SentidoTraspaso = 'A_BANCO' | 'A_CAJA'

export interface MovimientoDeCuentas {
  /** `apunte-12`, `traspaso-3`, `tienda-5`: única entre las tres clases. */
  clave: string
  id: number
  clase: 'apunte' | 'traspaso' | 'tienda'
  tipo: 'INGRESO' | 'GASTO' | 'TRASPASO'
  /** El día, `AAAA-MM-DD`, de Madrid. */
  fecha: string
  concepto: string
  detalle: string
  /** Con quién es el cobro de un recibo; `null` en lo demás. */
  hermano: string | null
  donde: DondeDelMovimiento
  importe: string
  /** Qué deshace «Deshacer»; `null` si no se puede (otro día, o lo lleva otra sección). */
  deshacer: DeshacerDeMovimiento | null
}

export interface ResumenDeCuentas {
  anio: number
  saldos: { total: string; caja: string; banco: string }
  delAnio: { entrado: string; salido: string }
  deben: { hermanos: number; importe: string; primeros: { hermanoId: number; nombre: string; que: string; importe: string }[] }
  movimientos: MovimientoDeCuentas[]
}

export const resumenDeCuentas = () => llamarApi<ResumenDeCuentas>('/cuentas/resumen')

/** Apunta un traspaso entre caja y banco; devuelve su id para poder deshacerlo. */
export const crearTraspaso = (json: { sentido: SentidoTraspaso; importe: number; fecha?: string; nota?: string }) =>
  llamarApi<{ id: number; clave: string }>('/cuentas/traspasos', { method: 'POST', json })

/** Solo el mismo día en que se apuntó: otro día responde 409. */
export const deshacerTraspaso = (id: number) => llamarApi<{ id: number }>(`/cuentas/traspasos/${id}`, { method: 'DELETE' })

/** Un apunte a mano se borra; el cobro de un recibo en mano se borra y el recibo vuelve a pendiente. */
export const deshacerApunte = (id: number) => llamarApi<{ id: number; deshecho: 'apunte' | 'cobro' }>(`/cuentas/apuntes/${id}/deshacer`, { method: 'POST' })

/** El apunte de siempre (`POST /transacciones`), pero con el id que devuelve, para el «Deshacer» del aviso. */
export const apuntarDesdeCuentas = async (json: ApunteManual) => {
  const { data } = await llamarApi<{ message: string; data: { id: number } }>('/transacciones', { method: 'POST', json })
  return data
}
