import { llamarApi } from './cliente'
import type { Articulo } from '../../domain/articulos'

/** Un puesto que sugiere la mesa, con la ropa que suele llevar. */
export interface PuestoDelCatalogo {
  nombre: string
  tunica: boolean
  tocado: 'CAPIROTE' | 'FARAONA' | null
  alturaHombro: boolean
  /** Cuántos caben; sin él (o null), sin tope. Lleno, la mesa avisa pero deja apuntar. */
  cupo?: number | null
}

/** Una salida procesional, tal como la define el CMS. Ver docs/superpowers/specs/2026-10-01-salidas-configurables-design.md. */
export interface Salida {
  id: number
  slug: string
  nombre: string
  /** Con qué se escribe «del Sábado de Pasión» o «de la Procesión Magna» (domain/articulos.ts). */
  articulo: Articulo
  orden: number
  activa: boolean
  conRopa: boolean
  cobro: 'CUOTA' | 'DONATIVO'
  importeCuota: number
  fecha: 'PASCUA' | 'MANUAL'
  diasDesdePascua: number | null
  horaSalida: string | null
  lugar: string | null
  eventoId: number | null
  plazoAbierto: boolean
  puestos: PuestoDelCatalogo[]
  cortejo: { tramos: { nombre: string; plazas: number }[]; puestos: string[] } | null
  indicaciones: string | null
  anio: number
  fechaDelAnio: string | null
  /**
   * El acto de la Agenda de una salida a mano, con su instante (ISO) y su
   * lugar; `null` en una `PASCUA` o en una `MANUAL` sin fecha fijada todavía.
   * `fechaDelAnio` solo da el día: esto es lo que deja rellenar la fecha, la
   * hora y el lugar ya fijados al volver a abrir la ficha.
   */
  acto: { inicio: string; lugar: string | null } | null
  /**
   * Solo en la lista del CMS (`SalidaCms` de la API): las solicitudes de su
   * año aún sin recoger. Con ellas, la ficha avisa al cambiar la fecha o el cobro.
   */
  solicitudesPendientes?: number
  /**
   * Solo en la lista del CMS: las papeletas ya sacadas para su año. Un cambio
   * de fecha o de cobro también les afecta, y tampoco se les avisa solo.
   */
  papeletasDelAnio?: number
}

export type DatosSalida = Omit<Salida, 'id' | 'eventoId' | 'plazoAbierto' | 'cortejo' | 'anio' | 'fechaDelAnio' | 'acto' | 'solicitudesPendientes' | 'papeletasDelAnio'>

export const CLAVE_SALIDAS = ['salidas'] as const

export const salidas = () => llamarApi<Salida[]>('/salidas')

/** La próxima salida, para la cuenta atrás de la portada: pública y con lo justo. */
export interface ProximaSalidaWeb {
  nombre: string
  articulo: Articulo
  /** El día en Madrid, `AAAA-MM-DD`. */
  dia: string
  /** La hora de salida en Madrid, `HH:MM`; null si no se ha puesto. */
  hora: string | null
}
export const proximaSalidaWeb = () => llamarApi<{ proxima: ProximaSalidaWeb | null }>('/salidas/proxima')
export const salidasDelCms = () => llamarApi<Salida[]>('/cms/salidas')
export const crearSalida = (datos: DatosSalida) => llamarApi<Salida>('/cms/salidas', { method: 'POST', json: datos })
export const editarSalida = (id: number, datos: Partial<DatosSalida>) => llamarApi<Salida>(`/cms/salidas/${id}`, { method: 'PUT', json: datos })
/**
 * Fija el día de una salida a mano (crea o mueve su acto de la Agenda). Con
 * `aMano`, una salida por la Pascua pasa a «a mano» en la misma operación: en
 * dos pasos, el primero la dejaba sin fecha con el plazo abierto (409) o, si
 * fallaba el segundo, a medias. Responde 409 si la salida es por la Pascua
 * sin `aMano` o si, con el plazo abierto, el día no es del año que se
 * prepara; 400 si el día ya ha pasado (salvo corregirlo dentro de su año).
 */
export const fijarFechaDeSalida = (id: number, datos: { inicio: string; lugar?: string | null; aMano?: boolean }) =>
  llamarApi<Salida>(`/cms/salidas/${id}/fecha`, { method: 'PUT', json: datos })
