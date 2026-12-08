import { type } from 'arktype';
import { codigoPostal, comprobarDocumento, email, numeroDocumento, telefono, textoRequerido, tipoDocumento } from '../config/common.js';
import { bautismo, estadoCivil, MAXIMO_MENORES_POR_ALTA, pagoSchema, sexo } from './auth.schema.js';
import { apellidoOpcional, dia, nombrePropio } from './procesion.schema.js';

/**
 * El alta que hace Secretaría en el CMS con la persona delante: un adulto que
 * se hace hermano (con sus menores, si quiere) o solo menores con el adulto
 * que los trae. Que venga exactamente uno de `adulto` y `tutor`, y que un
 * tutor traiga algún menor, lo comprueba el servicio: es una regla del alta,
 * no de la forma del cuerpo, y así el 400 dice qué falta.
 *
 * A diferencia del formulario público no hay contraseña, política ni fotos:
 * la cuenta nace con una que nadie sabe y la persona la estrena con su
 * invitación. Y `autorizaImagen` y el boletín no se preguntan aquí: los
 * cambia él en su área.
 */
const adultoDelAlta = type({
    nombre: nombrePropio,
    primerApellido: nombrePropio,
    "segundoApellido?": apellidoOpcional,
    "tipoDocumento?": tipoDocumento,
    dni: numeroDocumento,
    fechaNacimiento: dia,
    sexo,
    estadoCivil,
    telefono,
    // Sin correo no hay cuenta: la ficha cuelga de la de custodia.
    "email?": email,
    direccion: textoRequerido,
    poblacion: textoRequerido,
    codigoPostal,
    provincia: textoRequerido,
    ...bautismo,
    pago: pagoSchema,
}).pipe((o, ctx) => comprobarDocumento(o, ctx));

/**
 * Quien trae a los menores si no se hace hermano: uno del censo o uno nuevo
 * (solo su cuenta). Van como dos campos opcionales y no como una unión
 * porque arktype no admite una unión cuyas ramas se solapan y una lleva
 * `.pipe`; que venga exactamente uno lo comprueba el servicio.
 */
const tutorDelAlta = type({
    "hermanoId?": type("number.integer > 0").describe("un identificador válido"),
    "nuevo?": type({
        nombre: nombrePropio,
        primerApellido: nombrePropio,
        "segundoApellido?": apellidoOpcional,
        "tipoDocumento?": tipoDocumento,
        dni: numeroDocumento,
        telefono,
        email,
    }).pipe((o, ctx) => comprobarDocumento(o, ctx)),
});

/**
 * El documento y el parentesco son los de `menorSchema`; aquí el sexo es
 * opcional (como en la mesa) y los apellidos van por separado.
 */
const menorDelAlta = type({
    nombre: nombrePropio,
    primerApellido: nombrePropio,
    "segundoApellido?": apellidoOpcional,
    fechaNacimiento: dia,
    "sexo?": sexo,
    parentesco: "'HIJO' | 'SOBRINO' | 'NIETO' | 'AHIJADO' | 'OTRO'",
    "tipoDocumento?": tipoDocumento,
    "dni?": numeroDocumento,
}).pipe((o, ctx) => comprobarDocumento(o, ctx));

export const altaEnSecretariaSchema = type({
    body: {
        "adulto?": adultoDelAlta,
        "tutor?": tutorDelAlta,
        "menores?": menorDelAlta.array().moreThanLength(0).atMostLength(MAXIMO_MENORES_POR_ALTA),
    },
});
