import type { CampoInforme } from '../../../lib/api/datos'
import { puede, type SujetoCms } from '../../../app/permisos'

/**
 * El año que se abre sin elegir: de enero a marzo, el anterior (es cuando se
 * termina de escribir y se presenta al cabildo); desde abril, el de ahora, que
 * se va preparando mientras transcurre.
 */
export function anioPorDefecto(hoy = new Date()): number {
  return hoy.getMonth() < 3 ? hoy.getFullYear() - 1 : hoy.getFullYear()
}

/**
 * Lo que escribe cada cargo: igual que `puedeEscribir` del backend. Un rol
 * creado con «Informe anual» escribe lo de Secretaría y nada más.
 */
export function puedeEscribir(sujeto: SujetoCms | null | undefined, campo: CampoInforme): boolean {
  if (sujeto?.role === 'ADMIN' || sujeto?.role === 'HERMANO_MAYOR') return true
  return puede(sujeto, ['SECRETARIA'], 'informe-anual') && (campo === 'epilogo' || campo === 'firmaEpilogo')
}

/** Quien solo escribe el epílogo: Secretaría y un rol creado con la sección. */
export const soloEscribeElEpilogo = (sujeto: SujetoCms | null | undefined): boolean =>
  sujeto?.role === 'SECRETARIA' || sujeto?.role === 'PERSONALIZADO'
