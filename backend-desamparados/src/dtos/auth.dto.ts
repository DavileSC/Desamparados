// src/dtos/auth.dto.ts

import type { TipoDocumento } from '../domain/documento-identidad';

/** Qué es el menor para quien lo apunta (ver `menorSchema` en auth.schema). */
type Parentesco = 'HIJO' | 'SOBRINO' | 'NIETO' | 'AHIJADO' | 'OTRO';
type Sexo = 'HOMBRE' | 'MUJER';
type EstadoCivil = 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO';

/** El bautismo de cualquiera que se apunta: nada es obligatorio. */
interface BautismoDto {
  fechaBautismo?: string; // 'AAAA-MM-DD'
  lugarBautismo?: string;
  parroquiaBautismo?: string;
}

/**
 * Un menor a cargo del adulto que abre la cuenta. Lo que va opcional por las
 * altas retenidas de antes (guardadas sin pasar por el esquema de ahora) se
 * dice en cada campo.
 */
export interface MenorAltaDto extends BautismoDto {
  nombre: string;
  /** Sin ellos se heredan los del adulto, que es lo normal con un hijo. */
  apellidos?: string;
  primerApellido?: string;
  segundoApellido?: string;
  /** Un niño no tiene documento; uno de quince, casi siempre sí. */
  tipoDocumento?: TipoDocumento;
  dni?: string;
  email?: string;
  /** Obligatorio en las altas nuevas; las retenidas de antes pueden no traerlo. */
  parentesco?: Parentesco;
  fechaNacimiento: string; // 'AAAA-MM-DD'
}

/** Qué es un adulto apuntado para quien lo apunta (`ParentescoAdulto` en Prisma). */
export type ParentescoAdulto = 'CONYUGE' | 'PAREJA' | 'HIJO' | 'PADRE' | 'HERMANO' | 'OTRO';

/** Lo que solo pone el propio adulto: su contraseña y lo que acepta. */
export interface AccesoAdultoDto {
  password: string;
  aceptarPolitica: true;
  boletin?: boolean;
  autorizaImagen?: boolean;
}

/**
 * Otro adulto de la familia: tendrá su propia cuenta. Con `acceso` la cuenta
 * nace completa; sin él, le llega la invitación para poner lo suyo.
 */
export interface AdultoAltaDto extends BautismoDto {
  nombre: string;
  primerApellido: string;
  segundoApellido?: string;
  tipoDocumento?: TipoDocumento;
  dni: string;
  email: string;
  parentesco: ParentescoAdulto;
  fechaNacimiento: string; // 'AAAA-MM-DD'
  /** Obligatorios en las altas nuevas; las retenidas de antes no los traen. */
  sexo?: Sexo;
  estadoCivil?: EstadoCivil;
  /** Sin ellos, los de quien lo apunta (viven juntos). */
  telefono?: string;
  domicilio?: {
    direccion: string;
    poblacion: string;
    codigoPostal: string;
    provincia?: string;
    comunidadAutonoma?: string;
    pais?: string;
  };
  acceso?: AccesoAdultoDto;
}

/** La foto y la partida de bautismo de una persona (nombres en storage/private). */
export interface DocumentosDePersona {
  foto?: string;
  certificadoBautismo?: string;
}

/**
 * Los documentos de un alta: los de quien la manda en la raíz y los de cada
 * familiar por su posición en la lista. Objetos y no listas: en JSON (las
 * retenidas) un hueco de lista sería `null`.
 */
export interface DocumentosDelAltaDto extends DocumentosDePersona {
  menores?: Record<number, DocumentosDePersona>;
  adultos?: Record<number, DocumentosDePersona>;
}

/**
 * El alta, en sus tres caminos: solo `titular` (un adulto que se hace hermano),
 * `titular` y `menores` (y además apunta a quien tiene a su cargo), o solo
 * `menores` (no se hace hermano: su cuenta existe para gestionarlos).
 */
export interface RegisterDto {
  /** Lo que dice quien se registra («Ya soy hermano»); Secretaría lo coteja con el censo. */
  diceQueYaEsHermano?: boolean;
  // DATOS DE CUENTA (OBLIGATORIOS)
  usuario: {
    email: string;
    password: string;
    tipoDocumento?: TipoDocumento;
    dni: string;       // Necesario para User
    nombre: string;
    apellidos: string;
    primerApellido?: string;
    segundoApellido?: string;
    /** Obligatoria en las altas nuevas; en las retenidas de antes va en `titular`. */
    fechaNacimiento?: string;
    telefono: string;  // Necesario para contacto
    direccion?: string;
    poblacion?: string;
    codigoPostal?: string;
    provincia?: string;
    comunidadAutonoma?: string;
    pais?: string;
    /** Quiere el boletín de noticias por correo. */
    boletin?: boolean;
    /** Autoriza publicar las fotos en que aparezca él. */
    autorizaImagen?: boolean;
    /** Lo mismo por los menores que apunta. Sin él, vale `autorizaImagen` (altas de antes). */
    autorizaImagenMenores?: boolean;
    aceptarPolitica?: true;
  };

  /** Su propia ficha en el censo. Sin esto, la cuenta no es de un hermano. */
  titular?: BautismoDto & {
    /** Solo en las retenidas de antes: la de ahora va en `usuario`. */
    fechaNacimiento?: string;
    sexo: Sexo;
    estadoCivil: EstadoCivil;
  };

  /** La cuota: domiciliada (con su cuenta) o en Secretaría. Sin él, en Secretaría. */
  pago?: {
    forma: 'DOMICILIACION' | 'EFECTIVO';
    iban?: string;
    /** Visto desde quien rellena el alta: él mismo, un familiar hermano u otra persona. */
    titularidad?: 'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA';
    titularCuenta?: string;
  };

  /** Las fotos y partidas que se adjuntan; las pone el servidor, nunca el cuerpo. */
  documentos?: DocumentosDelAltaDto;

  /** Los menores que apunta. */
  menores?: MenorAltaDto[];

  /** Los otros adultos de la familia, cada uno con su cuenta. */
  adultos?: AdultoAltaDto[];

  /**
   * Campo trampa: en la web está escondido y ninguna persona lo ve. Si llega
   * con algo escrito, lo ha rellenado un programa.
   */
  comentarioAdicional?: string;
}

/** Pedir volver tras una baja. */
export interface ReactivacionDto {
  tipoDocumento?: TipoDocumento;
  dni: string;
  email: string;
}

export interface LoginDto {
  email: string;
  password: string;
  /** «Recuérdame»: sesión persistente (2 días el CMS, 7 los hermanos) en vez de la duración por rol. */
  recordarme?: boolean;
  /** De qué login viene la petición: el 2FA solo se exige en el CMS. */
  contexto?: 'cms' | 'hermanos';
}
