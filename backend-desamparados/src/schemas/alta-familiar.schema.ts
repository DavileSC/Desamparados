import { type } from 'arktype';
import { idParam, password, textoOpcional, textoRequerido } from '../config/common';
import { adultoSchema, menorSchema, pagoSchema, titularSchema, MAXIMO_ADULTOS_POR_ALTA, MAXIMO_MENORES_POR_ALTA } from './auth.schema';

/** El enlace de la invitación: el mismo testigo de 64 hexadecimales que la recuperación. */
const testigo = type('string').matching(/^[a-f0-9]{64}$/i).describe('el enlace de la invitación');

const dia = type('string').matching(/^\d{4}-\d{2}-\d{2}$/).describe('una fecha válida (YYYY-MM-DD)');

// El testigo va en el cuerpo y no en la ruta, como en el primer acceso: una
// URL acaba en los registros de nginx y de la API.
export const testigoAltaInvitadaSchema = type({ body: { token: testigo } });

/**
 * Lo que pone el adulto invitado. Su nombre, apellidos y nacimiento los
 * escribió quien lo apuntó y él los puede corregir; el DNI no, que es con lo
 * que Secretaría lo identifica (si está mal, lo corrige ella). El
 * consentimiento es obligatorio y va aquí, no en el formulario de otro.
 */
export const completarAltaInvitadaSchema = type({
  body: {
    token: testigo,
    nombre: textoRequerido,
    primerApellido: textoRequerido,
    'segundoApellido?': textoOpcional,
    fechaNacimiento: dia,
    sexo: titularSchema.get('sexo'),
    estadoCivil: titularSchema.get('estadoCivil'),
    'fechaBautismo?': dia,
    'lugarBautismo?': textoOpcional,
    'parroquiaBautismo?': textoOpcional,
    password: password,
    aceptarPolitica: 'true',
    'autorizaImagen?': 'boolean',
    'boletin?': 'boolean',
  },
});

/**
 * El alta desde la cuenta de un hermano: los familiares nuevos y, si quiere
 * cambiarla para ellos, la cuota. Sus propios datos ya los tiene la cuenta.
 */
export const altaDesdeLaCuentaSchema = type({
  body: {
    'menores?': menorSchema.array().moreThanLength(0).atMostLength(MAXIMO_MENORES_POR_ALTA),
    'adultos?': adultoSchema.array().moreThanLength(0).atMostLength(MAXIMO_ADULTOS_POR_ALTA),
    'pago?': pagoSchema,
  },
});

/**
 * Lo mismo desde el asistente del primer acceso, sin `pago`: la cuota la pone
 * el servidor con la del titular. `validate` descarta las claves no declaradas,
 * así que un `pago` en el cuerpo no llega al servicio.
 */
export const altaDesdeElPrimerAccesoSchema = type({
  body: {
    'menores?': menorSchema.array().moreThanLength(0).atMostLength(MAXIMO_MENORES_POR_ALTA),
    'adultos?': adultoSchema.array().moreThanLength(0).atMostLength(MAXIMO_ADULTOS_POR_ALTA),
  },
});

/** Aprobar la familia entera, o solo a quien ya está completo. */
export const aprobarFamiliaSchema = type({
  params: { id: idParam },
  'body?': { 'soloListas?': 'boolean' },
});
