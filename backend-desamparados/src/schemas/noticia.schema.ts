import { type } from 'arktype';
import topes from '../../../shared/topes-contenido.json' with { type: 'json' };
import { textoRequerido } from '../config/common';
import { rutaImagenPublica } from './portada.schema';
import { aRutaPropia, esImagenPropia } from '../utils/rutas-propias';
import { HASHTAG_VALIDO, HASHTAGS_MAXIMOS } from '../../../shared/redes.mjs';

// El contenido del CMS viene de un editor WYSIWYG: aceptamos HTML.
// La defensa contra XSS NO es este schema, sino el saneado de HTML del servicio
// (que elimina <script>, event handlers, etc. y conserva el formato legítimo).
const contenidoHtml = type("string > 0").describe("el contenido HTML de la noticia");

// La foto es la ruta que devuelve la subida del CMS, con la misma regla que las
// fotos de la portada: nada de URLs externas (rastrean a quien lee) ni de
// esquemas raros. La cadena vacía (o null) es «sin foto»: es lo que manda el
// CMS al pulsar «Quitar foto». Una URL absoluta a una foto nuestra
// (`https://…/storage/public/<hex>.jpg`) se guarda como ruta relativa.
export const imagenOpcional = type('string | null')
    .pipe((valor: string | null) => (valor === null ? null : aRutaPropia(valor, esImagenPropia)), rutaImagenPublica.or("'' | null"));

// Al editar, la foto no se valida aquí sino en el servicio, contra lo que ya
// estaba guardado (utils/rutas-propias.ts, `rutaAlEditar`): el formulario reenvía
// la ficha entera, y una foto guardada antes de esta validación no debe impedir
// guardar el resto. Solo se normalizan las URL absolutas propias.
export const imagenAlEditar = type('string | null')
    .pipe((valor: string | null) => (valor === null ? null : aRutaPropia(valor, esImagenPropia)));

// El tope del extracto es el de su columna (VARCHAR(300)), y el CMS lo lee del
// mismo sitio: sin él, uno más largo llegaba a la base y salía como un 400
// genérico de «texto demasiado largo».
export const EXTRACTO_MAXIMO = topes.extractoNoticia;
const extracto = type(`string <= ${EXTRACTO_MAXIMO}`)
    .describe(`un extracto de ${EXTRACTO_MAXIMO} caracteres como mucho`);

// El punto de encuadre de la foto, en cada eje de 0 a 100; null vuelve al centro.
const coordenadaDeEncuadre = type("0 <= number.integer <= 100 | null")
    .describe("un punto de encuadre entre 0 y 100");

// Lo preparado para Instagram y X en la ficha. Aquí solo se corta lo que no
// puede ser de ningún modo: un texto a medias, con huecos o largo de más, se
// guarda igual, porque es un borrador. Lo que cada red rechazaría se mira al
// mandarlo (problemaDelPie, problemaDelTextoX), con su mensaje.
const textoDeRed = type('string <= 5000 | null');
const hashtags = type(type('string').matching(HASHTAG_VALIDO).describe('un hashtag con # y sin espacios ni signos'))
    .array().atMostLength(HASHTAGS_MAXIMOS);
const recorte = type("'vertical' | 'cuadrada' | 'apaisada' | null").describe('el recorte de la foto en Instagram');

const borradoresDeRedes = {
    "igActiva?": "boolean",
    "igTexto?": textoDeRed,
    "igHashtags?": hashtags,
    "igRecorte?": recorte,
    "xActiva?": "boolean",
    "xTexto?": textoDeRed,
    "xHashtags?": hashtags,
    "xConImagen?": "boolean",
} as const;

// Esquema para crear (titulo y contenido obligatorios)
export const crearNoticiaSchema = type({
    body: {
        titulo: textoRequerido,
        contenido: contenidoHtml,
        "extracto?": extracto,
        "imagenUrl?": imagenOpcional,
        "encuadreX?": coordenadaDeEncuadre,
        "encuadreY?": coordenadaDeEncuadre,
        "visible?": "boolean",
        "fecha?": type("string").matching(/^\d{4}-\d{2}-\d{2}/), // Fecha ISO
        "slug?": type("string").matching(/^[a-z0-9-]+$/), // Solo letras minúsculas, números y guiones
        ...borradoresDeRedes,
        // El cartel para las redes, con la misma regla que la foto.
        "igImagenUrl?": imagenOpcional,
    }
});

// Esquema para actualizar (todo opcional)
export const actualizarNoticiaSchema = type({
    body: {
        "titulo?": textoRequerido,
        "contenido?": contenidoHtml,
        "extracto?": extracto,
        "imagenUrl?": imagenAlEditar,
        "encuadreX?": coordenadaDeEncuadre,
        "encuadreY?": coordenadaDeEncuadre,
        "visible?": "boolean",
        // La destacada de la portada. Solo al editar: se destaca algo que ya
        // existe y está publicado, no se crea destacado.
        "fijada?": "boolean",
        "fecha?": type("string").matching(/^\d{4}-\d{2}-\d{2}/),
        "slug?": type("string").matching(/^[a-z0-9-]+$/),
        ...borradoresDeRedes,
        // Como la foto: se valida en el servicio contra el guardado.
        "igImagenUrl?": imagenAlEditar,
    }
});

// Los apartados del listado del CMS. «Incompletas» son las que salen cojas en la
// web (sin foto o sin extracto), estén publicadas o no.
const ESTADOS_NOTICIA = ['publicadas', 'borradores', 'incompletas'] as const;
export type EstadoNoticia = (typeof ESTADOS_NOTICIA)[number];

// Listado del CMS: búsqueda por palabras, apartado y página.
export const archivoCmsQuerySchema = type({
    query: {
        "q?": "string <= 100",
        "estado?": "'publicadas' | 'borradores' | 'incompletas'",
        "page?": type("string").matching(/^[1-9]\d*$/),
        "limit?": type("string").matching(/^[1-9]\d*$/)
    }
});

// Validar parámetros de la URL
export const slugParamSchema = type({
    params: {
        slug: type("string").matching(/^[a-z0-9-]+$/)
    }
});
