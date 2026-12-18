import { describe, expect, it } from 'vitest'
import { estadoVisible } from './estadoDeCita'

// Hoy: 14 de marzo de 2031, a las 12:00 de Madrid.
const AHORA = new Date('2031-03-14T11:00:00.000Z')
const turno = (dia: string, fin: string) => ({ fecha: `${dia}T00:00:00.000Z`, horaFin: fin })
const HOY = turno('2031-03-14', '2031-03-14T20:00:00.000Z')

describe('estadoVisible', () => {
  it('anulada: Anuló, neutro', () => {
    expect(estadoVisible('CANCELADA', HOY, AHORA)).toEqual({ texto: 'Anuló', tono: 'neutro' })
  })
  it('atendida: Vino, ok', () => {
    expect(estadoVisible('ATENDIDA', HOY, AHORA)).toEqual({ texto: 'Vino', tono: 'ok' })
  })
  it('no presentado: No vino, aviso', () => {
    expect(estadoVisible('NO_PRESENTADO', HOY, AHORA)).toEqual({ texto: 'No vino', tono: 'aviso' })
  })
  it('reservada de un día que ya terminó: No vino, aunque el proceso de ausencias no haya pasado', () => {
    expect(estadoVisible('RESERVADA', turno('2031-03-13', '2031-03-13T20:00:00.000Z'), AHORA)).toEqual({ texto: 'No vino', tono: 'aviso' })
  })
  it('reservada de hoy que aún no ha terminado: Viene hoy, info', () => {
    expect(estadoVisible('RESERVADA', HOY, AHORA)).toEqual({ texto: 'Viene hoy', tono: 'info' })
  })
  it('reservada de un día posterior: Viene, info', () => {
    expect(estadoVisible('RESERVADA', turno('2031-03-15', '2031-03-15T20:00:00.000Z'), AHORA)).toEqual({ texto: 'Viene', tono: 'info' })
  })
  it('hoy se mide en Madrid: a las 23:30 de Madrid sigue siendo hoy aunque en UTC sea la misma noche', () => {
    const tarde = new Date('2031-03-14T22:30:00.000Z')
    expect(estadoVisible('RESERVADA', turno('2031-03-14', '2031-03-14T23:00:00.000Z'), tarde).texto).toBe('Viene hoy')
  })
})
