/**
 * Lo que se pega desde Word, Google Docs o un correo trae letra, tamaño,
 * colores y márgenes en `style`, clases de Office y comentarios condicionales.
 * El editor ya descarta casi todo al leerlo, pero no todo: Tiptap lee la
 * negrita de un `style="font-weight:700"`, y Word marca así trozos que no se
 * ven en negrita. Se quita antes de que llegue al editor y se queda lo que se
 * escribió: párrafos, títulos, listas, negritas y cursivas de verdad, enlaces.
 */
export function pegarLimpio(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')

  doc.querySelectorAll('style, meta, link, script, title, xml, o\\:p').forEach((nodo) => nodo.remove())

  // Google Docs envuelve todo lo copiado en un <b style="font-weight:normal">:
  // sin esto, todo lo pegado salía en negrita al quitarle el estilo.
  doc.querySelectorAll('b[id^="docs-internal-guid"]').forEach((envoltorio) => envoltorio.replaceWith(...envoltorio.childNodes))

  // Los comentarios (los `<!--[if gte mso 9]>` de Word) no se ven, pero el
  // editor los pasaría como texto en algún navegador.
  const recorrido = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT)
  const comentarios: Node[] = []
  while (recorrido.nextNode()) comentarios.push(recorrido.currentNode)
  comentarios.forEach((c) => c.parentNode?.removeChild(c))

  doc.body.querySelectorAll('*').forEach((el) => {
    el.removeAttribute('style')
    el.removeAttribute('class')
    el.removeAttribute('id')
    el.removeAttribute('lang')
    el.removeAttribute('align')
  })
  // `<font>` y los `<span>` sin nada se deshacen: solo traían el estilo.
  doc.body.querySelectorAll('font, span').forEach((el) => el.replaceWith(...el.childNodes))

  return doc.body.innerHTML
}
