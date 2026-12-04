import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { familiaShape, revisarFamilia, menorVacio, adultoVacio } from '../schema'

const esquema = (propio = { dni: '12345678Z', email: 'yo@ejemplo.es' }) =>
  z.object(familiaShape).superRefine((datos, ctx) => revisarFamilia(datos, ctx, { propio, exigir: 'alguien' }))

const menor = { ...menorVacio, nombre: 'Pablo', primerApellido: 'Ruiz', fechaNacimiento: '2015-04-11' }
const adulto = {
  ...adultoVacio, nombre: 'María', primerApellido: 'Martín', fechaNacimiento: '1982-03-14', dni: '00000000T', email: 'maria@ejemplo.es',
  sexo: 'MUJER', estadoCivil: 'CASADO', presente: false,
} as const

const rutas = (resultado: ReturnType<ReturnType<typeof esquema>['safeParse']>) =>
  resultado.success ? [] : resultado.error.issues.map((i) => i.path.join('.'))

describe('revisarFamilia', () => {
  it('un menor sin DNI no hace pasar por repetido el DNI del adulto que va detrás', () => {
    // Visto en el navegador: al quitar los DNI vacíos se corrían las posiciones.
    expect(rutas(esquema().safeParse({ menores: [menor], adultos: [adulto] }))).toEqual([])
  })

  it('el mismo DNI en dos personas se señala en la segunda', () => {
    const resultado = esquema().safeParse({ menores: [{ ...menor, tipoDocumento: 'DNI', dni: '00000000T' }], adultos: [adulto] })
    expect(rutas(resultado)).toEqual(['adultos.0.dni'])
  })

  it('el mismo número cuenta como repetido aunque uno diga NIE y otro pasaporte', () => {
    const resultado = esquema().safeParse({
      menores: [{ ...menor, tipoDocumento: 'PASAPORTE', dni: 'X1234567L' }],
      adultos: [{ ...adulto, tipoDocumento: 'NIE', dni: 'x-1234567-l' }],
    })
    expect(rutas(resultado)).toEqual(['adultos.0.dni'])
  })

  it('un menor con número pero sin tipo de documento no pasa', () => {
    expect(rutas(esquema().safeParse({ menores: [{ ...menor, dni: '00000000T' }], adultos: [] }))).toEqual(['menores.0.tipoDocumento'])
  })

  it('ni tu DNI ni tu correo en un adulto', () => {
    const resultado = esquema().safeParse({ menores: [], adultos: [{ ...adulto, dni: '12345678Z', email: 'YO@ejemplo.es' }] })
    expect(rutas(resultado).sort()).toEqual(['adultos.0.dni', 'adultos.0.email'])
  })

  it('sin nadie, pide al menos a un familiar', () => {
    expect(rutas(esquema().safeParse({ menores: [], adultos: [] }))).toEqual(['menores'])
  })
})
