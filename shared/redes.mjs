// Lo común a Instagram y X en la ficha de la noticia: cómo se limpia un
// hashtag escrito a mano y cuál vale. Compartido porque la web lo limpia al
// pulsar Intro y la API lo vuelve a mirar al guardar. Sin dependencias.

/** Un hashtag tal como se guarda: # y letras, números o guion bajo, de cualquier alfabeto. */
export const HASHTAG_VALIDO = /^#[\p{L}\p{N}_]{1,100}$/u

/** Cuántos admite Instagram en un pie; X no tiene tope, pero con más de dos se lee peor. */
export const HASHTAGS_MAXIMOS = 30
export const HASHTAGS_RECOMENDADOS_X = 2

/**
 * «Semana Santa», «semana-santa!» o «##SemanaSanta» pasan a «#SemanaSanta»,
 * «#semanasanta» y «#SemanaSanta»: se quitan los # de delante, los espacios y
 * los signos, y se pone uno. Las mayúsculas se respetan, porque en un hashtag
 * largo son lo que lo hace legible. '' si no queda nada.
 */
export function limpiarHashtag(texto) {
  const limpio = texto.trim().replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 100)
  return limpio ? `#${limpio}` : ''
}
