import { describe, expect, it } from 'vitest'
import { colocacionDeFoto } from '../encuadre'

const base = { proporcionMarco: 0.8, x: 50, y: 50 }

describe('colocacionDeFoto', () => {
  it('a 100 la foto va entera y centrada, como contain', () => {
    // Apaisada en un marco vertical: ocupa todo el ancho y sobra arriba y abajo.
    const c = colocacionDeFoto({ ...base, proporcionFoto: 1.6, acercar: 100 })
    expect(c.ancho).toBeCloseTo(100)
    expect(c.alto).toBeCloseTo(50)
    expect(c.izquierda).toBeCloseTo(0)
    expect(c.arriba).toBeCloseTo(25)
  })

  it('una foto más alta que el marco se contiene por el alto', () => {
    const c = colocacionDeFoto({ ...base, proporcionFoto: 0.4, acercar: 100 })
    expect(c.alto).toBeCloseTo(100)
    expect(c.ancho).toBeCloseTo(50)
    expect(c.izquierda).toBeCloseTo(25)
  })

  it('acercar escala sobre la contenida, no sobre el marco', () => {
    const c = colocacionDeFoto({ ...base, proporcionFoto: 1.6, acercar: 200 })
    expect(c.ancho).toBeCloseTo(200)
    expect(c.alto).toBeCloseTo(100)
  })

  it('donde la foto aún no cubre el marco va centrada; donde lo cubre, el punto busca el centro', () => {
    // A 140 el alto es 70 (no cubre: centrada) y el ancho 140 (cubre: x manda).
    const c = colocacionDeFoto({ ...base, proporcionFoto: 1.6, acercar: 140, x: 60 })
    expect(c.arriba).toBeCloseTo(15)
    expect(c.izquierda).toBeCloseTo(50 - 0.6 * 140)
  })

  it('no deja hueco: el punto de un borde se frena en el borde', () => {
    const izq = colocacionDeFoto({ ...base, proporcionFoto: 1.6, acercar: 200, x: 0, y: 0 })
    expect(izq.izquierda).toBeCloseTo(0)
    expect(izq.arriba).toBeCloseTo(0)
    const der = colocacionDeFoto({ ...base, proporcionFoto: 1.6, acercar: 200, x: 100, y: 100 })
    expect(der.izquierda).toBeCloseTo(100 - 200)
    expect(der.arriba).toBeCloseTo(0)
  })

  it('el punto central queda en el centro', () => {
    const c = colocacionDeFoto({ ...base, proporcionFoto: 1.6, acercar: 300 })
    expect(c.izquierda).toBeCloseTo(-100)
    expect(c.arriba).toBeCloseTo(50 - 0.5 * c.alto)
  })
})
