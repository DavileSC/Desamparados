import { type } from 'arktype';
import { idParam } from '../config/common.js';
import { EXTRACTO_MAXIMO } from './noticia.schema.js';
import { HASHTAG_VALIDO, HASHTAGS_MAXIMOS } from '../../../shared/redes.mjs';
import { LARGO_MAXIMO_PIE } from '../../../shared/instagram.mjs';

// Una plantilla lleva huecos («[lugar]») y puede quedarse a medias: aquí solo
// se corta lo que no cabe en su columna o no podría usarse nunca. Lo de cada
// red (largo, número de hashtags) se mira al mandar la noticia, ya rellena.
const sinAngulos = (maximo: number, que: string) =>
  type(`string <= ${maximo}`).matching(/^[^<>]*$/).describe(`${que} sin < ni >, de ${maximo} caracteres como mucho`);

const hashtags = type(type('string').matching(HASHTAG_VALIDO).describe('un hashtag con # y sin espacios ni signos'))
  .array().atMostLength(HASHTAGS_MAXIMOS);

export const plantillaNoticiaSchema = type({
  body: {
    nombre: sinAngulos(60, 'un nombre')
      .narrow((s, ctx) => s.trim().length > 0 || ctx.reject({ problem: 'no puede quedar vacío' })),
    etiqueta: sinAngulos(60, 'una etiqueta'),
    uso: sinAngulos(200, 'para qué sirve'),
    igActiva: 'boolean',
    xActiva: 'boolean',
    webTitulo: sinAngulos(191, 'un título'),
    webExtracto: type(`string <= ${EXTRACTO_MAXIMO}`).describe(`un extracto de ${EXTRACTO_MAXIMO} caracteres como mucho`),
    // El HTML se sanea en el servicio, como el de la noticia.
    webContenido: type('string <= 50000').describe('el texto de la noticia'),
    igTexto: type(`string <= ${LARGO_MAXIMO_PIE}`).describe(`un texto de ${LARGO_MAXIMO_PIE} caracteres como mucho`),
    igHashtags: hashtags,
    xTexto: type('string <= 1000').describe('un texto de 1000 caracteres como mucho'),
    xHashtags: hashtags,
  },
});

export const idPlantillaSchema = type({ params: { id: idParam } });

export const actualizarPlantillaNoticiaSchema = type({
  params: { id: idParam },
  body: plantillaNoticiaSchema.get('body'),
});

export type DatosDePlantillaNoticia = typeof plantillaNoticiaSchema.infer['body'];
