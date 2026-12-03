/** Código de ONG de Bizum (5 cifras) o móvil español (9, empieza por 6 o 7): lo mismo que admite la API. */
export const BIZUM = /^(\d{5}|[67]\d{8})$/

/**
 * El número tal como se guarda: sin espacios, guiones ni puntos y sin el
 * prefijo de España. «+34 644 90 01 67» es como se copia de la agenda, pero en
 * la app del banco el Bizum se busca por los nueve dígitos.
 */
export const limpiarBizum = (texto: string) => texto.replace(/[\s.-]/g, '').replace(/^(?:\+|00)34(?=\d{9}$)/, '')

/** El número, si lo escrito es un Bizum válido una vez limpio; si no, null. */
export function bizumValido(texto: string | null | undefined): string | null {
  const limpio = limpiarBizum(texto ?? '')
  return BIZUM.test(limpio) ? limpio : null
}
