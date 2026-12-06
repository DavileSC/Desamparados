// Fija que el rojo de los avisos de formulario se lee en la web pública
// (oscura) sin cambiar el del CMS en claro, que va sobre papel.
import { describe, it, expect } from 'vitest'
import { crearTemaCms } from '../cms'
import theme, { VIDRIERA, designTokens } from '../index'
import { MARCA } from '../marca'

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

describe('contraste del rojo de error', () => {
  it('cumple AA (4,5:1) sobre los fondos oscuros de la web pública', () => {
    for (const fondo of [designTokens.colors.primaryContainer, '#262326', designTokens.colors.footer]) {
      expect(contraste(theme.palette.error.main, fondo)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('su contrastText también se lee sobre el rojo', () => {
    expect(contraste(theme.palette.error.contrastText, theme.palette.error.main)).toBeGreaterThanOrEqual(4.5)
  })

  it('el CMS en claro conserva el rojo de serie, que sobre papel sí cumple', () => {
    const claro = crearTemaCms('claro')
    expect(claro.palette.error.main).toBe(designTokens.colors.error)
    expect(contraste(claro.palette.error.main, '#ffffff')).toBeGreaterThanOrEqual(4.5)
  })
})

/** a sobre b con opacidad t, como lo pinta el navegador. */
function mezcla(a: string, b: string, t: number): string {
  const canal = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
  return '#' + [1, 3, 5].map((i) => Math.round(canal(a, i) * t + canal(b, i) * (1 - t)).toString(16).padStart(2, '0')).join('')
}

describe('el fondo con vidriera', () => {
  // Su punto más claro es el centro de la franja: el color principal sobre el
  // negro. Lo que se escribe sobre el fondo tiene que leerse también ahí, sea
  // cual sea el color principal de la instalación.
  const centroDeLaFranja = mezcla(MARCA.principal, designTokens.colors.primaryContainer, VIDRIERA.granateMaximo)

  it('el texto, el acento y el rojo de error cumplen AA en el centro de la franja', () => {
    for (const color of [theme.palette.text.primary, theme.palette.text.secondary, MARCA.acento, theme.palette.error.main]) {
      expect(contraste(color, centroDeLaFranja)).toBeGreaterThanOrEqual(4.5)
    }
  })
})
