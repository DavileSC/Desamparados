/**
 * Orden natural del ropero: lo comparten el listado del CMS, la mesa de
 * procesión y la ventana «Añadir varias». En SQL el número y la talla son
 * texto, y «M-10» va antes que «M-2» y «3XL» antes que «L»: por eso se ordena
 * en código.
 */
export const ORDEN_DE_TALLAS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL'];

/** Sin talla, primero; una talla que no está en la lista, después de las conocidas. */
export function rangoDeTalla(talla: string): number {
  if (talla === '') return -1;
  const i = ORDEN_DE_TALLAS.indexOf(talla);
  return i === -1 ? ORDEN_DE_TALLAS.length : i;
}

/** De menor a mayor; las desconocidas detrás, por orden alfabético. */
export function compararTallas(a: string, b: string): number {
  return rangoDeTalla(a) - rangoDeTalla(b) || a.localeCompare(b);
}

/** Orden natural de los números de prenda: talla (de menor a mayor) y luego el número como número: «M-2» antes que «M-10». */
export function compararNumerosDePrenda(a: string, b: string): number {
  const trocear = (numero: string) => {
    const partes = /^(?:([A-Z0-9]*?)-)?(\d+)(.*)$/.exec(numero);
    if (!partes) return { talla: numero, cifras: Number.MAX_SAFE_INTEGER, resto: '' };
    return { talla: partes[1] ?? '', cifras: Number(partes[2]), resto: partes[3] };
  };
  const [x, y] = [trocear(a), trocear(b)];
  return compararTallas(x.talla, y.talla)
    || x.cifras - y.cifras
    || x.resto.localeCompare(y.resto);
}
