import { Extension } from '@tiptap/react'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as NodoPm } from '@tiptap/pm/model'

export interface Coincidencia { desde: number; hasta: number }

interface EstadoBusqueda { termino: string; actual: number }

export const CLAVE_BUSQUEDA = new PluginKey<EstadoBusqueda>('buscar')

/** Para comparar: sin tildes ni mayúsculas, que nadie se acuerda de cómo escribió «Procesión». */
const plano = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/**
 * Dónde aparece el término. Por bloque de texto y no por nodo: «besamanos» con
 * la mitad en negrita son dos nodos y sigue siendo una coincidencia. Se compara
 * letra a letra sobre el texto original, y no buscando en el texto sin tildes:
 * quitar las tildes cambia las longitudes y las posiciones dejarían de casar.
 */
export function coincidencias(doc: NodoPm, termino: string): Coincidencia[] {
  const buscado = plano(termino)
  if (!buscado) return []
  const lista: Coincidencia[] = []
  doc.descendants((nodo, pos) => {
    if (!nodo.isTextblock) return true
    // Un carácter por posición: los nodos sin texto (un salto de línea) ocupan uno.
    const texto = nodo.textBetween(0, nodo.content.size, undefined, '\u0000')
    const letras = [...texto].map((c) => plano(c) || c)
    // Cada letra original ocupa sus unidades UTF-16 en el documento.
    const posiciones: number[] = []
    let p = pos + 1
    for (const c of texto) {
      posiciones.push(p)
      p += c.length
    }
    posiciones.push(p)
    const buscadas = [...buscado]
    for (let i = 0; i + buscadas.length <= letras.length; i++) {
      let casa = true
      for (let j = 0; j < buscadas.length && casa; j++) casa = letras[i + j] === buscadas[j]
      if (casa) {
        lista.push({ desde: posiciones[i], hasta: posiciones[i + buscadas.length] })
        i += buscadas.length - 1
      }
    }
    return false
  })
  return lista
}

export const estadoDeBusqueda = (estado: EditorState): EstadoBusqueda =>
  CLAVE_BUSQUEDA.getState(estado) ?? { termino: '', actual: 0 }

/**
 * Pinta las coincidencias de la búsqueda (y la actual, más fuerte). Solo la
 * vista: no toca el HTML. El término y cuál es la actual van en el estado del
 * plugin, para que deshacer y escribir los respeten.
 */
export const BuscarYReemplazar = Extension.create({
  name: 'buscarYReemplazar',
  addProseMirrorPlugins() {
    return [
      new Plugin<EstadoBusqueda>({
        key: CLAVE_BUSQUEDA,
        state: {
          init: () => ({ termino: '', actual: 0 }),
          apply: (tr, anterior) => {
            const nuevo = tr.getMeta(CLAVE_BUSQUEDA) as Partial<EstadoBusqueda> | undefined
            return nuevo ? { ...anterior, ...nuevo } : anterior
          },
        },
        props: {
          decorations: (estado) => {
            const { termino, actual } = estadoDeBusqueda(estado)
            const lista = coincidencias(estado.doc, termino)
            if (lista.length === 0) return DecorationSet.empty
            return DecorationSet.create(estado.doc, lista.map((c, i) =>
              Decoration.inline(c.desde, c.hasta, { class: i === actual % lista.length ? 'busqueda-actual' : 'busqueda' })))
          },
        },
      }),
    ]
  },
})
