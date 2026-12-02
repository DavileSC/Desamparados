import type { Editor } from '@tiptap/react'

/**
 * Si no hay nada escrito: un solo párrafo sin nada dentro, que es lo que deja
 * ProseMirror al borrarlo todo. No vale `editor.isEmpty`: mira solo el texto,
 * y un cuerpo que fuese una tabla sin rellenar, una foto o un vídeo contaba
 * como vacío y se mandaba en blanco.
 */
export function estaVacio(editor: Editor): boolean {
  const { doc } = editor.state
  return doc.childCount === 1 && doc.firstChild!.type.name === 'paragraph' && doc.firstChild!.content.size === 0
}
