import { describe, it, expect } from 'vitest'
import type { PlantillaNoticia } from '../../../../lib/api/plantillasNoticia'
import { avisoDeHuecosDeLaWeb, cambiosDeLaPlantilla, hayAlgoEscrito, textoDeInstagramDe, textoDeXDe } from '../plantillas'
import { borradoresNuevos } from '../borradores'

const agenda: PlantillaNoticia = {
  id: 1, nombre: 'Agenda', etiqueta: '📆 AGENDA', uso: '', orden: 1, igActiva: true, xActiva: true,
  webTitulo: '[Acto]', webExtracto: '', webContenido: '<p>[Lugar]</p>', igTexto: '[Qué].', igHashtags: ['#Uno'], xTexto: '[Qué].', xHashtags: [],
}
const vacia = { titulo: '', extracto: '', contenido: '', ...borradoresNuevos({ ig: false, x: false }) }

describe('las plantillas en la ficha', () => {
  it('la etiqueta va en la primera línea de Instagram y delante de « | » en X; sin ella, el texto solo', () => {
    expect(textoDeInstagramDe(agenda)).toBe('📆 AGENDA\n\n[Qué].')
    expect(textoDeXDe(agenda)).toBe('📆 AGENDA | [Qué].')
    expect(textoDeXDe({ ...agenda, etiqueta: '  ' })).toBe('[Qué].')
  })

  it('pregunta solo si en esa pestaña hay algo escrito', () => {
    expect(hayAlgoEscrito(vacia, 'web')).toBe(false)
    // Un párrafo vacío del editor no es nada escrito.
    expect(hayAlgoEscrito({ ...vacia, contenido: '<p></p>' }, 'web')).toBe(false)
    expect(hayAlgoEscrito({ ...vacia, extracto: 'algo' }, 'web')).toBe(true)
    expect(hayAlgoEscrito(vacia, 'ig')).toBe(false)
    expect(hayAlgoEscrito({ ...vacia, igHashtags: ['#Uno'] }, 'ig')).toBe(true)
    expect(hayAlgoEscrito({ ...vacia, xTexto: '' }, 'x')).toBe(true)
  })

  it('en la web marca las redes de la plantilla, pero solo con la cuenta conectada', () => {
    expect(cambiosDeLaPlantilla(agenda, 'web', { ig: true, x: false })).toEqual({
      titulo: '[Acto]', extracto: '', contenido: '<p>[Lugar]</p>', igActiva: true, xActiva: false,
    })
    expect(cambiosDeLaPlantilla(agenda, 'ig', { ig: true, x: true })).toEqual({ igTexto: '📆 AGENDA\n\n[Qué].', igHashtags: ['#Uno'] })
  })

  it('los huecos de la web se cuentan en el texto, no en el HTML', () => {
    expect(avisoDeHuecosDeLaWeb({ titulo: 'T', extracto: '', contenido: '<p><a href="/x">[enlace]</a></p>' })).toBe('Queda 1 hueco por rellenar: [enlace].')
    expect(avisoDeHuecosDeLaWeb({ titulo: 'T', extracto: '', contenido: '<p>a [b</p><p>c]</p>' })).toBeNull()
  })
})
