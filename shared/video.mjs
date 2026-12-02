// Vídeos de YouTube y Vimeo: de la dirección que se pega del navegador a la de
// incrustación sin cookies. Compartido porque el servidor la normaliza al
// guardar (galerías, bloque de vídeo y vídeos dentro de una noticia) y el
// editor de la noticia avisa en el momento si un enlace no vale, en vez de que
// el vídeo desaparezca al guardar. Sin dependencias.
//
// Por qué una lista cerrada y no una URL libre: el valor acaba en el `src` de un
// iframe de la web pública. Con dirección libre, quien edite el CMS podría
// incrustar cualquier página, y eso es tanto como dejarle meter contenido ajeno
// dentro del sitio.
//
// Y por qué `youtube-nocookie` y `dnt=1`: la forma normal de YouTube deja
// cookies de terceros en cuanto el marco se carga, sin que el visitante haya
// pulsado nada. La web además no carga el marco hasta que se le da al play.

/** Identificador de YouTube: 11 caracteres de su alfabeto, ni uno más. */
const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/

/** Los de Vimeo son numéricos. */
const ID_VIMEO = /^\d{6,12}$/

const DOMINIOS_YOUTUBE = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com',
  'youtube-nocookie.com', 'www.youtube-nocookie.com',
  'youtu.be', 'www.youtu.be',
])

const DOMINIOS_VIMEO = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'])

/**
 * La forma ya normalizada, y solo esa: lo que la web acepta en un iframe sin
 * volver a pasar por `normalizarVideo`.
 */
export const VIDEO_INCRUSTADO = /^https:\/\/(?:www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}|player\.vimeo\.com\/video\/\d{6,12}\?dnt=1)$/

/**
 * La dirección de incrustación, o `null` si no es un vídeo que aceptemos.
 *
 * El dominio se compara contra una lista exacta y no con `includes`: con
 * `includes`, «youtube.com.sitio-malo.test» habría pasado por bueno.
 */
export function normalizarVideo(url) {
  let analizada
  try {
    analizada = new URL(url.trim())
  } catch {
    return null
  }

  if (analizada.protocol !== 'https:') return null

  const host = analizada.hostname.toLowerCase()
  const partes = analizada.pathname.split('/').filter(Boolean)

  if (DOMINIOS_YOUTUBE.has(host)) {
    // youtu.be/ID · youtube.com/embed/ID · youtube.com/shorts/ID · watch?v=ID
    const id = host.endsWith('youtu.be')
      ? partes[0]
      : (partes[0] === 'embed' || partes[0] === 'shorts' || partes[0] === 'v')
        ? partes[1]
        : analizada.searchParams.get('v') ?? undefined
    return id && ID_YOUTUBE.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null
  }

  if (DOMINIOS_VIMEO.has(host)) {
    // vimeo.com/ID · player.vimeo.com/video/ID
    const id = partes[0] === 'video' ? partes[1] : partes[0]
    return id && ID_VIMEO.test(id) ? `https://player.vimeo.com/video/${id}?dnt=1` : null
  }

  return null
}

/** «YouTube» o «Vimeo», para rotular el vídeo; null si no es de ninguno. */
export function sitioDelVideo(url) {
  const normalizada = normalizarVideo(url)
  if (!normalizada) return null
  return normalizada.includes('vimeo') ? 'Vimeo' : 'YouTube'
}
