import { type } from 'arktype';
import { email, password, textoRequerido, textoOpcional, telefono, codigoPostal, iban, tipoDocumento, numeroDocumento, comprobarDocumento } from '../config/common';

// =================================================================
//  1. ESQUEMAS BASE REUTILIZABLES
// =================================================================

const diaNacimiento = type("string")
    .matching(/^\d{4}-\d{2}-\d{2}$/)
    .describe("una fecha de nacimiento válida (YYYY-MM-DD)");

const diaBautismo = type("string")
    .matching(/^\d{4}-\d{2}-\d{2}$/)
    .describe("una fecha de bautismo válida (YYYY-MM-DD)");

/**
 * El bautismo de cualquiera que se apunta. Nada es obligatorio (03-12-2026):
 * quien no tiene los datos a mano no se queda sin enviar, y Secretaría los
 * pide al revisar. Que la fecha no sea anterior al nacimiento ni futura lo
 * mira el servicio, que sabe qué día es hoy.
 */
export const bautismo = {
    "fechaBautismo?": diaBautismo,
    "lugarBautismo?": textoOpcional,
    "parroquiaBautismo?": textoOpcional,
} as const;

export const sexo = type("'HOMBRE' | 'MUJER'");
export const estadoCivil = type("'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO'");

/** El domicilio de otro adulto que no vive con quien lo apunta. */
const domicilioSchema = type({
    direccion: textoRequerido,
    poblacion: textoRequerido,
    codigoPostal: codigoPostal,
    "provincia?": textoOpcional,
    "comunidadAutonoma?": textoOpcional,
    "pais?": textoOpcional,
});

/**
 * Quien manda la solicitud y abre la cuenta, se haga hermano o solo apunte a
 * menores. `fechaNacimiento` va aquí y no en `titular` desde el 03-12-2026:
 * también el tutor que no se hace hermano tiene que ser mayor de edad. (Las
 * altas retenidas de antes la traen en `titular`; se leen sin pasar por aquí:
 * ver `RegisterDto`.)
 *
 * Dos permisos de imagen: el suyo (`autorizaImagen`) y el que da como tutor
 * por los menores que apunta (`autorizaImagenMenores`). Sin el segundo, el
 * primero vale para los dos, como en las webs de antes.
 */
const usuarioSchema = type({
    email: email,
    password: password,
    "tipoDocumento?": tipoDocumento,
    dni: numeroDocumento,
    nombre: textoRequerido,
    apellidos: textoRequerido,
    // Por separado, si el formulario los manda así: mandan sobre `apellidos`.
    "primerApellido?": textoRequerido,
    "segundoApellido?": textoOpcional,
    fechaNacimiento: diaNacimiento,
    telefono: telefono,
    direccion: textoRequerido,
    poblacion: textoRequerido,
    codigoPostal: codigoPostal,
    "provincia?": textoOpcional,
    "comunidadAutonoma?": textoOpcional,
    "pais?": textoOpcional,
    "boletin?": "boolean",
    "autorizaImagen?": "boolean",
    "autorizaImagenMenores?": "boolean",
    // La política se acepta en el formulario; la API lo exige también, que
    // aceptarla es lo que permite tratar los datos.
    aceptarPolitica: "true",
}).pipe((o, ctx) => comprobarDocumento(o, ctx));

// =================================================================
//  2. REGISTRO: UNA FORMA PARA LOS TRES CAMINOS
// =================================================================

/**
 * La ficha propia de quien se hace hermano. Sexo y estado civil son
 * obligatorios; el bautismo no (ver `bautismo`). Su nacimiento, en `usuario`.
 */
export const titularSchema = type({
    sexo: sexo,
    estadoCivil: estadoCivil,
    ...bautismo,
});

/**
 * Cómo se paga la cuota (anual). Domiciliada, con el IBAN y quién es el
 * titular de la cuenta; o en Secretaría, sin datos bancarios. Que la
 * domiciliación traiga su IBAN, y el nombre del titular cuando no es quien
 * se apunta, lo comprueba el servicio: aquí son todos opcionales.
 */
export const pagoSchema = type({
    forma: "'DOMICILIACION' | 'EFECTIVO'",
    "iban?": iban,
    "titularidad?": "'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA'",
    "titularCuenta?": textoOpcional
});

/**
 * Un menor a cargo del adulto que se registra. El documento y el correo son
 * opcionales **a propósito**: un niño de siete años no tiene ninguno de los
 * dos, pero uno de quince ya suele tener ambos, y obligar a dejarlos en blanco
 * dejaría fuera a media adolescencia. La edad no se comprueba aquí sino en el
 * servicio (`comprobarEsMenor`), que es quien sabe qué día es hoy.
 *
 * El parentesco es obligatorio desde el 03-12-2026: un tío, un abuelo o un
 * padrino pueden ser su tutor, y Secretaría pide con ello la autorización de
 * los padres.
 */
export const menorSchema = type({
    nombre: textoRequerido,
    "apellidos?": textoOpcional,  // Sin ellos se heredan los del adulto: ver registro.service
    "primerApellido?": textoRequerido,
    "segundoApellido?": textoOpcional,
    "tipoDocumento?": tipoDocumento,
    "dni?": numeroDocumento,
    "email?": email,
    parentesco: "'HIJO' | 'SOBRINO' | 'NIETO' | 'AHIJADO' | 'OTRO'",
    fechaNacimiento: diaNacimiento,
    ...bautismo,
}).pipe((o, ctx) => comprobarDocumento(o, ctx));

/**
 * Lo que solo puede poner el propio adulto: su contraseña y lo que acepta.
 * Viene si estaba delante y rellenó su pantalla; si no («no está ahora»), le
 * llega la invitación para hacerlo él.
 */
export const accesoAdultoSchema = type({
    password: password,
    aceptarPolitica: "true",
    "boletin?": "boolean",
    "autorizaImagen?": "boolean",
});

/**
 * Otro adulto de la familia apuntado en la misma solicitud. Tendrá su propia
 * cuenta (una por persona), así que trae su correo, que no puede ser el de
 * quien lo apunta, y su documento, que el de un adulto no es opcional. Que
 * sea mayor de edad lo comprueba el servicio.
 *
 * Sin `telefono` ni `domicilio`, los de quien lo apunta (viven juntos).
 */
export const adultoSchema = type({
    nombre: textoRequerido,
    primerApellido: textoRequerido,
    "segundoApellido?": textoOpcional,
    "tipoDocumento?": tipoDocumento,
    dni: numeroDocumento,
    email: email,
    parentesco: "'CONYUGE' | 'PAREJA' | 'HIJO' | 'PADRE' | 'HERMANO' | 'OTRO'",
    fechaNacimiento: diaNacimiento,
    sexo: sexo,
    estadoCivil: estadoCivil,
    "telefono?": telefono,
    "domicilio?": domicilioSchema,
    ...bautismo,
    "acceso?": accesoAdultoSchema,
}).pipe((o, ctx) => comprobarDocumento(o, ctx));

/** Los adultos que caben en un alta, además de quien la manda. */
export const MAXIMO_ADULTOS_POR_ALTA = 6;

/**
 * Tantos menores como caben en un alta. El tope existe para que un solo envío
 * no pueda sembrar fichas sin límite; ocho es más de lo que ninguna familia
 * apunta de una vez.
 */
export const MAXIMO_MENORES_POR_ALTA = 8;

/**
 * Los tres caminos del alta, sin discriminador artificial: lo que se pide
 * describe a quién se está apuntando.
 *
 *  - Solo `titular`             → un adulto que se hace hermano.
 *  - `titular` y `menores`      → y que además apunta a menores a su cargo.
 *  - Solo `menores`             → un adulto que NO se hace hermano y solo
 *                                 apunta a menores: su cuenta es la de quien
 *                                 los gestiona.
 *
 * Y en cualquiera de ellos, `adultos`: otros adultos de la familia, cada uno
 * con su cuenta.
 *
 * Que venga al menos uno de los dos lo comprueba el servicio, junto al resto de
 * reglas que necesitan mirar la base de datos o el calendario. Las fotos y las
 * partidas de bautismo de cada persona llegan como ficheros (ver
 * `alta-documentos.middleware`), nunca en este cuerpo.
 */
export const registerSchema = type({
    body: {
        usuario: usuarioSchema,
        "titular?": titularSchema,
        // Opcional solo para las webs de antes de pedirlo: sin él, en Secretaría.
        "pago?": pagoSchema,
        "menores?": menorSchema.array().moreThanLength(0).atMostLength(MAXIMO_MENORES_POR_ALTA),
        "adultos?": adultoSchema.array().moreThanLength(0).atMostLength(MAXIMO_ADULTOS_POR_ALTA),
        // El campo trampa para robots. Se admite y se ignora: quien lo rellena
        // recibe la misma respuesta que una persona, pero no se le crea nada.
        // Con tope de longitud para que no sirva de cubo donde volcar texto.
        "comentarioAdicional?": "string <= 200",
        // «Ya soy hermano» del acceso: quien se registra dice que ya figura en
        // el censo. Es lo que dice él, no algo comprobado; solo orienta a Secretaría.
        "diceQueYaEsHermano?": "boolean"
    }
});

/**
 * Pedir volver tras una baja. Van los dos datos porque con el DNI solo, el
 * formulario serviría para saber quién está en el censo: el correo no se
 * comprueba contra nada, pero deja constancia de quién dice ser y hace que
 * probar DNI sueltos no tenga ningún premio (la respuesta es siempre la misma).
 */
export const reactivacionSchema = type({
    body: type({
        "tipoDocumento?": tipoDocumento,
        dni: numeroDocumento,
        email: email
    }).pipe((o, ctx) => comprobarDocumento(o, ctx))
});

// =================================================================
//  3. ESQUEMAS DE LOGIN Y 2FA
// =================================================================

export const loginSchema = type({
    body: {
        email: email,
        password: type("string >= 1"), // Aquí no limitamos máximo para no dar pistas, solo que no esté vacío
        "recordarme?": "boolean",
        "contexto?": "'cms' | 'hermanos'"
    }
});

// El cuerpo entero es opcional: un POST /logout sin nada cierra las dos áreas.
export const logoutSchema = type({
    "body?": type({ "area?": "'cms' | 'hermanos'" }).or("undefined")
});

// Esquema para validar los 6 dígitos del TOTP
const totpTokenSchema = type("string").matching(/^[0-9]{6}$/).describe("un código numérico de 6 dígitos");

// Acepta el TOTP (123456) o un código de respaldo (AB2C-DEF4-GH56). También en
// minúsculas, sin guiones o con espacios: el servicio lo normaliza
// (normalizarCodigo2FA) antes de comparar.
const codigo2FASchema = type("string")
    .matching(/^\s*(?:[0-9]{3}\s?[0-9]{3}|[A-Z2-9]{4}[-\s]?[A-Z2-9]{4}[-\s]?[A-Z2-9]{4})\s*$/i)
    .describe("un código TOTP de 6 dígitos o un código de respaldo");

// El usuario ya no viaja en el cuerpo: sale de la cookie del primer factor.
export const verify2FASchema = type({
    body: {
        token2fa: codigo2FASchema
    }
});

export const enable2FASchema = type({
    body: {
        token2fa: totpTokenSchema
    }
});

export const disable2FASchema = type({
    body: {
        token2fa: codigo2FASchema
    }
});

// =================================================================
//  4. ESQUEMAS DE RECUPERACIÓN DE CONTRASEÑA
// =================================================================

export const requestPasswordResetSchema = type({
    body: {
        email: email, // Reutilizamos tu validador base
        // Desde qué acceso se pide: el enlace del correo vuelve a ese mismo.
        "contexto?": "'cms' | 'hermanos'"
    }
});

// =================================================================
//  5. RGPD: BORRADO DE LA PROPIA CUENTA
// =================================================================
// Exige la contraseña actual como confirmación de identidad.
/**
 * Cambiar la contraseña con la sesión abierta. La nueva, con las mismas reglas
 * que el enlace de recuperación; la actual solo tiene que venir (y no pasar
 * del tope de bcrypt, que corta en 72 bytes y no merece más).
 */
export const cambiarContrasenaSchema = type({
    body: {
        actual: type("1 <= string <= 128").describe("tu contraseña actual"),
        nueva: password
    }
});

export const deleteAccountSchema = type({
    body: {
        password: type("string >= 1").describe("tu contraseña actual")
    }
});
