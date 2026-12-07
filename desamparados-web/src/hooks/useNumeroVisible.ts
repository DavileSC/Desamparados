import { useQuery } from '@tanstack/react-query'
import { numeroVisible } from '../lib/api/numeroVisible'

export const CLAVE_NUMERO_VISIBLE = ['numero-visible'] as const

/**
 * Mientras no se sepa, oculto: es lo de partida, y enseñar un instante un
 * «Pendiente» que luego desaparece sería peor que no enseñarlo. Si falla la
 * pregunta, también oculto.
 */
export function useNumeroVisible(): boolean {
  const { data } = useQuery({ queryKey: CLAVE_NUMERO_VISIBLE, queryFn: numeroVisible, staleTime: 5 * 60_000 })
  return data?.visible ?? false
}
