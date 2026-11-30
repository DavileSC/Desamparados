/**
 * Lo que hay entre el borde de la caja y donde empieza el contenido. Se baja
 * por los envoltorios de un solo hijo que ocupan todo el ancho (la caja del
 * esqueleto, un marco) hasta dar con la columna que el bloque centra; se para
 * pronto, para no acabar midiendo un párrafo. Si el contenido se sale por los
 * lados (una foto de lado a lado), no hay sangría.
 */
export function sangriaDelContenido(caja: HTMLElement): number {
  const marco = caja.getBoundingClientRect()
  let el = caja.firstElementChild
  for (let nivel = 0; el && nivel < 3; nivel++) {
    const r = el.getBoundingClientRect()
    const llena = Math.abs(r.left - marco.left) < 1 && Math.abs(r.width - marco.width) < 1
    if (!llena || el.children.length !== 1) break
    el = el.firstElementChild
  }
  if (!el) return 0
  let izquierda = el.getBoundingClientRect().left - marco.left
  // Una columna a todo el ancho que centra sus piezas (las tarjetas, con pocas
  // en la fila): manda la primera pieza, la que está más a la izquierda.
  if (Math.abs(izquierda) < 1 && el.children.length > 0) {
    izquierda = Math.min(...[...el.children].map((hijo) => hijo.getBoundingClientRect().left - marco.left))
  }
  return izquierda > 0 && izquierda < marco.width / 2 ? Math.round(izquierda) : 0
}
