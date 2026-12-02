/**
 * Vídeos de la galería, del bloque de vídeo y de las noticias: solo YouTube y
 * Vimeo, y siempre guardados ya como la dirección de incrustación sin cookies.
 *
 * La regla vive en `shared/video.mjs` porque el editor de la noticia la usa
 * también, para avisar en el momento de un enlace que no vale. Por qué se
 * normaliza al guardar y no al pintar: así la web solo tiene que poner el valor
 * en el iframe, sin repetir unas reglas de seguridad que ya aplicó el servidor.
 */
export { normalizarVideo, VIDEO_INCRUSTADO } from '../../../shared/video.mjs';
