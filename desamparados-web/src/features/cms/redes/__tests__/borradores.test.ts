import { describe, it, expect } from 'vitest'
import { deInstagramAX, pieDeLaFicha, postDeLaFicha, problemaEnInstagram, textoDePublicar, type FichaParaRedes } from '../borradores'
import { borradoresNuevos } from '../borradores'
import { limpiarHashtag } from '../../../../../../shared/redes.mjs'

const ficha: FichaParaRedes = {
  titulo: 'Besamanos', extracto: 'El domingo.', imagenUrl: '/storage/public/a.webp',
  ...borradoresNuevos({ ig: true, x: true }),
}

describe('el botón de publicar', () => {
  it('dice adónde va, con «e» delante de Instagram', () => {
    expect(textoDePublicar([])).toBe('Publicar en la web')
    expect(textoDePublicar(['ig'])).toBe('Publicar en la web e Instagram')
    expect(textoDePublicar(['x'])).toBe('Publicar en la web y X')
    expect(textoDePublicar(['ig', 'x'])).toBe('Publicar en la web, Instagram y X')
  })
})

describe('lo que se manda', () => {
  it('el pie lleva los hashtags debajo, uno por línea', () => {
    expect(pieDeLaFicha({ ...ficha, igTexto: 'Texto', igHashtags: ['#Uno', '#Dos'] })).toBe('Texto\n\n#Uno\n#Dos')
  })

  it('el post de X lleva los hashtags en una línea y la dirección de la web pública al final', () => {
    expect(postDeLaFicha({ ...ficha, xHashtags: ['#Uno'] }, 'besamanos')).toMatch(/^Besamanos\n\n#Uno\n\nhttps:\/\/[^/]+\/noticias\/besamanos$/)
  })

  it('sin imagen ni cartel, Instagram no publica; con cartel, sí', () => {
    expect(problemaEnInstagram({ ...ficha, imagenUrl: '' }, undefined)).toMatch(/sin imagen/)
    expect(problemaEnInstagram({ ...ficha, imagenUrl: '', igImagenUrl: '/storage/public/c.webp' }, undefined)).toBeNull()
  })

  it('de Instagram a X: la etiqueta, « | » y el primer párrafo', () => {
    expect(deInstagramAX('📆 AGENDA\n\nBesamanos el domingo.\n\nOs esperamos.')).toBe('📆 AGENDA | Besamanos el domingo.')
    expect(deInstagramAX('Solo una línea')).toBe('Solo una línea')
    expect(deInstagramAX('')).toBe('')
  })

  it('un hashtag escrito a mano se limpia como en el servidor', () => {
    expect(limpiarHashtag(' ##Semana Santa! ')).toBe('#SemanaSanta')
    expect(limpiarHashtag('!!')).toBe('')
  })
})
