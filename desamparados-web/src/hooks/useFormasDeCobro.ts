import type { ClaveModulo } from '../domain/modulos'
import { useModulos } from './useModulos'

/**
 * De qué módulo depende cada forma de cobro de Secretaría, la mesa, la lotería
 * y la caja; la misma tabla que la API (`MODULO_DE_LA_FORMA_DE_COBRO`), que
 * rechaza las apagadas. El efectivo no está: se cobra siempre.
 */
const MODULO_DE_LA_FORMA: Record<string, ClaveModulo> = {
  TARJETA: 'cobro-tarjeta',
  TRANSFERENCIA: 'cobro-transferencia',
  BIZUM: 'cobro-bizum',
  DOMICILIACION: 'remesas',
}

/** Si esta instalación cobra de una forma (`'EFECTIVO'`, `'BIZUM'`…). */
export function useFormasDeCobro() {
  const { activo } = useModulos()
  const permitida = (forma: string) => {
    const modulo = MODULO_DE_LA_FORMA[forma]
    return modulo === undefined || activo(modulo)
  }
  return {
    permitida,
    /** La lista de opciones de una pantalla, sin las apagadas. */
    filtrar: <T extends { valor: string }>(lista: readonly T[]): T[] => lista.filter((m) => permitida(m.valor)),
  }
}
