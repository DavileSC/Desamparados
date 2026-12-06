import { describe, it, expect } from 'vitest'
import { anioDe, fechaDelActo, proximaFila } from '../programa'
import type { EventoCalendario } from '../../../lib/api/agenda'
import type { FilaDePrograma } from '../../../lib/api/contenido'

const fila = (cuando: string, mes: number, titulo = cuando): FilaDePrograma => ({ cuando, mes, titulo, texto: '', boton: '', enlace: '' })
const FILAS = [fila('Octubre', 10, 'Rosario vespertino'), fila('Noviembre', 11, 'Misa de difuntos'), fila('Cuaresma', 3, 'Solemne Triduo'), fila('Cada mes', 0)]
const acto = (fecha: string, title: string, type: EventoCalendario['type'] = 'CULTO', sinHora = false): EventoCalendario =>
  ({ id: `${fecha}-${title}`, title, description: '', type, start: new Date(fecha), end: null, sinHora })

describe('proximaFila', () => {
  it('en septiembre toca octubre, con su fecha si la Agenda ya la tiene', () => {
    const ahora = new Date('2026-09-26T10:00:00+02:00')
    expect(proximaFila(FILAS, [], ahora)).toEqual({ indice: 0, acto: null })
    const rosario = acto('2026-10-17T20:00:00+02:00', 'Rosario vespertino', 'PROCESION')
    expect(proximaFila(FILAS, [rosario, acto('2026-11-20T20:00:00+01:00', 'Misa de difuntos')], ahora)).toEqual({ indice: 0, acto: rosario })
  })

  it('del mes en curso solo vale si queda su culto por delante', () => {
    const ahora = new Date('2026-10-25T10:00:00+02:00')
    expect(proximaFila(FILAS, [], ahora)?.indice).toBe(1)
    expect(proximaFila(FILAS, [acto('2026-10-30T20:00:00+01:00', 'Rosario vespertino')], ahora)?.indice).toBe(0)
  })

  it('solo cuentan cultos y salidas, no la formación ni un ensayo', () => {
    const ahora = new Date('2026-10-25T10:00:00+02:00')
    expect(proximaFila(FILAS, [acto('2026-10-30T20:00:00+01:00', 'Rosario vespertino', 'FORMACION')], ahora)?.indice).toBe(1)
  })

  it('pasa de año y nunca marca las filas sin mes fijo', () => {
    const ahora = new Date('2026-12-10T10:00:00+01:00')
    expect(proximaFila(FILAS, [], ahora)?.indice).toBe(2)
    expect(proximaFila([fila('Cada mes', 0)], [], ahora)).toBeNull()
  })

  // El caso de 2027: la Ceniza es el primer culto de febrero, pero no es el Triduo.
  const CUARESMA = [
    fila('Cuaresma', 2, 'Solemne Triduo en honor a Ntra. Sra. de los Desamparados'),
    fila('Cuaresma', 2, 'Via+Crucis claustral'),
    fila('Sábado de Pasión', 3, 'Salida Penitencial'),
    fila('Semana Santa', 3, 'Triduo Pascual'),
  ]
  const ceniza = acto('2027-02-09T23:00:00Z', 'Miércoles de Ceniza y presentación del cartel 2027', 'CULTO', true)
  const triduo1 = acto('2027-02-18T23:00:00Z', 'Triduo, 1.er día: vía crucis', 'CULTO', true)
  const triduo2 = acto('2027-02-19T23:00:00Z', 'Triduo, 2.º día', 'CULTO', true)
  const salida = acto('2027-03-19T23:00:00Z', 'Sábado de Pasión', 'PROCESION', true)

  it('casa cada fila con su acto por el título, no con el primero del mes', () => {
    const ahora = new Date('2026-12-06T10:00:00+01:00')
    expect(proximaFila(CUARESMA, [ceniza, triduo1, triduo2, salida], ahora)).toEqual({ indice: 0, acto: triduo1 })
  })

  it('un acto sin hora sigue por delante hasta que acaba su día', () => {
    const ahora = new Date('2027-02-19T18:00:00+01:00')
    expect(proximaFila(CUARESMA, [triduo1, triduo2, salida], ahora)).toEqual({ indice: 0, acto: triduo1 })
  })

  it('pasado el Triduo, la próxima es la salida, aunque el Triduo Pascual vaya en el mismo mes', () => {
    const ahora = new Date('2027-02-25T10:00:00+01:00')
    expect(proximaFila(CUARESMA, [salida], ahora)).toEqual({ indice: 2, acto: salida })
  })
})

describe('fechas', () => {
  it('escribe la fecha del acto en hora de Madrid', () => {
    expect(fechaDelActo(acto('2026-10-17T18:00:00Z', 'Rosario'))).toBe('Sábado, 17 de octubre · 20:00')
  })

  it('sin hora, solo el día', () => {
    expect(fechaDelActo(acto('2027-02-18T23:00:00Z', 'Triduo', 'CULTO', true))).toBe('Viernes, 19 de febrero')
  })

  it('el año es el natural, en hora de Madrid', () => {
    expect(anioDe(new Date('2026-09-26T10:00:00+02:00'))).toBe('2026')
    // A las 23:30 de Nochevieja en Madrid aún es 2026; a las 00:30, ya 2027.
    expect(anioDe(new Date('2026-12-31T22:30:00Z'))).toBe('2026')
    expect(anioDe(new Date('2026-12-31T23:30:00Z'))).toBe('2027')
  })
})
