import { llamarApi, traerArchivo } from './cliente'
import type { AuthUser } from '../../features/altas/auth/store'
import { normalizarDni, normalizarIban, normalizarTelefono } from '../validacion/identidad'

/**
 * Respuesta de POST /auth/login y POST /auth/login/2fa.
 * Ni el token ni el userId viajan ya en el cuerpo: el token va en una cookie
 * httpOnly y el usuario del segundo paso sale del testigo del primer factor.
 */
export type LoginResponse =
  | { status: 'OK'; user: AuthUser }
  | { status: '2FA_NEEDED'; message: string }

export function login(
  email: string,
  password: string,
  recordarme = false,
  contexto: 'cms' | 'hermanos' = 'cms'
) {
  return llamarApi<LoginResponse>('/auth/login', {
    method: 'POST',
    auth: false,
    json: { email, password, recordarme, contexto },
  })
}

/** Qué es el menor para quien lo apunta: no todos son hijos suyos. */
export const PARENTESCOS = [
  { value: 'HIJO', label: 'Hijo o hija' },
  { value: 'SOBRINO', label: 'Sobrino o sobrina' },
  { value: 'NIETO', label: 'Nieto o nieta' },
  { value: 'AHIJADO', label: 'Ahijado o ahijada' },
  { value: 'OTRO', label: 'Otro' },
] as const

export type Parentesco = (typeof PARENTESCOS)[number]['value']

/** Qué es otro adulto de la familia para quien lo apunta. */
export const PARENTESCOS_ADULTO = [
  { value: 'CONYUGE', label: 'Esposo o esposa' },
  { value: 'PAREJA', label: 'Pareja' },
  { value: 'HIJO', label: 'Hijo o hija' },
  { value: 'PADRE', label: 'Padre o madre' },
  { value: 'HERMANO', label: 'Hermano o hermana' },
  { value: 'OTRO', label: 'Otro familiar' },
] as const

export type ParentescoAdulto = (typeof PARENTESCOS_ADULTO)[number]['value']

/**
 * Otro adulto de la familia. Tendrá su propia cuenta, así que su correo y su
 * DNI son obligatorios; el bautismo, la foto y la contraseña los pone él.
 */
export interface AdultoAlta {
  nombre: string
  primerApellido: string
  segundoApellido: string
  fechaNacimiento: string
  parentesco: ParentescoAdulto
  dni: string
  email: string
}

/** Un menor a cargo de quien abre la cuenta. DNI y correo, solo si ya los tiene. */
export interface MenorAlta {
  nombre: string
  primerApellido: string
  segundoApellido: string
  fechaNacimiento: string
  parentesco: Parentesco
  dni?: string
  email?: string
}

interface RegistroData {
  email: string
  password: string
  dni: string
  nombre: string
  primerApellido: string
  segundoApellido: string
  telefono: string
  direccion: string
  poblacion: string
  codigoPostal: string
  provincia?: string
  comunidadAutonoma?: string
  pais?: string
  /** Quiere el boletín de noticias por correo. */
  boletin?: boolean
  /** Autoriza publicar las fotos en que aparezca él y los menores que inscribe. */
  autorizaImagen?: boolean
  /** La suya, si se hace hermano. Sin ella, la cuenta es solo para gestionar. */
  fechaNacimiento?: string
  /** Lo que acompaña a la ficha propia: van solo si hay `fechaNacimiento`. */
  ficha?: {
    sexo: 'HOMBRE' | 'MUJER'
    estadoCivil: 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO'
    fechaBautismo: string
    lugarBautismo?: string
    parroquiaBautismo?: string
  }
  /** La cuota anual: domiciliada (con su cuenta) o en Secretaría. */
  pago?: {
    forma: 'DOMICILIACION' | 'EFECTIVO'
    iban?: string
    titularidad?: 'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA'
    titularCuenta?: string
  }
  foto?: File | null
  certificadoBautismo?: File | null
  menores?: MenorAlta[]
  adultos?: AdultoAlta[]
  /** Campo trampa: escondido en el formulario, solo lo rellena un robot. */
  comentarioAdicional?: string
}

/**
 * El alta, en sus tres caminos: `fechaNacimiento` sin menores es un adulto que
 * se hace hermano; las dos cosas, uno que además apunta a quien tiene a su
 * cargo; solo menores, uno que no entra en el censo y abre la cuenta para
 * gestionarlos.
 */
/** Los dos apellidos, y los dos juntos: el servidor compone los suyos desde los sueltos. */
function apellidos(primero: string, segundo: string) {
  const p = primero.trim()
  const s = segundo.trim()
  return { apellidos: [p, s].filter(Boolean).join(' '), primerApellido: p, ...(s ? { segundoApellido: s } : {}) }
}

/** Un texto opcional: vacío no se manda (el servidor lo quiere ausente, no en blanco). */
const siHay = <K extends string>(clave: K, valor: string | undefined) =>
  (valor?.trim() ? { [clave]: valor.trim() } : {}) as Partial<Record<K, string>>

/** Los menores y los adultos de un alta, como los quiere el servidor (también desde la cuenta). */
function familiaParaLaApi(menores: MenorAlta[] = [], adultos: AdultoAlta[] = []) {
  return {
    ...(menores.length
      ? {
          menores: menores.map((menor) => ({
            nombre: menor.nombre,
            ...apellidos(menor.primerApellido, menor.segundoApellido),
            fechaNacimiento: menor.fechaNacimiento,
            parentesco: menor.parentesco,
            // Vacíos se omiten: el servidor los quiere ausentes, no en blanco.
            ...(menor.dni ? { dni: normalizarDni(menor.dni) } : {}),
            ...(menor.email ? { email: menor.email.trim() } : {}),
          })),
        }
      : {}),
    ...(adultos.length
      ? {
          adultos: adultos.map((adulto) => ({
            nombre: adulto.nombre,
            primerApellido: adulto.primerApellido.trim(),
            ...siHay('segundoApellido', adulto.segundoApellido),
            fechaNacimiento: adulto.fechaNacimiento,
            parentesco: adulto.parentesco,
            dni: normalizarDni(adulto.dni),
            email: adulto.email.trim(),
          })),
        }
      : {}),
  }
}

/** La cuota, como la quiere el servidor: sin IBAN si se paga en Secretaría. */
export type PagoAlta = NonNullable<RegistroData['pago']>
export function pagoParaLaApi(pago: PagoAlta) {
  return pago.forma === 'DOMICILIACION'
    ? {
        forma: pago.forma,
        ...(pago.iban ? { iban: normalizarIban(pago.iban) } : {}),
        titularidad: pago.titularidad,
        // Si la cuenta es suya, el nombre sobra: el servidor pone el que toca.
        ...(pago.titularidad !== 'PROPIA' ? siHay('titularCuenta', pago.titularCuenta) : {}),
      }
    : { forma: pago.forma }
}

/**
 * Un hermano apunta a familiares desde su cuenta: la misma solicitud que
 * «Hazte hermano» sin sus propios datos, que ya están. Va a Solicitudes.
 */
export function altaDesdeLaCuenta(data: { menores: MenorAlta[]; adultos: AdultoAlta[]; pago?: PagoAlta }) {
  return llamarApi<{ message: string; menores: number; adultos: number }>('/hermanos/mi-familia/alta', {
    method: 'POST',
    json: { ...familiaParaLaApi(data.menores, data.adultos), ...(data.pago ? { pago: pagoParaLaApi(data.pago) } : {}) },
  })
}

export function register(data: RegistroData) {
  const alta = {
    usuario: {
      email: data.email,
      password: data.password,
      // Normalizados aquí y no en el formulario: el servidor guarda nueve
      // dígitos pelados y el DNI en mayúsculas sin separadores, y quien
      // escribe «+34 600 12 34 56» está dando un teléfono correcto.
      dni: normalizarDni(data.dni),
      nombre: data.nombre,
      // Por separado, y juntos para los servidores de antes de separarlos.
      ...apellidos(data.primerApellido, data.segundoApellido),
      telefono: normalizarTelefono(data.telefono),
      direccion: data.direccion,
      poblacion: data.poblacion,
      codigoPostal: data.codigoPostal,
      ...siHay('provincia', data.provincia),
      ...siHay('comunidadAutonoma', data.comunidadAutonoma),
      ...siHay('pais', data.pais),
      boletin: data.boletin ?? false,
      autorizaImagen: data.autorizaImagen ?? false,
    },
    ...(data.fechaNacimiento && data.ficha
      ? {
          titular: {
            fechaNacimiento: data.fechaNacimiento,
            sexo: data.ficha.sexo,
            estadoCivil: data.ficha.estadoCivil,
            fechaBautismo: data.ficha.fechaBautismo,
            ...siHay('lugarBautismo', data.ficha.lugarBautismo),
            ...siHay('parroquiaBautismo', data.ficha.parroquiaBautismo),
          },
        }
      : {}),
    ...(data.pago ? { pago: pagoParaLaApi(data.pago) } : {}),
    ...familiaParaLaApi(data.menores, data.adultos),
    // Siempre presente, aunque vaya vacío: si solo se mandara cuando lleva
    // algo, su ausencia distinguiría a la persona del robot y la trampa
    // dejaría de estar escondida.
    comentarioAdicional: data.comentarioAdicional ?? '',
  }

  // Lo mismo se haya creado el alta o no: si el correo o un DNI ya estaban
  // registrados, el servidor responde igual y lo explica por correo, para que
  // el formulario no sirva para averiguar quién está en el censo.
  type Respuesta = { fichas: number; message: string }
  // Sin documentos, JSON como siempre. Con ellos, multipart: el alta va entera
  // en `datos` y cada fichero en su campo, para que el servidor diga cuál falla.
  if (!data.foto && !data.certificadoBautismo) {
    return llamarApi<Respuesta>('/auth/register', { method: 'POST', auth: false, json: alta })
  }
  const formulario = new FormData()
  formulario.append('datos', JSON.stringify(alta))
  if (data.foto) formulario.append('foto', data.foto)
  if (data.certificadoBautismo) formulario.append('certificadoBautismo', data.certificadoBautismo)
  return llamarApi<Respuesta>('/auth/register', { method: 'POST', auth: false, formData: formulario })
}

/**
 * Pedir volver tras una baja, desde el acceso fijo del alta. La respuesta es
 * siempre la misma, exista o no la ficha: el servidor no dice quién está en el
 * censo y la pantalla tampoco puede saberlo.
 */
export function pedirReactivacion(dni: string, email: string) {
  return llamarApi<{ message: string }>('/auth/reactivacion', {
    method: 'POST',
    auth: false,
    json: { dni: normalizarDni(dni), email },
  })
}

export function verify2FA(token2fa: string) {
  return llamarApi<LoginResponse>('/auth/login/2fa', {
    method: 'POST',
    auth: false,
    json: { token2fa },
  })
}

// `contexto`: desde qué acceso se pide; el enlace del correo vuelve a ese mismo.
export function requestPasswordReset(email: string, contexto: 'cms' | 'hermanos' = 'hermanos') {
  return llamarApi<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    auth: false,
    json: { email, contexto },
  })
}

// El token viaja en el cuerpo: en la URL quedaría en los registros de acceso, y
// abre la cuenta durante una hora.
export function resetPassword(token: string, newPassword: string) {
  return llamarApi<{ message: string }>('/auth/reset-password/confirmar', {
    method: 'POST',
    auth: false,
    json: { token, newPassword },
  })
}

/** A quién es una invitación al primer acceso, sin gastarla: para saludarle por su nombre. */
export function datosInvitacion(token: string) {
  return llamarApi<{ nombre: string; email: string }>('/auth/primer-acceso/datos', {
    method: 'POST',
    auth: false,
    json: { token },
  })
}

/** Pone la contraseña con la invitación y deja abierta la sesión del área de hermanos. */
export function estrenarCuenta(token: string, newPassword: string, recordarme: boolean) {
  return llamarApi<{ status: 'OK'; user: AuthUser }>('/auth/primer-acceso', {
    method: 'POST',
    auth: false,
    json: { token, newPassword, recordarme },
  })
}

// ===================================================================
//  El adulto invitado: otro le apuntó en su alta y completa lo suyo
// ===================================================================

/** Lo que escribió quien le apuntó, para que lo revise. `quien` es su nombre. */
export interface DatosAltaInvitada {
  nombre: string
  primerApellido: string
  segundoApellido: string
  dni: string
  email: string
  fechaNacimiento: string | null
  parentesco: ParentescoAdulto | null
  quien: string | null
}

// El testigo va en el cuerpo, nunca en la URL de la API: acabaría en los registros.
export function datosAltaInvitada(token: string) {
  return llamarApi<DatosAltaInvitada>('/auth/alta-invitada/datos', { method: 'POST', auth: false, json: { token } })
}

export interface CompletarAltaInvitada {
  token: string
  nombre: string
  primerApellido: string
  segundoApellido: string
  fechaNacimiento: string
  sexo: 'HOMBRE' | 'MUJER'
  estadoCivil: 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO'
  fechaBautismo: string
  lugarBautismo: string
  parroquiaBautismo: string
  password: string
  autorizaImagen: boolean
  boletin: boolean
  foto: File | null
  certificadoBautismo: File | null
}

/**
 * Completa el alta del invitado, en multipart como el alta (el servidor la
 * recibe con el mismo `recibirAlta`): los datos en `datos` y cada documento en
 * su campo. No abre sesión: la cuenta espera a que Secretaría apruebe.
 */
export function completarAltaInvitada({ foto, certificadoBautismo, ...datos }: CompletarAltaInvitada) {
  const cuerpo = {
    token: datos.token,
    nombre: datos.nombre.trim(),
    primerApellido: datos.primerApellido.trim(),
    ...siHay('segundoApellido', datos.segundoApellido),
    fechaNacimiento: datos.fechaNacimiento,
    sexo: datos.sexo,
    estadoCivil: datos.estadoCivil,
    fechaBautismo: datos.fechaBautismo,
    ...siHay('lugarBautismo', datos.lugarBautismo),
    ...siHay('parroquiaBautismo', datos.parroquiaBautismo),
    password: datos.password,
    aceptarPolitica: true,
    autorizaImagen: datos.autorizaImagen,
    boletin: datos.boletin,
  }
  const formulario = new FormData()
  formulario.append('datos', JSON.stringify(cuerpo))
  if (foto) formulario.append('foto', foto)
  if (certificadoBautismo) formulario.append('certificadoBautismo', certificadoBautismo)
  return llamarApi<{ message: string }>('/auth/alta-invitada', { method: 'POST', auth: false, formData: formulario })
}

/** No quiere hacerse hermano: se borran su cuenta y su ficha; el resto de la familia sigue. */
export function renunciarAltaInvitada(token: string) {
  return llamarApi<{ message: string }>('/auth/alta-invitada/renunciar', { method: 'POST', auth: false, json: { token } })
}

/**
 * Cambiar la contraseña con la sesión abierta. El servidor cierra todas las
 * sesiones de la cuenta y da cookies nuevas a las de este navegador: después
 * hay que volver a pedir /auth/me. Una actual equivocada es un 400, no un 401:
 * la sesión sigue buena y `llamarApi` no la da por caducada.
 */
export function cambiarContrasena(actual: string, nueva: string) {
  return llamarApi<{ message: string }>('/auth/cambiar-contrasena', {
    method: 'POST',
    json: { actual, nueva },
  })
}

/**
 * Las sesiones abiertas, una por área. Responde 200 aunque no haya ninguna:
 * para un visitante eso es lo normal, no un error.
 */
export function sesionActual() {
  return llamarApi<{ cms: AuthUser | null; hermano: AuthUser | null }>('/auth/me', { auth: false })
}

// ===================================================================
//  2FA (pantalla "Mi seguridad" del CMS; el backend lo limita a staff)
// ===================================================================

/**
 * Paso 1: QR en data URL + secreto Base32 para entrada manual.
 * POST porque crea y guarda un secreto nuevo. Con el 2FA ya activo el backend
 * responde 409: hay que desactivarlo antes de configurarlo con otro móvil.
 */
export function generarQr2FA() {
  return llamarApi<{ qrCodeUrl: string; secret: string }>('/auth/2fa/generate', { method: 'POST' })
}

/** Paso 2: verifica el primer TOTP y devuelve los respaldos en claro, UNA vez. */
export function activar2FA(token2fa: string) {
  return llamarApi<{ message: string; backupCodes: string[] }>('/auth/2fa/enable', {
    method: 'POST',
    json: { token2fa },
  })
}

/** Desactiva el 2FA; pide un TOTP vigente o un código de respaldo. */
export function desactivar2FA(token2fa: string) {
  return llamarApi<{ message: string }>('/auth/2fa/disable', {
    method: 'POST',
    json: { token2fa },
  })
}

/** Cierra la sesión de un área. La del área contraria no se toca. */
export function cerrarSesionApi(area: 'cms' | 'hermanos') {
  return llamarApi<null>('/auth/logout', { method: 'POST', auth: false, json: { area } })
}

// ===================================================================
//  Derechos del RGPD sobre la propia cuenta (acceso y supresión)
// ===================================================================

/**
 * Todos los datos de la cuenta y de sus fichas, en JSON (art. 15). Responde
 * también con el primer acceso pendiente: nadie tiene que completar su ficha
 * para poder llevarse lo que ya hay.
 */
export function descargarMisDatos() {
  return traerArchivo('/auth/mis-datos')
}

/**
 * Suprime la cuenta (art. 17): la anonimiza, da de baja sus fichas y cierra
 * todas sus sesiones. Una contraseña equivocada es un 401 normal aquí, no una
 * sesión caducada: por eso `auth: false`.
 */
export function borrarMiCuenta(password: string) {
  return llamarApi<{ message: string }>('/auth/mi-cuenta', { method: 'DELETE', json: { password }, auth: false })
}
