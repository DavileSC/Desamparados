/**
 * Lo que se manda a Instagram y X de una noticia, compuesto con lo que se
 * preparó y guardó en su ficha. Sin red ni base de datos.
 *
 * Se compone aquí y no se recibe del CMS: lo que sale en las redes es lo
 * guardado, lo mismo que se ve al volver a abrir la ficha. Las reglas de cada
 * pieza (el texto propuesto, cómo van los hashtags) son las de shared/, que la
 * ficha usa para la vista previa.
 */
import type { Prisma } from '@prisma/client';
import { HASHTAG_VALIDO, avisoDeHuecos, huecosEn } from '../../../shared/redes.mjs';
import { PROPORCION_DEL_RECORTE, RECORTE_POR_DEFECTO, pieConHashtags, pieDeInstagram, type RecorteInstagram } from '../../../shared/instagram.mjs';
import { textoDeX } from '../../../shared/x.mjs';
import { identidad } from './datos-entidad.js';

export { HASHTAG_VALIDO, HASHTAGS_MAXIMOS, limpiarHashtag, huecosEn, avisoDeHuecos } from '../../../shared/redes.mjs';

/**
 * Los huecos de plantilla («[lugar]») que quedan en lo que se ve de la noticia
 * en la web, dichos para quien la escribe; null si no queda ninguno. Del HTML
 * solo cuenta el texto: cada etiqueta parte la línea, para que un hueco no se
 * forme con trozos de dos párrafos.
 */
export function huecosDeLaWeb({ titulo, extracto, contenido }: { titulo: string; extracto: string | null; contenido: string }): string | null {
  const texto = [titulo, extracto ?? '', contenido.replace(/<[^>]*>/g, '\n')].join('\n');
  return avisoDeHuecos(huecosEn(texto));
}

/**
 * Los hashtags guardados en una columna JSON. Lo que no sea una lista de
 * hashtags válidos (una fila tocada a mano) se descarta en vez de mandarse.
 */
export function hashtagsGuardados(valor: Prisma.JsonValue | null): string[] {
  return Array.isArray(valor) ? valor.filter((h): h is string => typeof h === 'string' && HASHTAG_VALIDO.test(h)) : [];
}

/**
 * La de la web pública, no la de donde se está: desde la web de pruebas, que
 * pide contraseña, el post llevaría a una puerta cerrada.
 */
export const direccionDeLaNoticia = (slug: string) => `https://${identidad.dominio}/noticias/${slug}`;

interface NoticiaParaInstagram {
  titulo: string
  extracto: string | null
  igTexto: string | null
  igHashtags: Prisma.JsonValue | null
}

/** El pie: lo escrito o, si nadie lo tocó, el propuesto; y los hashtags debajo. */
export function pieDeLaNoticia(noticia: NoticiaParaInstagram): string {
  return pieConHashtags(noticia.igTexto ?? pieDeInstagram(noticia), hashtagsGuardados(noticia.igHashtags));
}

interface NoticiaParaX {
  titulo: string
  slug: string
  xTexto: string | null
  xHashtags: Prisma.JsonValue | null
}

/** El post: lo escrito o, si nadie lo tocó, el título; los hashtags y el enlace. */
export function postDeLaNoticia(noticia: NoticiaParaX): string {
  return textoDeX({
    texto: noticia.xTexto ?? noticia.titulo,
    hashtags: hashtagsGuardados(noticia.xHashtags),
    direccion: direccionDeLaNoticia(noticia.slug),
  });
}

/** La proporción del recorte guardado; uno que no se conoce, el de por defecto. */
export function proporcionDelRecorte(recorte: string | null): number {
  return PROPORCION_DEL_RECORTE[(recorte ?? RECORTE_POR_DEFECTO) as RecorteInstagram] ?? PROPORCION_DEL_RECORTE[RECORTE_POR_DEFECTO];
}
