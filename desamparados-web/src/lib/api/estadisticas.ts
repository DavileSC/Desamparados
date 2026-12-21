import { llamarApi } from './cliente'

export const CLAVE_ESTADISTICAS = ['estadisticas-de-visitas'] as const

export type PeriodoDeVisitas = 'semana' | 'mes' | 'anio'

/** El resumen de visitas para la Junta; la API lo hace al leer el registro de nginx (docs/estadisticas-para-la-junta.md). */
export interface ResumenDeVisitas {
  /** La última vez que se leyó el registro y había algo. `null`: aún no hay visitas apuntadas. */
  actualizado: string | null
  periodo: PeriodoDeVisitas
  anio: number
  aniosConDatos: number[]
  personas: number
  /** El periodo anterior hasta el mismo día; `null` en «anio» o sin datos de antes. */
  personasAntes: number | null
  paginas: number
  diaConMas: { fecha: string; personas: number } | null
  /** De 0 a 1 de las personas. */
  movil: number
  origenes: { nombre: string; personas: number }[]
  loMasVisto: { nombre: string; ruta: string; personas: number }[]
  /** Semana y mes: todos los días hasta hoy, también los de 0. */
  dias: { fecha: string; personas: number }[]
  /** Solo «anio»: los doce, con el acto de la Agenda de los meses fuertes. */
  meses: { mes: number; personas: number; paginas: number; hito: string | null }[]
}

export const resumenDeVisitas = (periodo: PeriodoDeVisitas, anio?: number) => {
  const consulta = new URLSearchParams({ periodo })
  if (periodo === 'anio' && anio) consulta.set('anio', String(anio))
  return llamarApi<ResumenDeVisitas>(`/estadisticas-de-visitas/resumen?${consulta}`)
}

/** El informe técnico de GoAccess (solo Administración). Va en una pestaña nueva: lo sirve la API, aislado y con sesión. */
export const URL_DEL_INFORME = `${(import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '')}/estadisticas-de-visitas/informe`
