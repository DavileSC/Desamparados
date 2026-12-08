import type { TipoDocumento } from '../domain/documento-identidad';

/**
 * La ficha propia de quien tiene cuenta sin ser hermano (la abrió para
 * gestionar a otros y luego se anima). El DNI es el de su cuenta.
 */
export interface FichaPropiaDto {
  nombre: string;
  apellidos?: string;
  primerApellido?: string;
  segundoApellido?: string | null;
  fechaNacimiento: string;
  tipoDocumento?: TipoDocumento;
  dni: string;
  telefono?: string;
  sexo: 'HOMBRE' | 'MUJER';
  estadoCivil: 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO';
  fechaBautismo?: string;
  lugarBautismo?: string;
  parroquiaBautismo?: string;
  aceptarPolitica: true;
  autorizaImagen?: boolean;
  boletin?: boolean;
  pago?: { forma: 'DOMICILIACION' | 'EFECTIVO'; iban?: string; titularidad?: 'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA'; titularCuenta?: string };
}

// Datos que un usuario puede editar de su propia ficha o la de sus familiares
export interface UpdateHermanoDto {
  nombre?: string;
  /** Juntos, de los clientes de antes; los nuevos mandan los dos de abajo. */
  apellidos?: string;
  primerApellido?: string;
  segundoApellido?: string | null;
  fechaNacimiento?: string;
  tipoDocumento?: TipoDocumento;
  dni?: string;
  sexo?: 'HOMBRE' | 'MUJER' | null;
  estadoCivil?: 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO' | null;
  profesion?: string | null;
  lugarNacimiento?: string | null;
  telefono?: string;
  telefonoFijo?: string | null;
  email?: string;
  email2?: string | null;
  direccion?: string;
  poblacion?: string;
  codigoPostal?: string;
  provincia?: string | null;
  comunidadAutonoma?: string | null;
  pais?: string | null;
  boletin?: boolean;
  autorizaImagen?: boolean;
  fechaBautismo?: string | null;
  lugarBautismo?: string | null;
  parroquiaBautismo?: string | null;
  formaPagoPref?: 'EFECTIVO' | 'BIZUM' | 'TRANSFERENCIA' | 'TARJETA' | 'DOMICILIACION';
  iban?: string | null;
  titularCuenta?: string | null;
  titularidadCuenta?: 'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA' | null;
  parentesco?: 'HIJO' | 'SOBRINO' | 'NIETO' | 'AHIJADO' | 'OTRO';
}

// Datos que SOLO Secretaría puede editar (Todo lo anterior + Privilegios Cofrades)
// Sin `activo`: las altas y bajas tienen sus propias operaciones (aprobar,
// reactivar, dar de baja), que asignan número, tocan la cuenta y dejan rastro.
export interface UpdateAdminHermanoDto extends UpdateHermanoDto {
  tieneTunicaPropia?: boolean;
  tunica?: string;
  alturaHombro?: number;
  puesto?: string;
  tallaNueva?: string | null;
  tunicaNueva?: string | null;
  tocadoNuevo?: string | null;
  esTitular?: boolean;
  numeroHermano?: number;
  fechaAlta?: string;
  // Solo en fichas ya dadas de baja: corrige la fecha, no da la baja.
  fechaBaja?: string;
  fechaJura?: string | null;
  presentadoPor?: string | null;
  presentadoPor2?: string | null;
  fechaMedalla?: string | null;
  tratamiento?: string | null;
}

// Baja desde secretaría: sin fecha, se toma la de hoy.
export type MotivoBaja = 'VOLUNTARIA' | 'IMPAGO' | 'FALLECIMIENTO' | 'OTRO';

export interface EmancipateHermanoDto {
  newEmail: string;
  newPassword: string;
  newDni?: string;
  newTipoDocumento?: TipoDocumento;
}
/** El alta que hace Secretaría en el CMS (ver `altaEnSecretariaSchema`): un adulto, o menores con su tutor. */
export interface AltaEnSecretariaDto {
  adulto?: {
    nombre: string;
    primerApellido: string;
    segundoApellido?: string;
    tipoDocumento?: TipoDocumento;
    dni: string;
    /** AAAA-MM-DD */
    fechaNacimiento: string;
    sexo: 'HOMBRE' | 'MUJER';
    estadoCivil: 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO';
    telefono: string;
    /** Sin él no hay cuenta: la ficha cuelga de la de custodia. */
    email?: string;
    direccion: string;
    poblacion: string;
    codigoPostal: string;
    provincia: string;
    fechaBautismo?: string;
    lugarBautismo?: string;
    parroquiaBautismo?: string;
    pago: { forma: 'DOMICILIACION' | 'EFECTIVO'; iban?: string; titularidad?: 'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA'; titularCuenta?: string };
  };
  tutor?: { hermanoId: number } | { nuevo: { nombre: string; primerApellido: string; segundoApellido?: string; tipoDocumento?: TipoDocumento; dni: string; telefono: string; email: string } };
  menores?: {
    nombre: string;
    primerApellido: string;
    segundoApellido?: string;
    fechaNacimiento: string;
    sexo?: 'HOMBRE' | 'MUJER';
    parentesco: 'HIJO' | 'SOBRINO' | 'NIETO' | 'AHIJADO' | 'OTRO';
    tipoDocumento?: TipoDocumento;
    dni?: string;
  }[];
}
