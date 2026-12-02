import { Node, mergeAttributes } from '@tiptap/react'
import { ReactNodeViewRenderer } from '@tiptap/react'
import type { DOMOutputSpec } from '@tiptap/pm/model'
import { VistaFotoConPie, VistaVideo } from './VistasDeNodos'

/** El pie, solo si hay: un `<figcaption>` vacío se vería como un hueco debajo de la foto. */
const conPie = (pie: string): DOMOutputSpec[] => (pie.trim() ? [['figcaption', {}, pie.trim()]] : [])

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fotoConPie: { ponerFotoConPie: (datos: { src: string; alt: string; pie: string }) => ReturnType }
    videoEnNoticia: { ponerVideo: (datos: { url: string; portada: string; alt: string; pie: string }) => ReturnType }
  }
}

/**
 * Una foto con su pie: `<figure><img><figcaption>`. Es un bloque entero (no se
 * escribe dentro): el pie se edita en su propia casilla, debajo de la foto, y
 * así no se puede meter un título o una lista dentro del pie por accidente.
 */
export const FotoConPie = Node.create({
  name: 'fotoConPie',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: '' }, alt: { default: '' }, pie: { default: '' } }
  },
  parseHTML() {
    return [{
      tag: 'figure',
      getAttrs: (el) => {
        if (el.hasAttribute('data-video')) return false
        const foto = el.querySelector('img')
        if (!foto?.getAttribute('src')) return false
        return { src: foto.getAttribute('src'), alt: foto.getAttribute('alt') ?? '', pie: el.querySelector('figcaption')?.textContent ?? '' }
      },
    }]
  },
  renderHTML({ node }) {
    return ['figure', {}, ['img', { src: node.attrs.src, alt: node.attrs.alt }], ...conPie(node.attrs.pie as string)]
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaFotoConPie)
  },
  addCommands() {
    return { ponerFotoConPie: (datos) => ({ commands }) => commands.insertContent({ type: this.name, attrs: datos }) }
  },
})

/**
 * Un vídeo de YouTube o Vimeo, o un clip subido: `<figure data-video>` con la
 * portada en su `img` y el pie en `figcaption`. No lleva iframe: el HTML
 * guardado no carga nada de fuera, y la web pone el reproductor en su sitio
 * (`components/HtmlConVideos.tsx`). El servidor vuelve a mirar la dirección.
 */
export const VideoEnNoticia = Node.create({
  name: 'videoEnNoticia',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { url: { default: '' }, portada: { default: '' }, alt: { default: '' }, pie: { default: '' } }
  },
  parseHTML() {
    return [{
      tag: 'figure[data-video]',
      // Antes que la foto con pie, que también es una `figure`.
      priority: 60,
      getAttrs: (el) => {
        const portada = el.querySelector('img')
        return {
          url: el.getAttribute('data-video'),
          portada: portada?.getAttribute('src') ?? '',
          alt: portada?.getAttribute('alt') ?? '',
          pie: el.querySelector('figcaption')?.textContent ?? '',
        }
      },
    }]
  },
  renderHTML({ node }) {
    const { url, portada, alt, pie } = node.attrs as { url: string; portada: string; alt: string; pie: string }
    const foto: DOMOutputSpec[] = portada ? [['img', { src: portada, alt }]] : []
    return ['figure', mergeAttributes({ 'data-video': url }), ...foto, ...conPie(pie)]
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaVideo)
  },
  addCommands() {
    return { ponerVideo: (datos) => ({ commands }) => commands.insertContent({ type: this.name, attrs: datos }) }
  },
})
