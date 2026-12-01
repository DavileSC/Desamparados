import type { BorradoresDeRedes, NoticiaDeLaApi } from '../../../lib/api/noticias'
import type { EstadoInstagram } from '../../../lib/api/instagram'
import type { EstadoX } from '../../../lib/api/x'
import { site } from '../../../config/site'
import { RECORTE_POR_DEFECTO, pieConHashtags, pieDeInstagram, problemaDelPie } from '../../../../../shared/instagram.mjs'
import { problemaDelTextoX, textoDeX } from '../../../../../shared/x.mjs'

/** Las dos redes de la ficha, con las claves de sus campos (`ig…`, `x…`). */
export type Red = 'ig' | 'x'
export const REDES: readonly Red[] = ['ig', 'x']
export const NOMBRE_DE_LA_RED: Record<Red, string> = { ig: 'Instagram', x: 'X' }

/** Lo que la ficha necesita de la noticia para componer lo de las redes. */
export interface FichaParaRedes extends BorradoresDeRedes {
  titulo: string
  extracto?: string
  imagenUrl?: string
}

/** Los borradores tal como vienen del servidor, con lo que falte puesto. */
export function borradoresDe(noticia: NoticiaDeLaApi): BorradoresDeRedes {
  return {
    igActiva: noticia.igActiva ?? false,
    igTexto: noticia.igTexto ?? null,
    igHashtags: noticia.igHashtags ?? [],
    igRecorte: noticia.igRecorte ?? RECORTE_POR_DEFECTO,
    igImagenUrl: noticia.igImagenUrl ?? '',
    xActiva: noticia.xActiva ?? false,
    xTexto: noticia.xTexto ?? null,
    xHashtags: noticia.xHashtags ?? [],
    xConImagen: noticia.xConImagen ?? true,
  }
}

/** Los de una noticia nueva: cada red marcada si tiene la cuenta conectada. */
export function borradoresNuevos(conectadas: Record<Red, boolean>): BorradoresDeRedes {
  return {
    igActiva: conectadas.ig, igTexto: null, igHashtags: [], igRecorte: RECORTE_POR_DEFECTO, igImagenUrl: '',
    xActiva: conectadas.x, xTexto: null, xHashtags: [], xConImagen: true,
  }
}

/** El texto de Instagram que se ve en la pestaña: el escrito o, sin tocar, el propuesto. */
export const textoDeInstagram = (f: FichaParaRedes) => f.igTexto ?? pieDeInstagram({ titulo: f.titulo, extracto: f.extracto })

/** El de X: el escrito o, sin tocar, el título. */
export const textoDeLaPestanaX = (f: FichaParaRedes) => f.xTexto ?? f.titulo.trim()

/** El pie tal como se manda, con los hashtags debajo. Lo mismo compone el servidor. */
export const pieDeLaFicha = (f: FichaParaRedes) => pieConHashtags(textoDeInstagram(f), f.igHashtags)

/**
 * De lo de Instagram, lo que cabe en X: la primera línea (la etiqueta), « | »
 * y el primer párrafo. «📆 AGENDA | Este domingo, besamanos…».
 */
export function deInstagramAX(textoInstagram: string): string {
  const lineas = textoInstagram.split('\n').map((l) => l.trim()).filter(Boolean)
  return lineas.length > 1 ? `${lineas[0]} | ${lineas[1]}` : (lineas[0] ?? '')
}

/**
 * La de la web pública, no la de donde se está: desde la web de pruebas, que
 * pide contraseña, el post llevaría a una puerta cerrada. En una noticia que
 * aún no tiene dirección, una de muestra: X la cuenta igual (23).
 */
export const direccionPublica = (slug: string | undefined) => `${site.url}/noticias/${slug || 'nueva'}`

/** El post tal como se manda. Lo mismo compone el servidor. */
export const postDeLaFicha = (f: FichaParaRedes, slug: string | undefined) =>
  textoDeX({ texto: textoDeLaPestanaX(f), hashtags: f.xHashtags, direccion: direccionPublica(slug) })

/** La imagen que va a las redes: el cartel, si lo hay, o la foto de la noticia. */
export const imagenParaRedes = (f: FichaParaRedes) => f.igImagenUrl || f.imagenUrl || ''

/**
 * Por qué no se puede mandar a Instagram lo que hay en la ficha; null si se
 * puede. Lo mismo que mira el servidor, dicho antes de pulsar.
 */
export function problemaEnInstagram(f: FichaParaRedes, cuenta: EstadoInstagram | undefined): string | null {
  if (cuenta && !cuenta.conectada) return 'No hay ninguna cuenta de Instagram conectada: conéctala o desmárcala.'
  if (!imagenParaRedes(f)) return 'Instagram no publica sin imagen: pon una foto a la noticia o sube un cartel.'
  return problemaDelPie(pieDeLaFicha(f))
}

export function problemaEnX(f: FichaParaRedes, slug: string | undefined, cuenta: EstadoX | undefined): string | null {
  if (cuenta && !cuenta.conectada) return 'No hay ninguna cuenta de X conectada: conéctala o desmárcala.'
  if (f.xConImagen && !imagenParaRedes(f)) return 'La noticia no tiene imagen: quita «Con la imagen».'
  return problemaDelTextoX(postDeLaFicha(f, slug))
}

/**
 * El botón de arriba dice adónde va: «Publicar en la web», «… en la web e
 * Instagram», «… en la web y X», «… en la web, Instagram y X».
 */
export function textoDePublicar(redes: readonly Red[]): string {
  const destinos = ['la web', ...redes.map((r) => NOMBRE_DE_LA_RED[r])]
  if (destinos.length === 1) return 'Publicar en la web'
  const ultimo = destinos[destinos.length - 1]
  // «y» pasa a «e» delante de un sonido /i/: «la web e Instagram».
  const y = /^h?i/i.test(ultimo) ? 'e' : 'y'
  return `Publicar en ${destinos.slice(0, -1).join(', ')} ${y} ${ultimo}`
}

/** Cuántos hay de cada cosa en el texto, para el pie del editor. */
export const hashtagsEnTexto = (texto: string) => texto.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0
