import { describe, expect, it } from 'vitest'
import { avisoDeApunte, avisoDeTraspaso, conceptoDeApunte, etiquetaDeDia, fraseDeApunte, fraseDeTraspaso, importeDeFila, importeTecleado } from '../frases'

// El € de Intl va tras un espacio duro: se compara sin distinguirlos.
const limpio = (texto: string) => texto.replace(/\u00a0/g, ' ')

describe('las frases de las cuentas', () => {
  it('el botón repite lo que se va a hacer, de la caja o del banco', () => {
    expect(limpio(fraseDeApunte('GASTO', 85, 'caja'))).toBe('Apuntar 85,00 € de la caja')
    expect(limpio(fraseDeApunte('GASTO', 85, 'banco'))).toBe('Apuntar 85,00 € del banco')
    expect(limpio(fraseDeApunte('INGRESO', 12.5, 'caja'))).toBe('Apuntar 12,50 € en la caja')
    expect(fraseDeApunte('GASTO', null, null)).toBe('Apuntar el gasto')
    expect(limpio(fraseDeApunte('INGRESO', 20, null))).toBe('Apuntar 20,00 €')
  })

  it('el aviso de abajo y el de un traspaso', () => {
    expect(limpio(avisoDeApunte('GASTO', 'Flores y exorno', 85, 'caja'))).toBe('Apuntado: Flores y exorno, 85,00 € de la caja.')
    expect(limpio(avisoDeTraspaso('A_BANCO', 40))).toBe('Apuntado: 40,00 € llevados al banco.')
    expect(limpio(avisoDeTraspaso('A_CAJA', 15.5))).toBe('Apuntado: 15,50 € sacados del banco.')
    expect(limpio(fraseDeTraspaso('A_CAJA', 15.5))).toBe('Sacar 15,50 € del banco')
  })

  it('el importe tecleado: con coma, y nada si aún no vale', () => {
    expect(importeTecleado('85,5')).toBe(85.5)
    expect(importeTecleado('')).toBeNull()
    expect(importeTecleado('0')).toBeNull()
    expect(importeTecleado('1,234')).toBeNull()
  })

  it('el concepto lleva la nota y llega a los cuatro caracteres que pide el servidor', () => {
    expect(conceptoDeApunte('GASTO', 'Flores y exorno', '')).toBe('Flores y exorno')
    expect(conceptoDeApunte('GASTO', 'Cera', ' dos cirios ')).toBe('Cera: dos cirios')
    expect(conceptoDeApunte('GASTO', 'Luz', '')).toBe('Luz (gasto)')
  })

  it('el día y el signo del importe', () => {
    expect(etiquetaDeDia('2026-12-18', '2026-12-18')).toBe('Hoy')
    expect(etiquetaDeDia('2026-12-16', '2026-12-18')).toBe('16 dic')
    expect(limpio(importeDeFila({ tipo: 'INGRESO', importe: '30.00' }))).toBe('+30,00 €')
    expect(limpio(importeDeFila({ tipo: 'GASTO', importe: '85.00' }))).toBe('−85,00 €')
    expect(limpio(importeDeFila({ tipo: 'TRASPASO', importe: '40.00' }))).toBe('40,00 €')
  })
})
