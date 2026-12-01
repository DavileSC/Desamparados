/**
 * Las reglas de Instagram para publicar una noticia, sin red ni base de datos.
 *
 * Instagram rechaza lo que no cumple y no lo arregla: una foto más alargada de
 * 4:5 o más apaisada de 1,91:1 vuelve con un error, y un pie de más de 2200
 * caracteres o con más de 30 etiquetas, también. Mejor ajustarlo aquí y que
 * el CMS lo enseñe antes de mandar.
 */

// El pie y las proporciones viven en shared/: la web los usa al escribirlo.
export {
  LARGO_MAXIMO_PIE, ETIQUETAS_MAXIMAS, MENCIONES_MAXIMAS, PROPORCION_MINIMA, PROPORCION_MAXIMA, PROPORCION_DEL_RECORTE,
  RECORTE_POR_DEFECTO, pieDeInstagram, pieConHashtags, problemaDelPie,
} from '../../../shared/instagram.mjs';

/** Lo que Instagram guarda de ancho; más es mandar bytes que tira. */
export const ANCHO_INSTAGRAM = 1440;

const UN_DIA = 24 * 60 * 60 * 1000;
/**
 * Cada cuánto se renueva el token. Dura 60 días desde la última renovación,
 * así que con renovarlo cada semana le sobran siete semanas de margen para que
 * un fallo (Instagram caído, el servidor apagado unos días) no lo deje morir.
 */
export const RENOVAR_CADA = 7 * UN_DIA;
/** Lo que dura un token de larga duración de Instagram. */
export const DURACION_TOKEN = 60 * UN_DIA;

export interface Recorte { left: number; top: number; width: number; height: number }

/**
 * El trozo de la foto con la proporción elegida en la ficha (4:5, 1:1 o
 * 1,91:1), con el punto de encuadre lo más cerca posible del centro, como lo
 * enseña la vista previa con `object-position`. Recortar y no rellenar con un
 * color: con bandas se ve como una captura mal hecha.
 *
 * `foco`, de 0 a 100 en cada eje (el encuadre de la foto de la noticia); sin
 * él, el centro.
 */
export function recorteParaInstagram(ancho: number, alto: number, proporcion: number, foco: { x: number; y: number } = { x: 50, y: 50 }): Recorte {
  if (ancho / alto > proporcion) {
    const nuevoAncho = Math.min(ancho, Math.round(alto * proporcion));
    return { left: desde(ancho, nuevoAncho, foco.x), top: 0, width: nuevoAncho, height: alto };
  }
  const nuevoAlto = Math.min(alto, Math.round(ancho / proporcion));
  return { left: 0, top: desde(alto, nuevoAlto, foco.y), width: ancho, height: nuevoAlto };
}

/** Dónde empieza el trozo: el sobrante se reparte como `object-position` (0 %, pegado al principio; 100 %, al final). */
function desde(total: number, trozo: number, porcentaje: number): number {
  return Math.round(((total - trozo) * Math.min(100, Math.max(0, porcentaje))) / 100);
}

/**
 * Si el token es de la puerta de Facebook (`EA…`, usuario del sistema) y no
 * de la de Instagram (`IG…`). Los de Facebook no caducan ni se renuevan.
 */
export function esTokenDeFacebook(token: string): boolean {
  return !token.startsWith('IG');
}

/** Si toca renovar el token: hace una semana o más de la última vez. */
export function tocaRenovar(renovadoEl: Date, ahora: Date = new Date()): boolean {
  return ahora.getTime() - renovadoEl.getTime() >= RENOVAR_CADA;
}
