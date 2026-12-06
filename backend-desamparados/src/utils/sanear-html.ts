import sanitizeHtml from 'sanitize-html';
import { aRutaPropia, esImagenPropia, esVideoPropio } from './rutas-propias.js';
import { normalizarVideo } from '../domain/video-galeria.js';

/**
 * Saneado del HTML que se escribe en el CMS (noticias y páginas). Es la defensa
 * principal contra XSS almacenado; la del navegador (desamparados-web,
 * `lib/limpiarHtml.ts`) es la segunda barrera y aplica estas mismas reglas de
 * imágenes y enlaces: si se cambia una, hay que cambiar la otra.
 *
 * Antes se usaban los valores por defecto de sanitize-html, que dejan pasar:
 *  - `<img src="https://tracker…">`: una imagen externa en una noticia avisa a
 *    un tercero de cada visita (IP y navegador de quien la lee);
 *  - `href="//otro-dominio"`: relativo al protocolo, se salta la lista de
 *    esquemas y parece un enlace interno;
 *  - `target="_blank"` sin `rel`: la página abierta puede redirigir la nuestra
 *    con `window.opener` (tabnabbing).
 */

/**
 * Las etiquetas y los atributos, IGUALES a los de la web (`ETIQUETAS_PERMITIDAS`
 * y `ATRIBUTOS_PERMITIDOS` en desamparados-web/src/lib/limpiarHtml.ts): con
 * listas distintas, lo que el servidor guarda la web lo pintaba de otra manera
 * (las celdas combinadas y los `title` se perdían aquí y no allí).
 * `test/contenido-cms.test.ts` lee el fichero de la web y avisa si se separan.
 */
export const ETIQUETAS_CMS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'div', 'span',
  'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'small',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'blockquote', 'pre', 'code',
  'a', 'img', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'col', 'colgroup',
];

export const ATRIBUTOS_CMS: Record<string, string[]> = {
  '*': ['title'],
  a: ['href', 'target', 'rel'],
  img: ['src', 'alt'],
  // Un vídeo dentro de una noticia: la `figure` lleva la dirección, la `img` de
  // dentro su portada y el `figcaption` el pie. La web cambia esa `figure` por
  // el reproductor, que no carga nada de fuera hasta que se pulsa.
  figure: ['data-video'],
  td: ['colspan', 'rowspan'],
  th: ['colspan', 'rowspan'],
};

const OPCIONES_CONTENIDO: sanitizeHtml.IOptions = {
  allowedTags: ETIQUETAS_CMS,
  allowedAttributes: ATRIBUTOS_CMS,
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  // Una imagen solo puede ser una ruta del propio sitio: ningún esquema.
  allowedSchemesByTag: { img: [] },
  allowProtocolRelative: false,
  transformTags: {
    // Una URL absoluta a una imagen nuestra («Copiar dirección de imagen», o lo
    // que guardaban versiones antiguas del CMS) pasa a ruta relativa ANTES de
    // filtrar. Si no, la <img> se quitaba al guardar y su fichero, sin nadie
    // que lo mencionara, se borraba del disco (ver utils/rutas-propias.ts).
    img: (tagName, attribs) => (attribs.src
      ? { tagName, attribs: { ...attribs, src: aRutaPropia(attribs.src, esImagenPropia) } }
      : { tagName, attribs }),
    // Con `target` siempre abre pestaña nueva y siempre sin acceso a esta. El
    // `rel` que traiga el editor se descarta para que no pueda deshacerlo
    // (`rel="opener"`).
    a: (tagName, attribs) => {
      const { target, rel: _rel, ...resto } = attribs;
      return target
        ? { tagName, attribs: { ...resto, target: '_blank', rel: 'noopener noreferrer' } }
        : { tagName, attribs: resto };
    },
    // La dirección del vídeo acaba en el `src` de un iframe o de un <video>:
    // solo YouTube o Vimeo, ya en su forma sin cookies, o un MP4 subido aquí.
    // Lo que no sea eso se quita y queda una foto con pie, que no hace daño.
    figure: (tagName, attribs) => {
      const { 'data-video': video, ...resto } = attribs;
      if (video === undefined) return { tagName, attribs: resto };
      const propio = aRutaPropia(video, esVideoPropio);
      const valido = esVideoPropio(propio) ? propio : normalizarVideo(video);
      return { tagName, attribs: valido ? { ...resto, 'data-video': valido } : resto };
    },
  },
  // Una <img> sin una ruta propia válida se quita entera: sin `src` no pinta nada.
  exclusiveFilter: (frame) => frame.tag === 'img' && !esImagenPropia(frame.attribs.src ?? ''),
};

export function sanearContenidoCms(contenido: string): string {
  return sanitizeHtml(contenido, OPCIONES_CONTENIDO);
}

/**
 * Deshace el escapado de sanitize-html. Solo aparecen estas cinco: el
 * analizador ya decodifica el resto (`&nbsp;`, `&eacute;`…) al leer el texto.
 * `&amp;` va la última para no decodificar dos veces «&amp;lt;».
 */
function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#x0*27;/gi, "'")
    .replace(/&amp;/g, '&');
}

/**
 * El extracto de una noticia es texto plano: la web lo pinta como texto, no
 * como HTML. Saneado con sanitize-html a secas, «Cultos & Misa» se guardaba
 * como «Cultos &amp; Misa» y así se veía en la portada.
 *
 * Se quitan las etiquetas, se decodifican las entidades y se descartan los
 * ángulos que queden (de un «&lt;script&gt;» escrito a mano): un extracto no
 * los necesita, y así el valor guardado sigue siendo inofensivo aunque algún día
 * se pinte como HTML por descuido.
 *
 * Es idempotente: pasarlo dos veces da lo mismo. Por eso se aplica también al
 * leer, para arreglar los extractos guardados antes con `&amp;`.
 */
export function extractoPlano(extracto: string): string {
  const sinEtiquetas = sanitizeHtml(extracto, { allowedTags: [], allowedAttributes: {} });
  return decodificarEntidades(sinEtiquetas).replace(/[<>]/g, '');
}

/**
 * Deja los bloques de una página en la forma en que se van a guardar, antes de
 * validarlos. Hace dos cosas:
 *
 * 1. **Sanea el HTML** de los bloques de texto. `ContenidoService.guardar` hace
 *    un `upsert` del documento entero tal y como llega, así que sin esto el
 *    HTML del CMS se almacenaba literal: un `<script>` o una `<img>` de un
 *    tercero metidos con un PUT a mano se guardaban, y la única barrera era el
 *    saneado del navegador (`lib/limpiarHtml.ts`), contra la regla de que todo
 *    se valida en el servidor. La imagen externa, además, se pintaba en el
 *    propio CMS al abrir la página a editar: la IP de quien edita viajaba al
 *    tercero.
 * 2. **Normaliza la dirección de los vídeos** de los bloques de galería a su
 *    forma de incrustación sin cookies (`domain/video-galeria.ts`). El CMS pide
 *    «pega la dirección de YouTube o Vimeo», que es la de la barra del
 *    navegador; nadie escribe a mano una `-nocookie/embed`. Una dirección que
 *    no sea de esos dos sitios se deja tal cual y la rechaza el esquema, que es
 *    quien sabe decir por qué.
 *
 * Todo esto va ANTES del esquema, no después, por dos razones: así el `narrow`
 * que exige un cuerpo no vacío juzga lo que de verdad se va a guardar —un
 * bloque que solo llevase un `<script>` queda en blanco al sanearlo y tiene que
 * dar 400 en vez de guardarse vacío—, y así el comentario de
 * `bloques.schema.ts` («el HTML ya viene saneado», «el vídeo ya viene
 * normalizado») pasa a ser cierto.
 *
 * Y no puede hacerse con un `.pipe()` de arktype dentro del esquema de cada
 * bloque, que es como lo hace la página de la Sagrada Titular:
 * `paginaDeBloquesSchema` valida cada bloque dentro de un `.narrow()` y
 * descarta la salida, así que lo que se guardaría sería el valor crudo.
 *
 * Tolera cualquier forma: lo que no sea un documento con una lista de bloques
 * sale igual que entró, y de rechazarlo se encarga el esquema.
 */
export function sanearBloques(datos: unknown): unknown {
  if (typeof datos !== 'object' || datos === null) return datos;
  const bloques = (datos as { bloques?: unknown }).bloques;
  if (!Array.isArray(bloques)) return datos;
  return { ...datos, bloques: bloques.map(sanearBloque) };
}

function sanearBloque(bloque: unknown): unknown {
  if (typeof bloque !== 'object' || bloque === null) return bloque;
  const { tipo, html, medios, url } = bloque as { tipo?: unknown; html?: unknown; medios?: unknown; url?: unknown };

  // La foto con texto, el dibujo y las notas al margen llevan el mismo HTML con formato que el bloque de texto.
  // También el texto al lado del «papel» del bloque de datos, que es opcional.
  if ((tipo === 'texto' || tipo === 'fotoTexto' || tipo === 'dibujo' || tipo === 'notasAlMargen' || tipo === 'datos') && typeof html === 'string') {
    return { ...bloque, html: sanearContenidoCms(html) };
  }
  if (tipo === 'galeria' && Array.isArray(medios)) {
    return { ...bloque, medios: medios.map(normalizarMedio) };
  }
  // El vídeo suelto, como uno de la galería: la dirección que se pega del navegador.
  if (tipo === 'video' && typeof url === 'string') {
    return { ...bloque, url: normalizarVideo(url) ?? url };
  }
  return bloque;
}

/** Solo toca la dirección de los vídeos; una foto sale igual que entró. */
function normalizarMedio(medio: unknown): unknown {
  if (typeof medio !== 'object' || medio === null) return medio;
  const { tipo, url } = medio as { tipo?: unknown; url?: unknown };
  if (tipo !== 'video' || typeof url !== 'string') return medio;
  return { ...medio, url: normalizarVideo(url) ?? url };
}
