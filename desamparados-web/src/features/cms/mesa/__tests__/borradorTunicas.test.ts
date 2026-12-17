import { describe, it, expect } from 'vitest'
import { borradorInicial } from '../borradorTunicas'
import type { FichaDeMesa } from '../../../../lib/api/mesa'
import { salidaPasion } from '../../../../test/salidas'

const ficha = {
  tieneTunicaPropia: false, alturaHombro: 145,
  solicitud: { puesto: 'Nazareno', observaciones: null },
  cingulos: { total: 10, prestados: 3, enElRopero: 7, debidos: 0 }, cingulosSinDevolver: [],
  propuesta: { puesto: 'Nazareno', tunica: { origen: 'ROPERO', numero: 'M-23' }, capirote: 'L-41', faraona: null, cingulo: 'PRESTADO' },
} as unknown as FichaDeMesa

describe('borradorInicial', () => {
  it('un puesto con túnica llega con lo del año pasado', () => {
    const b = borradorInicial(ficha, salidaPasion)
    expect(b).toMatchObject({ puesto: 'Nazareno', origen: 'ROPERO', tunica: 'M-23', tocado: 'CAPIROTE', capirote: 'L-41', cingulo: 'PRESTADO', altura: '1,45' })
  })

  it('no lleva los números de la ficha: los apunta el servidor', () => {
    const b = borradorInicial(ficha, salidaPasion)
    expect(b).not.toHaveProperty('numeroTunica')
    expect(b).not.toHaveProperty('numeroTocado')
  })

  it('un puesto sin túnica llega sin túnica ni cíngulo, aunque el año pasado llevara', () => {
    const sinTunica = { ...salidaPasion, puestos: salidaPasion.puestos.map((p) => (p.nombre === 'Nazareno' ? { ...p, tunica: false, tocado: null } : p)) }
    const b = borradorInicial(ficha, sinTunica)
    expect(b).toMatchObject({ origen: 'NINGUNA', tunica: '', cingulo: 'NINGUNO', tocado: 'NINGUNO' })
  })
})
