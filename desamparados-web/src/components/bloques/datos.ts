import type { ColorDeMuestra } from '../../lib/api/contenido'
import { MARCA } from '../../theme/marca'

/** La etiqueta en versalitas doradas de la franja, las horas y la cartela del catálogo. */
export const etiquetaDorada = { fontSize: 11, fontWeight: 500, letterSpacing: '0.24em', textTransform: 'uppercase', color: MARCA.acentoApagado } as const

/**
 * Los colores de las muestras. Son los de la tela, no los de la marca: un
 * cíngulo burdeos es burdeos aunque el Grupo tuviera otro color. Por eso
 * ninguno es el hex de la marca de partida (`sin-colores-de-marca.test.ts`).
 */
export const COLORES_DE_MUESTRA: Record<ColorDeMuestra, string> = {
  negro: '#0a090a', blanco: '#f7f5f0', marfil: '#efe6d2', crema: '#e6d6b5', burdeos: '#6b1d27',
  granate: '#80202e', rojo: '#a3201f', morado: '#4b2a5e', azul: '#1f3a6b', celeste: '#8fb6d9',
  verde: '#2f5a3c', oro: '#c4a352', plata: '#b9bcc0', marron: '#5a3a26', gris: '#6b6a6c',
}
