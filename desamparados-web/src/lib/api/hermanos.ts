import { llamarApi, traerArchivo } from './cliente'
import { paramsPagina, type RespuestaPaginada } from './tipos'
import type { Parentesco, ParentescoAdulto } from './auth'
import type { DocumentoDeFicha, EstadoCivil, Sexo, TitularidadCuenta } from './perfil'
import type { Prenda } from './inventario'
import type { ReceiptStatus } from './recibos'
import { normalizarDocumento, type TipoDocumento } from '../validacion/identidad'

/** Por qué salió del censo. Null en las bajas de antes de guardarlo. */
export type MotivoBaja = 'VOLUNTARIA' | 'IMPAGO' | 'FALLECIMIENTO' | 'OTRO'

export const MOTIVOS_BAJA: Record<MotivoBaja, string> = {
  VOLUNTARIA: 'Voluntaria',
  IMPAGO: 'Impago de cuotas',
  FALLECIMIENTO: 'Fallecimiento',
  OTRO: 'Otro motivo',
}

export interface AdminBrother {
  id: number
  nombre: string
  apellidos: string
  dni: string | null
  /** DNI, NIE o pasaporte; `null` en las fichas de antes de distinguirlos (eran DNI o NIE). */
  tipoDocumento?: TipoDocumento | null
  fechaNacimiento: string
  email: string | null
  telefono: string | null
  direccion: string | null
  poblacion: string | null
  codigoPostal: string | null
  activo: boolean
  numeroHermano: number | null
  fechaAlta: string
  fechaBaja: string | null
  motivoBaja: MotivoBaja | null
  esTitular: boolean
  /** Qué es para el titular de la cuenta, si va a su cargo. */
  parentesco?: Parentesco | null
  tieneTunicaPropia: boolean
  alturaHombro: number | null
  puesto: string | null
  /** Su ropa, talla-número («M-23»): la rellena Secretaría o la mesa. */
  numeroTunica?: string | null
  numeroTocado?: string | null
  // El resto de la ficha, sin datos bancarios (el censo no los ve).
  primerApellido: string | null
  segundoApellido: string | null
  sexo: Sexo | null
  estadoCivil: EstadoCivil | null
  profesion: string | null
  lugarNacimiento: string | null
  telefonoFijo: string | null
  email2: string | null
  provincia: string | null
  comunidadAutonoma: string | null
  pais: string | null
  boletin: boolean
  /** Autoriza publicar las fotos en que aparece. */
  autorizaImagen: boolean
  fechaBautismo: string | null
  lugarBautismo: string | null
  parroquiaBautismo: string | null
  /** Documentos del alta en storage/private (el nombre): se abren con `urlDocumentoPrivado`. */
  foto: string | null
  certificadoBautismo: string | null
  fechaJura: string | null
  presentadoPor: string | null
  presentadoPor2: string | null
  /** Cuándo se le impuso la medalla. */
  fechaMedalla: string | null
  /** Cómo se le nombra en las cartas y la papeleta («Rvdo. P.»…); sin él, según el sexo. */
  tratamiento: string | null
  /** Null si cuelga de la cuenta de custodia del censo importado: sus datos son relleno. */
  user?: { email: string | null; telefono: string | null } | null
}

export interface PendingRequest {
  id: number
  email: string
  nombre: string
  apellidos: string
  createdAt: string
  /** Cuenta ya aprobada (un familiar añadido después) o solicitud nueva (false). */
  active?: boolean
  /** Con un cargo (no `USER`), la cuenta nunca se borra al rechazar: solo sus fichas pendientes. */
  role?: string
  /** Entró por «Ya soy hermano»: lo dice él, Secretaría lo coteja con el censo. */
  diceQueYaEsHermano: boolean
  /** Cuándo se apartó en «Finalizar en Secretaría»; sin fecha, está por atender. */
  finalizaEnSecretariaDesde?: string | null
  hermanos: AdminBrother[]
  /**
   * Los adultos que apuntó en la misma solicitud, cada uno con su cuenta. Se
   * aprueban con la familia, pero solo cuando han completado lo suyo.
   */
  familiares?: FamiliarInvitado[]
}

/** Cómo va la parte de un adulto invitado: `sin-enviar` es que su correo no llegó a salir. */
export type EstadoDelInvitado = 'lista' | 'esperando' | 'caducada' | 'sin-enviar'

/** Un adulto apuntado por otro: su cuenta y su ficha, pendientes las dos. */
export interface FamiliarInvitado {
  id: number
  email: string
  nombre: string
  apellidos: string
  altaFamiliarParentesco: ParentescoAdulto | null
  altaCompletadaEn: string | null
  invitadoEn: string | null
  estado: EstadoDelInvitado
  hermanos: AdminBrother[]
}

/**
 * Quien se dio de baja y ha pedido volver desde la web. No es una solicitud de
 * alta: su ficha ya estuvo en el censo, así que se resuelve reactivándola (le
 * da número nuevo) o descartando la petición, nunca con «aprobar».
 */
export interface PeticionVuelta {
  id: number
  nombre: string
  apellidos: string
  dni: string | null
  email: string | null
  fechaBaja: string | null
  reactivacionSolicitada: string
}

/** Búsqueda, filtros y orden del censo. Vacío = sin filtrar. */
export type FiltrosCenso = {
  q?: string
  estado?: '' | 'activo' | 'baja' | 'pendiente'
  numero?: '' | 'con' | 'sin'
  correo?: '' | 'con' | 'sin'
  cuenta?: '' | 'con' | 'sin'
  edad?: '' | 'menores' | 'adultos'
  medalla?: '' | 'con' | 'sin'
  boletin?: '' | 'si'
  orden?: string
}

export function buscarHermanos(filtros: FiltrosCenso, pagina: { pagina: number; porPagina: number }) {
  return llamarApi<RespuestaPaginada<AdminBrother>>(`/hermanos/admin/search?${paramsPagina(pagina, filtros)}`)
}

/** Las dos listas de Solicitudes: por atender, o a falta de que la persona termine el alta en Secretaría. */
export type ListaDeSolicitudes = 'atender' | 'secretaria'

export function solicitudesPendientes(pagina: { pagina: number; porPagina: number }, lista: ListaDeSolicitudes) {
  // Las peticiones de vuelta llegan con las altas: se atienden en la misma
  // pantalla, aunque con otro botón.
  return llamarApi<RespuestaPaginada<PendingRequest> & { reactivaciones: PeticionVuelta[]; retenidas?: AltaRetenida[]; porAtender: number; enSecretaria: number }>(
    `/hermanos/admin/solicitudes?${paramsPagina(pagina, { lista })}`,
  )
}

/** Una ficha dada de alta en la mesa de reparto que Secretaría aún no ha revisado: en activo y sin número. */
export interface AltaEnLaMesa {
  id: number
  nombreCompleto: string
  fechaNacimiento: string
  altaEnMesaEn: string
  /** De quién cuelga la cuenta, si es un menor. */
  titularId?: number
  tutorNombre?: string
}

export const altasEnLaMesa = () => llamarApi<AltaEnLaMesa[]>('/hermanos/admin/altas-en-mesa')

/** «Dar por revisada»: la ficha deja de salir en Solicitudes. */
export const darPorRevisadaLaAltaEnMesa = (id: number) =>
  llamarApi<{ message: string }>(`/hermanos/admin/altas-en-mesa/${id}/revisada`, { method: 'POST' })

/** De quién es un DNI que ya estaba registrado, como lo ve Secretaría. */
export type ConQuienChoca =
  | { tipo: 'cuenta'; nombre: string; apellidos: string }
  | { tipo: 'ficha'; id: number; numeroHermano: number | null; nombre: string; apellidos: string; situacion: 'activo' | 'baja' | 'pendiente'; fechaBaja: string | null }
  | { tipo: 'ya-no-esta' }

/**
 * Un alta por la web con un DNI ya registrado. A quien la mandó se le
 * respondió como a cualquier alta; aquí espera a que Secretaría compruebe
 * quién es y la tramite con el DNI bueno o la descarte. `quien` es «adulto»
 * (quien rellenó el formulario), la posición del menor o `familiar-<posición>`
 * para otro adulto de la familia.
 */
export type QuienEnLaRetenida = 'adulto' | number | `familiar-${number}`

/** Los DNI buenos de una retenida, por persona: lo que espera `tramitar`. */
export interface DnisCorregidos {
  adulto?: string
  menores?: { indice: number; dni: string }[]
  familiares?: { indice: number; dni: string }[]
}

export interface AltaRetenida {
  id: number
  creadaEl: string
  nombre: string
  apellidos: string
  email: string
  telefono: string
  diceQueYaEsHermano: boolean
  personas: { quien: QuienEnLaRetenida; nombre: string; apellidos: string; dni: string | null; fechaNacimiento: string | null; seHaceHermano: boolean }[]
  choques: { quien: QuienEnLaRetenida; motivo: 'dni_de_cuenta' | 'dni_en_el_censo' | 'dni_de_menor_en_el_censo' | 'dni_de_adulto_de_la_familia'; dni: string; con: ConQuienChoca }[]
}

/** Tramitar una retenida con los DNI corregidos: pasa a ser una solicitud normal. */
export function tramitarRetenida(id: number, dnis: DnisCorregidos) {
  return llamarApi<{ message: string }>(`/hermanos/admin/solicitudes/retenidas/${id}/tramitar`, { method: 'POST', json: dnis })
}

/** Descartarla: se borra con sus documentos y no se escribe a nadie. */
export function descartarRetenida(id: number) {
  return llamarApi<{ message: string }>(`/hermanos/admin/solicitudes/retenidas/${id}`, { method: 'DELETE' })
}

/** Descartar una petición de vuelta: la ficha se queda de baja, como estaba. */
export function descartarPeticionVuelta(hermanoId: number) {
  return llamarApi<{ message: string }>(`/hermanos/admin/reactivaciones/${hermanoId}`, { method: 'DELETE' })
}

/**
 * Aprueba la familia de una solicitud: lo pendiente de la cuenta y sus adultos
 * invitados. Si alguno no ha completado lo suyo, el servidor no aprueba nada
 * (409), salvo con `soloListas`: entonces entran los listos y el resto espera.
 */
export function aprobarSolicitud(id: number, soloListas = false) {
  return llamarApi<{ message: string }>(`/hermanos/admin/solicitudes/${id}/aprobar`, { method: 'POST', json: soloListas ? { soloListas } : {} })
}

/** Aparta la solicitud en «Finalizar en Secretaría», o la devuelve a las que hay por atender. */
export function finalizarEnSecretaria(id: number, apartar: boolean) {
  return llamarApi<{ message: string }>(`/hermanos/admin/solicitudes/${id}/secretaria`, { method: apartar ? 'POST' : 'DELETE' })
}

/** Rechaza a una persona de la solicitud, no a la familia entera. */
export function rechazarPersona(hermanoId: number) {
  return llamarApi<{ message: string }>(`/hermanos/admin/solicitudes/fichas/${hermanoId}`, { method: 'DELETE' })
}

/** Manda otra vez la invitación a un adulto invitado; la anterior deja de valer. */
export function reenviarInvitacion(userId: number) {
  return llamarApi<{ message: string }>(`/hermanos/admin/solicitudes/${userId}/reenviar`, { method: 'POST' })
}

export interface DatosDeFichaDeHermano {
  nombre?: string
  primerApellido?: string
  segundoApellido?: string | null
  sexo?: Sexo | null
  estadoCivil?: EstadoCivil | null
  profesion?: string | null
  lugarNacimiento?: string | null
  telefonoFijo?: string | null
  email2?: string | null
  provincia?: string | null
  comunidadAutonoma?: string | null
  pais?: string | null
  boletin?: boolean
  autorizaImagen?: boolean
  fechaBautismo?: string | null
  lugarBautismo?: string | null
  parroquiaBautismo?: string | null
  /** La jura y los padrinos los lleva Secretaría: el hermano no los toca. */
  fechaJura?: string | null
  presentadoPor?: string | null
  presentadoPor2?: string | null
  fechaMedalla?: string | null
  tratamiento?: string | null
  parentesco?: Parentesco
  /** Con su tipo: el servidor comprueba el número según sea DNI, NIE o pasaporte. */
  dni?: string
  tipoDocumento?: TipoDocumento
  fechaNacimiento?: string
  telefono?: string
  email?: string
  direccion?: string
  poblacion?: string
  codigoPostal?: string
  numeroHermano?: number
  esTitular?: boolean
  tieneTunicaPropia?: boolean
  alturaHombro?: number
  puesto?: string
  numeroTunica?: string | null
  numeroTocado?: string | null
  fechaAlta?: string
  /**
   * Solo para CORREGIR la fecha de una ficha que ya está de baja. La ficha no
   * da altas ni bajas (ni `activo`, ni quitar la baja con null): eso va por
   * darDeBajaHermano, reactivarHermano y la aprobación de solicitudes, que
   * asignan o liberan el número, tocan la cuenta y quedan en la auditoría.
   */
  fechaBaja?: string
}

/** Otra ficha de la misma cuenta: el titular o alguien a su cargo. */
export interface FichaDeLaCuenta {
  id: number
  nombre: string
  apellidos: string
  fechaNacimiento: string
  numeroHermano: number | null
  esTitular: boolean
  parentesco: Parentesco | null
  activo: boolean
  fechaBaja: string | null
}

/** La ficha tal como la lee Secretaría: con la cuenta, lo pagado, las papeletas y lo que tiene del ropero. */
export interface FichaDelCenso extends AdminBrother {
  parentesco: Parentesco | null
  /** Null en una ficha del censo importado: la cuenta de custodia no es de nadie y sus demás fichas no son familia. */
  user?: { email: string | null; telefono: string | null; hermanos?: FichaDeLaCuenta[] } | null
  /** Si cuelga de la cuenta de custodia del censo importado, a la espera de saber de quién es. */
  enCensoImportado?: boolean
  /** Un correo nuestro rebotó: a su dirección no le llegan. */
  correoRebota?: { motivo: MotivoRebote; detalle: string | null; desde: string } | null
  recibos?: { id: number; year: number; concepto: string; estado: ReceiptStatus; fechaPago: string | null }[]
  papeletas?: { id: number; year: number; puesto: string; tramo: string | null }[]
  prendas?: { id: number; numero: string; tipo: Prenda['tipo']; talla: string | null }[]
}

export type MotivoRebote = 'REBOTE' | 'INVALIDO' | 'BLOQUEADO' | 'SPAM'

/** Qué le pasa a ese correo, para la ficha: termina la frase «El correo … no recibe nada: …». */
export const MOTIVOS_REBOTE: Record<MotivoRebote, string> = {
  REBOTE: 'el buzón no admite correo (lleno, desactivado…)',
  INVALIDO: 'el buzón no existe: la dirección está mal escrita o se dio de baja',
  BLOQUEADO: 'su servidor de correo rechaza los nuestros',
  SPAM: 'quien lo usa marcó un correo nuestro como no deseado, y ya no recibe el boletín',
}

/** El correo de la ficha vuelve a darse por bueno: el buzón ya funciona. */
export function quitarRebote(id: number) {
  return llamarApi<{ message: string }>(`/hermanos/admin/${id}/correo-rebota`, { method: 'DELETE' })
}

export function fichaDeHermano(id: number) {
  return llamarApi<FichaDelCenso>(`/hermanos/admin/${id}`)
}

/** Lo que cambia en la ficha al subir un documento: el nombre nuevo, que es lo que cambia su dirección. */
export type DocumentoGuardado = Partial<Pick<AdminBrother, 'foto' | 'certificadoBautismo'>>

/** Secretaría pone la foto o la partida de bautismo; la anterior la borra el servidor. */
export async function subirDocumentoDelCenso(id: number, documento: DocumentoDeFicha, fichero: File) {
  const formData = new FormData()
  formData.append(documento === 'foto' ? 'foto' : 'certificadoBautismo', fichero)
  const { data } = await llamarApi<{ message: string; data: DocumentoGuardado }>(`/hermanos/admin/${id}/${documento}`, { method: 'PUT', formData })
  return data
}

export function actualizarHermano(id: number, payload: DatosDeFichaDeHermano) {
  const { dni, tipoDocumento, ...resto } = payload
  return llamarApi<AdminBrother>(`/hermanos/admin/${id}`, {
    method: 'PUT',
    json: { ...resto, ...(dni ? { tipoDocumento: tipoDocumento ?? 'DNI', dni: normalizarDocumento(dni, tipoDocumento ?? 'DNI') } : {}) },
  })
}

/**
 * Da de baja a un hermano con la fecha indicada (AAAA-MM-DD); sin ella, hoy.
 * Por fallecimiento, `fechaDefuncion` es el día en que falleció (sin él, el de la baja).
 */
export function darDeBajaHermano(id: number, fechaBaja: string | undefined, motivo: MotivoBaja, fechaDefuncion?: string) {
  return llamarApi<{ message: string }>(`/hermanos/admin/${id}/baja`, {
    method: 'DELETE',
    json: { ...(fechaBaja ? { fechaBaja } : {}), motivo, ...(motivo === 'FALLECIMIENTO' && fechaDefuncion ? { fechaDefuncion } : {}) },
  })
}

/** Vuelve a dar de alta a un hermano de baja: número nuevo y cuenta con acceso. */
export function reactivarHermano(id: number) {
  return llamarApi<{ message: string }>(`/hermanos/admin/${id}/reactivar`, { method: 'POST' })
}

/**
 * Secretaría emancipa a un dependiente. No lleva contraseña: al hermano le
 * llega un enlace para ponérsela él.
 */
export function emanciparHermano(id: number, payload: { newEmail: string; newDni?: string; newTipoDocumento?: TipoDocumento }) {
  const { newDni, newTipoDocumento, newEmail } = payload
  return llamarApi<{ id: number; email: string; nombre: string }>(`/hermanos/admin/${id}/emancipar`, {
    method: 'POST',
    json: {
      newEmail,
      ...(newDni ? { newTipoDocumento: newTipoDocumento ?? 'DNI', newDni: normalizarDocumento(newDni, newTipoDocumento ?? 'DNI') } : {}),
    },
  })
}

// --- El alta en Secretaría ---

/** Un menor de un alta en Secretaría. Desde los 14 años el documento es obligatorio. */
export interface MenorDeAltaEnSecretaria {
  nombre: string
  primerApellido: string
  segundoApellido?: string
  fechaNacimiento: string
  sexo?: Sexo
  parentesco: Parentesco
  tipoDocumento?: TipoDocumento
  dni?: string
}

export interface AdultoDeAltaEnSecretaria {
  nombre: string
  primerApellido: string
  segundoApellido?: string
  tipoDocumento?: TipoDocumento
  dni: string
  fechaNacimiento: string
  sexo: Sexo
  estadoCivil: EstadoCivil
  telefono: string
  /** Sin correo solo hay ficha: no se le abre cuenta. */
  email?: string
  direccion: string
  poblacion: string
  codigoPostal: string
  provincia: string
  fechaBautismo?: string
  lugarBautismo?: string
  parroquiaBautismo?: string
  pago: { forma: 'EFECTIVO' | 'DOMICILIACION'; iban?: string; titularidad?: TitularidadCuenta; titularCuenta?: string }
}

export type TutorDeAltaEnSecretaria =
  | { hermanoId: number }
  | { nuevo: { nombre: string; primerApellido: string; segundoApellido?: string; tipoDocumento?: TipoDocumento; dni: string; telefono: string; email: string } }

/** Exactamente uno de `adulto` o `tutor`; con tutor, al menos un menor. */
export type CuerpoDeAltaEnSecretaria =
  | { adulto: AdultoDeAltaEnSecretaria; menores?: MenorDeAltaEnSecretaria[] }
  | { tutor: TutorDeAltaEnSecretaria; menores: MenorDeAltaEnSecretaria[] }

/** Qué ha pasado con el correo: de ello depende el aviso con el que se vuelve al censo. */
export type CorreoDelAlta = 'cuenta-nueva' | 'aviso-al-tutor' | 'sin-correo' | 'correo-fallido'

export interface RespuestaDeAltaEnSecretaria {
  hermanoIds: number[]
  titularId: number | null
  correo: CorreoDelAlta
}

/** Da de alta en el acto a quien se presenta en Secretaría: la ficha nace activa, sin pasar por Solicitudes. */
export function darDeAltaEnSecretaria(cuerpo: CuerpoDeAltaEnSecretaria) {
  return llamarApi<RespuestaDeAltaEnSecretaria>('/hermanos/admin/alta', { method: 'POST', json: cuerpo })
}

interface CierreDeHuecos {
  message: string
  asignados: { id: number; numeroHermano: number }[]
}

/** Da número a los hermanos activos que no lo tienen, por antigüedad. No renumera a nadie. */
export function cerrarHuecosDeNumero() {
  return llamarApi<CierreDeHuecos>('/hermanos/admin/cerrar-huecos-numero', { method: 'POST' })
}

// --- El censo en Excel o CSV ---

/** El censo para descargar: solo los activos o también las bajas. Sin datos bancarios. */
export const exportarCenso = (formato: 'xlsx' | 'csv', bajas: boolean) =>
  traerArchivo(`/hermanos/admin/censo/exportar?${new URLSearchParams({ formato, bajas: bajas ? 'si' : 'no' }).toString()}`)

/** Lo que entraría de un fichero del censo, y por qué no entran las filas que no. */
export interface PreviaImportacionCenso {
  filas: number
  importables: number
  /** Titulares de un correo: reciben su propia cuenta, tengan DNI o no. */
  conCuenta: number
  /** Comparten el correo de quien recibe cuenta: cuelgan de ella. */
  aCargo: number
  deBaja: number
  /** Activos sin número en el fichero. */
  sinNumero: number
  /** `automatica`: lo reciben a continuación del último; `no`: el número está oculto y lo pondrá Secretaría. */
  numeracion: 'automatica' | 'no'
  domiciliadas: number
  sinDni: number
  conPuesto: number
  puestoFueraDeCatalogo: number
  /** Cada título de la primera fila y qué dato es; `null` si no se reconoce. */
  columnas: { titulo: string; clave: string | null }[]
  /** Lo que deja la fila fuera. */
  errores: { fila: number; errores: string[] }[]
  /** Lo que se ha corregido o dejado sin rellenar, pero la fila entra. */
  avisos: { fila: number; avisos: string[] }[]
  /** Quien ya está en la base: no entra. */
  yaEnLaBase: { fila: number; nombre: string; motivo: string }[]
  /** Correos compartidos por dos filas o más, con quién lleva la cuenta. */
  grupos: {
    correo: string
    titular: { fila: number; nombre: string; porque: 'marcado' | 'correo' | 'mayor' | 'primero' }
    aCargo: { fila: number; nombre: string }[]
  }[]
  /** Correos con una sola fila (no son un grupo). */
  correosDeUnaFila: number
}

const conFichero = (fichero: File) => {
  const formulario = new FormData()
  formulario.append('fichero', fichero)
  return formulario
}

export const previaImportacionCenso = (fichero: File) =>
  llamarApi<PreviaImportacionCenso>('/hermanos/admin/censo/importar/previa', { method: 'POST', formData: conFichero(fichero) })

export const importarCenso = (fichero: File) =>
  llamarApi<{ message: string; importadas: number }>('/hermanos/admin/censo/importar', { method: 'POST', formData: conFichero(fichero) })

/** Una búsqueda del censo guardada con nombre: sus filtros, como van en la URL. */
interface ListaGuardada { id: number; nombre: string; consulta: string }

export const listasDelCenso = () => llamarApi<ListaGuardada[]>('/hermanos/admin/listas')

/** Con un nombre que ya existe, la sustituye. */
export const guardarListaDelCenso = (nombre: string, consulta: string) =>
  llamarApi<ListaGuardada>('/hermanos/admin/listas', { method: 'POST', json: { nombre, consulta } })

export const borrarListaDelCenso = (id: number) => llamarApi<{ message: string }>(`/hermanos/admin/listas/${id}`, { method: 'DELETE' })
