import { vi } from 'vitest'

/**
 * jsdom no tiene `matchMedia`, así que las pantallas se pintan como en el
 * móvil. Con esto responden a las consultas de anchura como una ventana de
 * `ancho` px. Se quita con `vi.unstubAllGlobals()`.
 */
export function simularAncho(ancho = 1280) {
  vi.stubGlobal('matchMedia', (consulta: string) => {
    const minimo = /min-width:\s*([\d.]+)px/.exec(consulta)
    const maximo = /max-width:\s*([\d.]+)px/.exec(consulta)
    return {
      matches: Boolean(minimo ?? maximo) && (!minimo || ancho >= Number(minimo[1])) && (!maximo || ancho <= Number(maximo[1])),
      media: consulta, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
    }
  })
}
