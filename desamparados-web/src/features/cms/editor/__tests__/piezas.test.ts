import { describe, it, expect } from 'vitest'
import { Schema } from '@tiptap/pm/model'
import { pegarLimpio } from '../pegarLimpio'
import { coincidencias } from '../buscar'

describe('pegarLimpio', () => {
  it('quita los estilos de Word y se queda con lo escrito', () => {
    const word = '<!--[if gte mso 9]><xml></xml><![endif]--><style>p{}</style><p class="MsoNormal" style="font-family:Calibri"><span style="font-weight:700">Hola</span> <b>mundo</b><o:p></o:p></p>'
    expect(pegarLimpio(word)).toBe('<p>Hola <b>mundo</b></p>')
  })

  it('deshace el <b> que envuelve todo lo copiado de Google Docs', () => {
    const docs = '<b id="docs-internal-guid-123" style="font-weight:normal"><p><span style="font-weight:700">Negrita</span> normal</p></b>'
    expect(pegarLimpio(docs)).toBe('<p>Negrita normal</p>')
  })
})

describe('coincidencias de la búsqueda', () => {
  const esquema = new Schema({
    nodes: { doc: { content: 'block+' }, paragraph: { group: 'block', content: 'text*' }, text: {} },
    marks: { strong: {} },
  })
  const doc = esquema.node('doc', null, [
    esquema.node('paragraph', null, [esquema.text('La Procesión y la '), esquema.text('proce', [esquema.mark('strong')]), esquema.text('sion')]),
  ])

  it('sin tildes ni mayúsculas, y aunque la palabra cambie de formato a mitad', () => {
    const lista = coincidencias(doc, 'procesion')
    expect(lista).toHaveLength(2)
    expect(lista.map((c) => doc.textBetween(c.desde, c.hasta))).toEqual(['Procesión', 'procesion'])
  })

  it('nada que buscar, nada encontrado', () => {
    expect(coincidencias(doc, '')).toEqual([])
  })
})
