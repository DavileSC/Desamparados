import { type } from 'arktype';
import { idParam, tipoDocumento, numeroDocumento, comprobarDocumento, documentoEn, textoRequerido, textoOpcional, telefono, email, iban, password, ordenQuery, codigoPostal } from '../config/common';
import { ORDENES_CENSO } from '../domain/ordenacion.js';
import { pagoSchema, titularSchema } from './auth.schema';

// ==========================================
// PIEZAS REUTILIZABLES (No exportadas directamente)
// ==========================================

// La ropa nueva (talla, nº de túnica, nº de capirote o faraona): texto corto que
// puede vaciarse. Los «antiguos» no están aquí a propósito: solo los carga la
// importación del censo.
export const ropaNuevaSchema = {
    "tallaNueva?": type("string <= 40").matching(/^[^<>]*$/).or("null"),
    "tunicaNueva?": type("string <= 40").matching(/^[^<>]*$/).or("null"),
    "tocadoNuevo?": type("string <= 40").matching(/^[^<>]*$/).or("null"),
} as const;

// Datos comunes para procesionar (Privilegio Cofrade)
const datosProcesionSchema = type({
    "tieneTunicaPropia?": "boolean",
    "tunica?": "string",
    "alturaHombro?": "number",
    "puesto?": "string",
    ...ropaNuevaSchema
});

const diaOpcional = type("string").matching(/^\d{4}-\d{2}-\d{2}$/).describe("una fecha AAAA-MM-DD").or("null");
const opcional = textoOpcional.or("null");

// El cuerpo base para actualizar una ficha, común al hermano y a Secretaría.
// `null` vacía un dato opcional.
//
// `apellidos` juntos se sigue admitiendo por los clientes de antes; los
// formularios nuevos mandan los dos por separado y el servidor los compone.
// Sin `<>`, como todo texto libre: se enseñan en el CMS y en los correos.
//
// La dirección, la población y el código postal admiten aquí el blanco porque
// Secretaría guarda fichas del censo antiguo que no los tienen (el formulario
// del CMS los manda vacíos). El hermano no: ver `updateProfileSchema`.
const baseUpdateBody = type({
    "nombre?": textoRequerido,
    "apellidos?": textoOpcional,
    "primerApellido?": textoRequerido,
    "segundoApellido?": opcional,
    "fechaNacimiento?": type("string").matching(/^\d{4}-\d{2}-\d{2}$/),
    "tipoDocumento?": tipoDocumento,
    "dni?": numeroDocumento,
    "sexo?": "'HOMBRE' | 'MUJER' | null",
    "estadoCivil?": "'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO' | null",
    "profesion?": opcional,
    "lugarNacimiento?": opcional,
    "telefono?": telefono,
    "telefonoFijo?": telefono.or("null"),
    "email?": email,
    "email2?": email.or("null"),
    "direccion?": textoOpcional,
    "poblacion?": textoOpcional,
    "codigoPostal?": textoOpcional,
    "provincia?": opcional,
    "comunidadAutonoma?": opcional,
    "pais?": opcional,
    "boletin?": "boolean",
    "autorizaImagen?": "boolean",
    // Bautismo y parroquia: datos religiosos, siempre opcionales.
    "fechaBautismo?": diaOpcional,
    "lugarBautismo?": opcional,
    "parroquiaBautismo?": opcional,
    // La cuenta la cambia el propio hermano.
    "formaPagoPref?": "'EFECTIVO' | 'BIZUM' | 'TRANSFERENCIA' | 'TARJETA' | 'DOMICILIACION'",
    "iban?": iban.or("null"),
    "titularCuenta?": opcional,
    "titularidadCuenta?": "'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA' | null",
    // Solo cuenta en las fichas a cargo: la del titular no es de nadie.
    "parentesco?": "'HIJO' | 'SOBRINO' | 'NIETO' | 'AHIJADO' | 'OTRO'"
});


// ==========================================
// ESQUEMAS FINALES (Exportados para las rutas)
// ==========================================

// 1. Hacerse hermano desde la cuenta: la ficha propia del titular. Pide lo
// mismo que «Hazte hermano» salvo lo que ya tiene la cuenta (contacto,
// domicilio, acceso): antes llegaba a Solicitudes «Lista» sin bautismo. A los familiares ya no se les apunta por aquí: van por
// el alta familiar (/mi-familia/alta), con la cuota, y Secretaría los ve en
// Solicitudes como cualquier otra alta.
export const fichaPropiaSchema = type({
    body: type({
        nombre: textoRequerido,
        "apellidos?": textoOpcional,
        "primerApellido?": textoRequerido,
        "segundoApellido?": opcional,
        fechaNacimiento: type("string").matching(/^\d{4}-\d{2}-\d{2}$/),
        "tipoDocumento?": tipoDocumento,
        dni: numeroDocumento,
        "telefono?": telefono,
        sexo: titularSchema.get('sexo'),
        estadoCivil: titularSchema.get('estadoCivil'),
        // El bautismo no es obligatorio, como en «Hazte hermano».
        "fechaBautismo?": type("string").matching(/^\d{4}-\d{2}-\d{2}$/),
        "lugarBautismo?": textoOpcional,
        "parroquiaBautismo?": textoOpcional,
        aceptarPolitica: 'true',
        "autorizaImagen?": 'boolean',
        "boletin?": 'boolean',
        "pago?": pagoSchema,
    }).pipe((o, ctx) => comprobarDocumento(o, ctx))
});

// 2. Actualizar mi propio perfil o el de un dependiente
// SIN datos cofrades
//
// Lo que el hermano escribe se exige como en el alta: si manda la dirección,
// la población o el código postal, no pueden ir en blanco (son obligatorios
// de la ficha y la web ya los pide), y el código postal es el de 5 cifras del
// alta. La tarjeta no la elige él: es de ventanilla, y la web no la ofrece.
export const updateProfileSchema = type({
    body: baseUpdateBody.merge({
        "direccion?": textoRequerido,
        "poblacion?": textoRequerido,
        "codigoPostal?": codigoPostal,
        "formaPagoPref?": "'EFECTIVO' | 'BIZUM' | 'TRANSFERENCIA' | 'DOMICILIACION'",
    }).pipe((o, ctx) => comprobarDocumento(o, ctx))
});

const fechaDia = type("string").matching(/^\d{4}-\d{2}-\d{2}$/).describe("una fecha AAAA-MM-DD");

// 3. Esquema para la Secretaría (Admin)
// Base + Datos Procesión + Estados Internos
//
// Sin `activo` y sin quitar la baja (null): la edición genérica de la ficha no
// da altas ni bajas. Antes, guardar una errata en una solicitud pendiente la
// activaba sin aprobarla (sin número, con la cuenta cerrada, sin auditoría) y
// una fecha de baja con el interruptor encendido dejaba a alguien de baja pero
// activo. Las altas van por «Aprobar» y «Reactivar»; las bajas, por «Dar de
// baja». `validate` borra en silencio las claves no declaradas, así que un
// cliente viejo que mande `activo` no cambia nada.
export const updateAdminHermanoSchema = type({
    body: baseUpdateBody.and(datosProcesionSchema).and(type({
        "esTitular?": "boolean",
        "numeroHermano?": type("number.integer >= 1").describe("un número de hermano entero mayor que 0"),
        // Secretaría regulariza fichas antiguas: estas dos fechas son las que
        // más se corrigen a mano. La baja solo se corrige en fichas que ya
        // están de baja (lo comprueba el servicio, que conoce el estado).
        "fechaAlta?": fechaDia,
        "fechaBaja?": fechaDia,
        "fechaJura?": diaOpcional,
        "presentadoPor?": opcional,
        "presentadoPor2?": opcional,
        "fechaMedalla?": diaOpcional,
        "tratamiento?": type("string <= 40").or("null")
    })).pipe((o, ctx) => comprobarDocumento(o, ctx))
});

// 3 bis. Dar de baja desde secretaría. La fecha es opcional (por defecto, hoy):
// se da de baja a quien avisó hace unos días con la fecha en que avisó. El
// cuerpo entero es opcional porque un DELETE sin cuerpo sigue siendo válido.
export const bajaHermanoSchema = type({
    "body?": type({
        "fechaBaja?": fechaDia,
        // Opcional solo para los clientes de antes: la web lo pide siempre.
        "motivo?": "'VOLUNTARIA' | 'IMPAGO' | 'FALLECIMIENTO' | 'OTRO'",
        // Con motivo fallecimiento: el día en que falleció, si no es el de la baja.
        "fechaDefuncion?": fechaDia
    }).or("undefined")
});

// 4. Buscador Total para Secretaría
export const searchHermanoSchema = type({
    query: {
        "q?": "string", // Búsqueda global (nombre, apellidos, DNI, email)
        "tunica?": "string",
        "puesto?": "string",
        "activo?": "'true' | 'false'", // Las URLs siempre envían strings
        "tieneTunicaPropia?": "'true' | 'false'",
        "estado?": "'activo' | 'baja' | 'pendiente'",
        "numero?": "'con' | 'sin'",
        "correo?": "'con' | 'sin' | 'rebota'",
        "cuenta?": "'con' | 'sin'",
        "edad?": "'menores' | 'adultos'",
        "medalla?": "'con' | 'sin'",
        "boletin?": "'si'",
        "orden?": ordenQuery(ORDENES_CENSO),
        "page?": type("string").matching(/^[1-9]\d*$/), // Número mayor que 0
        "limit?": type("string").matching(/^[1-9]\d*$/)
    }
});

// 5. Emancipación: un dependiente crea su propia cuenta de usuario
export const emancipateSchema = type({
    body: type({
        newEmail: email,
        newPassword: password,
        "newTipoDocumento?": tipoDocumento,
        "newDni?": numeroDocumento
    }).pipe((o, ctx) => documentoEn('newDni', 'newTipoDocumento')(o, ctx))
});

// 6. Emancipación desde secretaría: sin contraseña, va un enlace al hermano.
// Quien está en el mostrador no elige la contraseña de otra persona.
export const emancipateByStaffSchema = type({
    body: type({
        newEmail: email,
        "newTipoDocumento?": tipoDocumento,
        "newDni?": numeroDocumento
    }).pipe((o, ctx) => documentoEn('newDni', 'newTipoDocumento')(o, ctx))
});
// Exportar el censo: en Excel (por defecto) o CSV, y solo los activos salvo
// que se pidan también las bajas.
export const exportarCensoSchema = type({
    query: {
        "formato?": "'xlsx' | 'csv'",
        "bajas?": "'si' | 'no'"
    }
});

// Las listas guardadas del censo: un nombre y la consulta de la URL.
export const guardarListaSchema = type({
    body: {
        nombre: "0 < string <= 80",
        consulta: "string <= 1000",
    }
});

// Los difuntos: el día del óbito, los sufragios y el pésame.
export const difuntosQuerySchema = type({
    query: { "q?": "string <= 100" }
});

export const fijarDefuncionSchema = type({
    body: { fecha: fechaDia }
});

export const nuevoSufragioSchema = type({
    body: {
        tipo: "'MISA_FUNERAL' | 'MISA_ANIVERSARIO' | 'MISA_SUFRAGIO' | 'ORACION'",
        fecha: type("string").matching(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/).describe("una fecha y hora AAAA-MM-DDTHH:mm"),
        "lugar?": type("string <= 200").or("null"),
        "notas?": type("string <= 2000").or("null"),
        "enAgenda?": "boolean",
        "avisarA?": type(email).or("''").or("null"),
    }
});

export const pesameSchema = type({
    body: { email }
});

/**
 * Tramitar un alta retenida: los DNI corregidos. Solo los que cambian; el
 * resto se queda como vino. `indice` es la posición del menor en la solicitud.
 */
export const tramitarRetenidaSchema = type({
    params: { id: idParam },
    body: type({
        // El número se comprueba en el servicio con el tipo de documento de
        // cada persona, que está en la solicitud guardada.
        "adulto?": numeroDocumento,
        "menores?": type({ indice: "number.integer >= 0", dni: numeroDocumento }).array(),
        "familiares?": type({ indice: "number.integer >= 0", dni: numeroDocumento }).array(),
    }),
});
