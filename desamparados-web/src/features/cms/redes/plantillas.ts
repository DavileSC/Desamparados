import type { BorradoresDeRedes, DatosDeNoticia } from '../../../lib/api/noticias'
import type { PlantillaNoticia } from '../../../lib/api/plantillasNoticia'
import { avisoDeHuecos, huecosEn } from '../../../../../shared/redes.mjs'
import type { Red } from './borradores'

/** Dónde se elige una plantilla: cada pestaña trae solo lo suyo. */
export type PestanaDePlantilla = 'web' | Red

/** El texto de Instagram de la plantilla, con la etiqueta en la primera línea. */
export const textoDeInstagramDe = (p: Pick<PlantillaNoticia, 'etiqueta' | 'igTexto'>) =>
  [p.etiqueta.trim(), p.igTexto.trim()].filter(Boolean).join('\n\n')

/** El de X, con la etiqueta delante: «📆 AGENDA | …». */
export const textoDeXDe = (p: Pick<PlantillaNoticia, 'etiqueta' | 'xTexto'>) =>
  [p.etiqueta.trim(), p.xTexto.trim()].filter(Boolean).join(' | ')

type Ficha = Pick<DatosDeNoticia, 'titulo' | 'extracto' | 'contenido'> & BorradoresDeRedes

/** Si en esa pestaña ya hay algo escrito, que se perdería al elegir una plantilla. */
export function hayAlgoEscrito(ficha: Ficha, pestana: PestanaDePlantilla): boolean {
  if (pestana === 'web') return Boolean(ficha.titulo.trim() || ficha.extracto?.trim() || tieneTextoHtml(ficha.contenido))
  if (pestana === 'ig') return ficha.igTexto !== null || ficha.igHashtags.length > 0
  return ficha.xTexto !== null || ficha.xHashtags.length > 0
}

/**
 * Lo que cambia en la ficha al elegir la plantilla en una pestaña. En la de
 * la web, además, se marcan las redes que la plantilla lleva por defecto, si
 * su cuenta está conectada: sin ella no se podría mandar.
 */
export function cambiosDeLaPlantilla(
  p: PlantillaNoticia,
  pestana: PestanaDePlantilla,
  conectadas: Record<Red, boolean>,
): Partial<Ficha> {
  if (pestana === 'web') {
    return {
      titulo: p.webTitulo, extracto: p.webExtracto, contenido: p.webContenido,
      igActiva: p.igActiva && conectadas.ig, xActiva: p.xActiva && conectadas.x,
    }
  }
  if (pestana === 'ig') return { igTexto: textoDeInstagramDe(p), igHashtags: [...p.igHashtags] }
  return { xTexto: textoDeXDe(p), xHashtags: [...p.xHashtags] }
}

/** El texto de un HTML, con cada etiqueta partiendo la línea: un hueco no se forma con dos párrafos. */
export const textoDelHtml = (html: string) => html.replace(/<[^>]*>/g, '\n')

const tieneTextoHtml = (html: string) => textoDelHtml(html).trim() !== ''

/** Los huecos que quedan en lo que se ve en la web. Lo mismo mira la API al publicar. */
export const huecosDeLaWeb = (f: Pick<DatosDeNoticia, 'titulo' | 'extracto' | 'contenido'>) =>
  huecosEn([f.titulo, f.extracto ?? '', textoDelHtml(f.contenido)].join('\n'))

export const avisoDeHuecosDeLaWeb = (f: Pick<DatosDeNoticia, 'titulo' | 'extracto' | 'contenido'>) => avisoDeHuecos(huecosDeLaWeb(f))
