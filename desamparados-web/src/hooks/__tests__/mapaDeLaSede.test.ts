import { describe, it, expect } from 'vitest'
import { comoLlegar, mapaDeLaSede } from '../useContacto'
import type { DatosDeContacto } from '../../lib/api/corporacion'
import { DATOS } from '../../test/instalacion'

const FICHA = 'https://www.google.es/maps/place/Sede/@36.7122768,-4.4487189,20.95z/data=!4m6!3m5!8m2!3d36.7120727!4d-4.4485608?entry=ttu'
const contacto = (mapa: string | null): DatosDeContacto => ({
  secretaria: DATOS.secretaria, redes: DATOS.redes, privacidad: DATOS.privacidad, enlaces: [],
  sede: { nombre: 'Parroquia', calle: 'Calle Mayor, 1', codigoPostal: null, localidad: 'Málaga', mapa },
})

describe('el enlace y el mapa de la sede', () => {
  it('con enlace de la ficha: «cómo llegar» lo abre tal cual y el mapa va por coordenadas', () => {
    expect(comoLlegar(contacto(FICHA))).toBe(FICHA)
    expect(mapaDeLaSede(contacto(FICHA))).toBe('https://www.google.com/maps?q=36.7120727,-4.4485608&z=18&output=embed')
  })

  it('sin enlace (o uno corto sin coordenadas): la búsqueda de siempre', () => {
    const busqueda = encodeURIComponent('Parroquia, Calle Mayor, 1, Málaga')
    expect(comoLlegar(contacto(null))).toBe(`https://www.google.com/maps/search/?api=1&query=${busqueda}`)
    expect(mapaDeLaSede(contacto(null))).toBe(`https://www.google.com/maps?q=${busqueda}&output=embed`)
    expect(mapaDeLaSede(contacto('https://maps.app.goo.gl/abc'))).toBe(`https://www.google.com/maps?q=${busqueda}&output=embed`)
  })
})
