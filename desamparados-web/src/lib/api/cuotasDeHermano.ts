import { llamarApi } from './cliente'

/** Los importes de la cuota de hermano por edad el 1 de enero; null, sin poner (la mesa lo pide a mano). */
export interface ImportesCuotaHermano {
  mayorDe11: number | null
  hasta11: number | null
}

export const CLAVE_CUOTAS_DE_HERMANO = ['cms', 'cuotas-de-hermano'] as const

export function leerCuotasDeHermano() {
  return llamarApi<ImportesCuotaHermano>('/cms/cuotas-de-hermano')
}

export function guardarCuotasDeHermano(importes: ImportesCuotaHermano) {
  return llamarApi<ImportesCuotaHermano>('/cms/cuotas-de-hermano', { method: 'PUT', json: importes })
}
