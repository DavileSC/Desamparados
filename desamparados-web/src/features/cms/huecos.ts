import { Extension } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as NodoPm } from '@tiptap/pm/model'
import { huecosEn } from '../../../../shared/redes.mjs'
import { MARCA, alfa } from '../../theme/marca'

/**
 * Cómo se ve un hueco de plantilla («[lugar]») mientras se escribe: en
 * dorado, con un borde de puntos, para que no se escape ninguno. El borde va
 * en `outline` y el aire en `box-shadow`: ni uno ni otro ocupan sitio, y en el
 * texto de las redes el hueco tiene que caer justo debajo de sus letras.
 */
export const estiloDeHueco = {
  color: 'inherit',
  backgroundColor: alfa(MARCA.acento, 0.2),
  outline: `1px dashed ${alfa(MARCA.acento, 0.8)}`,
  boxShadow: `0 0 0 2px ${alfa(MARCA.acento, 0.2)}`,
  borderRadius: '3px',
} as const

const CLAVE = new PluginKey('huecos')

function decoraciones(doc: NodoPm): DecorationSet {
  const lista: Decoration[] = []
  doc.descendants((nodo, pos) => {
    if (!nodo.isTextblock) return true
    // Por bloque y no por nodo de texto: un hueco con una palabra en negrita
    // dentro son dos nodos, y sigue siendo un hueco.
    const texto = nodo.textBetween(0, nodo.content.size, undefined, '￼')
    let desde = 0
    for (const hueco of huecosEn(texto)) {
      const i = texto.indexOf(hueco, desde)
      desde = i + hueco.length
      lista.push(Decoration.inline(pos + 1 + i, pos + 1 + desde, { class: 'hueco-de-plantilla' }))
    }
    return false
  })
  return DecorationSet.create(doc, lista)
}

/**
 * Pinta los huecos en el editor de la noticia. Es solo la vista: el HTML que
 * sale del editor no lleva ninguna marca, porque el saneado quitaría la clase.
 */
export const MarcarHuecos = Extension.create({
  name: 'marcarHuecos',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: CLAVE,
        state: {
          init: (_config, estado) => decoraciones(estado.doc),
          apply: (tr, anterior) => (tr.docChanged ? decoraciones(tr.doc) : anterior),
        },
        props: { decorations: (estado) => CLAVE.getState(estado) as DecorationSet },
      }),
    ]
  },
})
