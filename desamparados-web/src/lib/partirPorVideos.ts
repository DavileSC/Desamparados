export type Trozo =
  | { tipo: 'html'; html: string }
  | { tipo: 'video'; url: string; portada: string; titulo: string; pie: string }

/**
 * Parte el HTML de una noticia en trozos de texto y vídeos. Solo mira el primer
 * nivel: es donde los deja el editor, y un vídeo metido en otra etiqueta
 * (HTML pegado a mano) se queda como su foto con pie, que no rompe nada.
 */
export function partirPorVideos(html: string): Trozo[] {
  const plantilla = document.createElement('template')
  plantilla.innerHTML = html
  const trozos: Trozo[] = []
  let suelto = document.createElement('div')

  const cerrarSuelto = () => {
    if (suelto.childNodes.length > 0) trozos.push({ tipo: 'html', html: suelto.innerHTML })
    suelto = document.createElement('div')
  }

  for (const nodo of [...plantilla.content.childNodes]) {
    if (nodo instanceof HTMLElement && nodo.tagName === 'FIGURE' && nodo.dataset.video) {
      cerrarSuelto()
      const foto = nodo.querySelector('img')
      const pie = nodo.querySelector('figcaption')?.textContent?.trim() ?? ''
      trozos.push({
        tipo: 'video',
        url: nodo.dataset.video,
        portada: foto?.getAttribute('src') ?? '',
        // El botón se nombra por lo que se ve: la descripción de la portada o, si no, el pie.
        titulo: foto?.getAttribute('alt')?.trim() || pie || 'vídeo de la noticia',
        pie,
      })
    } else {
      suelto.appendChild(nodo)
    }
  }
  cerrarSuelto()
  return trozos
}
