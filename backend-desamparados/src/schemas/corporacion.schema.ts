import { type } from 'arktype';
import { nifValido, normalizarNif } from '../domain/nif.js';
import { esEnlaceDeGoogleMaps, MAX_ENLACE_DE_MAPA } from '../../../shared/mapa-de-google.mjs';

// Vacío es «pendiente»: se guarda null y la web y los correos omiten el dato
// en vez de inventarlo. Por eso todos admiten null.
const texto = (max: number) => type('string').pipe((v) => v.trim()).to(`string <= ${max}`).pipe((v) => v || null).or('null');
const correo = type('string').pipe((v) => v.trim())
  .narrow((v, ctx) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || ctx.mustBe('un correo como secretaria@ejemplo.es'))
  .to('string <= 254').pipe((v) => v || null).or('null');
const enlace = type('string').pipe((v) => v.trim())
  .narrow((v, ctx) => v === '' || /^https:\/\/\S+$/.test(v) || ctx.mustBe('una dirección que empiece por https://'))
  .to('string <= 300').pipe((v) => v || null).or('null');

// La ficha de Google Maps de la sede: la regla de qué host vale vive en shared/
// porque la repite el validador del fichero de la instalación.
const enlaceDeMapa = type('string').pipe((v) => v.trim())
  .narrow((v, ctx) => v === '' || esEnlaceDeGoogleMaps(v) || ctx.mustBe('un enlace https de Google Maps (la dirección de la ficha del sitio)'))
  .to(`string <= ${MAX_ENLACE_DE_MAPA}`).pipe((v) => v || null).or('null');

// El teléfono se guarda sin el prefijo de España: la web lo antepone en los
// datos estructurados («+34 952…») y, escrito con él, salía dos veces. Uno de
// fuera conserva su «+» y la web lo deja como está. Solo cifras, espacios,
// guiones, puntos y paréntesis, con entre 6 y 15 cifras.
const PREFIJO_ESPANA = /^(?:\+|00)\s*34[\s.-]*/;
const telefono = type('string').pipe((v) => v.trim().replace(PREFIJO_ESPANA, ''))
  .narrow((v, ctx) => {
    if (v === '') return true;
    const cifras = v.replace(/\D/g, '').length;
    return (/^\+?[\d\s().-]+$/.test(v) && cifras >= 6 && cifras <= 15)
      || ctx.mustBe('un teléfono con sus cifras (y si acaso espacios, guiones o puntos), como 952 123 456');
  })
  .to('string <= 30').pipe((v) => v || null).or('null');

const obligatorio = (max: number) => type('string').pipe((v) => v.trim()).to(`0 < string <= ${max}`);
const enlaceObligatorio = type('string').pipe((v) => v.trim())
  .narrow((v, ctx) => /^https:\/\/\S+$/.test(v) || ctx.mustBe('una dirección que empiece por https://'))
  .to('string <= 300');

/** Como mucho seis en el pie: más, y dejan de ser «de interés» para ser una lista. */
export const MAX_ENLACES_DE_INTERES = 6;

/** Sistema → Datos de la corporación: todo de una vez, como lo enseña la pantalla. */
export const corporacionSchema = type({
  body: {
    secretaria: { horario: texto(120), telefono, email: correo },
    sede: { nombre: texto(120), calle: texto(160), codigoPostal: texto(10), localidad: texto(80), 'mapa?': enlaceDeMapa },
    redes: { facebook: enlace, instagram: enlace, x: enlace, tiktok: enlace, youtube: enlace },
    privacidad: { emailDerechos: correo },
    "enlaces?": type({ texto: obligatorio(60), url: enlaceObligatorio }).array().atMostLength(MAX_ENLACES_DE_INTERES),
  },
});

// La identidad, con las reglas del fichero de la instalación
// (shared/datos-entidad.mjs): lo obligatorio no puede ir vacío, y lo pendiente
// (denominación, domicilio, normas) vacío es null y su apartado no sale.
// Con su letra o dígito de control: un NIF mal escrito saldría publicado en el
// aviso legal y, por el Modelo 182, en lo que se presenta a Hacienda.
const nif = type('string').pipe((v) => normalizarNif(v.trim()))
  .narrow((v, ctx) => v === '' || nifValido(v) || ctx.mustBe('un NIF válido: revisa la letra o la cifra de control'))
  .pipe((v) => v || null).or('null');
const color = type('string').pipe((v) => v.trim().toLowerCase())
  .narrow((v, ctx) => v === '' || /^#[0-9a-f]{6}$/.test(v) || ctx.mustBe('un color #rrggbb, como #6e1822'))
  .pipe((v) => v || null).or('null');

/** Sistema → Datos de la corporación → Identidad y marca: el nombre y los colores. Las imágenes van una a una. */
export const identidadSchema = type({
  body: {
    identidad: {
      nombre: obligatorio(160),
      nombreCorto: obligatorio(40),
      tipo: obligatorio(60),
      tipoCorto: obligatorio(40),
      articulo: "'el' | 'la' | 'los' | 'las'",
      titulares: obligatorio(160).array().atLeastLength(1).atMostLength(6),
      localidad: obligatorio(80),
      descripcion: obligatorio(300),
      denominacion: texto(240),
      domicilio: texto(200),
      normas: type({ titulo: obligatorio(160), url: enlaceObligatorio }).or('null'),
      nif,
      inscripcion: texto(300),
    },
    colores: { colorPrincipal: color, colorAcento: color },
  },
});

/** Qué imagen se sube o se quita: los iconos no, salen del escudo sobre oscuro. */
export const imagenDeMarcaSchema = type({
  params: { clave: "'escudoSobreOscuro' | 'escudoSobreClaro' | 'escudoDestacado' | 'rotulo' | 'compartir' | 'correoCabecera'" },
});

/** El asistente de primer arranque: por qué paso va, qué se ha saltado y si se acaba. */
export const asistenteSchema = type({
  body: {
    paso: '0 <= number.integer <= 6',
    saltados: "('escudo' | 'colores' | 'contacto' | 'legales' | 'secciones')[] <= 5",
    terminar: 'boolean',
  },
});
