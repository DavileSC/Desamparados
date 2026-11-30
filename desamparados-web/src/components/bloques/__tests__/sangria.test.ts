import { describe, it, expect } from 'vitest'
import { sangriaDelContenido } from '../sangria'

type Caja = { left: number; width: number; hijos?: Caja[] }

/** Un árbol de cajas con sus medidas: jsdom no maqueta, así que se le dicen. */
function montar({ left, width, hijos = [] }: Caja): HTMLElement {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => ({ left, width, right: left + width, top: 0, bottom: 0, height: 0, x: left, y: 0, toJSON: () => ({}) })
  for (const hijo of hijos) el.appendChild(montar(hijo))
  return el
}

describe('sangriaDelContenido', () => {
  it('una columna centrada de 850 en 1200: su margen izquierdo', () => {
    expect(sangriaDelContenido(montar({ left: 0, width: 1200, hijos: [{ left: 175, width: 850 }] }))).toBe(175)
  })

  it('baja por los envoltorios a todo el ancho hasta la columna', () => {
    const caja = montar({ left: 100, width: 1200, hijos: [{ left: 100, width: 1200, hijos: [{ left: 275, width: 850, hijos: [{ left: 275, width: 400 }, { left: 700, width: 400 }] }] }] })
    expect(sangriaDelContenido(caja)).toBe(175)
  })

  it('una fila a todo el ancho con las piezas centradas: manda la primera', () => {
    const caja = montar({ left: 0, width: 1200, hijos: [{ left: 0, width: 1200, hijos: [{ left: 240, width: 350 }, { left: 610, width: 350 }] }] })
    expect(sangriaDelContenido(caja)).toBe(240)
  })

  it('un contenido a todo el ancho, o que se sale por los lados, no lleva sangría', () => {
    expect(sangriaDelContenido(montar({ left: 0, width: 1200, hijos: [{ left: 0, width: 1200, hijos: [{ left: 0, width: 1200 }, { left: 0, width: 1200 }] }] }))).toBe(0)
    expect(sangriaDelContenido(montar({ left: 0, width: 1200, hijos: [{ left: -360, width: 1920 }] }))).toBe(0)
    expect(sangriaDelContenido(montar({ left: 0, width: 1200 }))).toBe(0)
  })
})
