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

// Un hueco de plantilla: lo que queda por rellenar, entre corchetes, en una
// sola línea y con alguna letra dentro («[lugar]», «[hora de la misa]»). La
// letra aparta el «[…]» de una cita recortada, que es escritura normal; el
// tope de largo, unos corchetes que se abren y no se cierran hasta lejos.
const HUECO = /\[[^[\]\n]{1,80}\]/gu
const CON_LETRA = /\p{L}/u

/** Los huecos que quedan en un texto, en su orden; [] si no queda ninguno. */
export function huecosEn(texto) {
  return (texto.match(HUECO) ?? []).filter((h) => CON_LETRA.test(h))
}

/**
 * Lo que se dice mientras quede alguno: «Queda 1 hueco por rellenar: [lugar].»
 * o «Quedan 3 huecos por rellenar: [qué], [cuándo] y [lugar].»; null si no
 * queda ninguno. La web lo enseña y la API lo devuelve al negarse a publicar.
 */
export function avisoDeHuecos(huecos) {
  if (huecos.length === 0) return null
  const distintos = [...new Set(huecos)]
  const lista = distintos.length === 1
    ? distintos[0]
    : `${distintos.slice(0, -1).join(', ')} y ${distintos[distintos.length - 1]}`
  return huecos.length === 1
    ? `Queda 1 hueco por rellenar: ${lista}.`
    : `Quedan ${huecos.length} huecos por rellenar: ${lista}.`
}
