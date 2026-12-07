import { type } from 'arktype';
import { IMAGEN_PROPIA } from '../utils/rutas-propias.js';

export const MAX_IMAGENES_PORTADA = 12;

// Solo rutas relativas del propio sitio: lo que devuelve la subida del CMS
// (`/storage/public/…`, con o sin subcarpeta) o una imagen estática de la web
// (`/images/…`). Nada de URLs externas ni de esquemas como `javascript:`: la
// ruta acaba en el `src` de una <img> de la portada.
export const rutaImagenPublica = type('string')
  .matching(IMAGEN_PROPIA)
  .describe('una ruta de imagen del propio sitio (/storage/public/… o /images/…)');

// Es el texto alternativo de la foto: sin etiquetas.
const descripcionImagen = type('string <= 200')
  .matching(/^[^<>]*$/)
  .describe('una descripción sin caracteres especiales (<, >)');

// El punto de la foto que queda a la vista en una pantalla, de 0 a 100 en cada
// eje. Siempre los dos: una pantalla se ajusta entera o se deja como estaba.
const punto = type({ x: '0 <= number.integer <= 100', y: '0 <= number.integer <= 100' });

export const guardarImagenesPortadaSchema = type({
  body: {
    imagenes: type({
      url: rutaImagenPublica,
      'descripcion?': descripcionImagen,
      'encuadres?': { 'pc?': punto, 'tableta?': punto, 'movil?': punto },
    })
      .array()
      .atMostLength(MAX_IMAGENES_PORTADA),
  },
});
