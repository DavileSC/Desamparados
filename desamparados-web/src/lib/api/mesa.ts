import { llamarApi, traerArchivo } from './cliente'
import { guardarEnDisco } from './datos'
import type { ReceiptStatus } from './procesion'
import type { MetodoPago } from './contabilidad'
import { deLaSalida } from './procesion'
import { normalizarDocumento, type TipoDocumento } from '../validacion/identidad'

/**
 * La mesa de reparto por zonas: Apuntar inscribe sin puesto ni cobro,
 * Tesorería cobra (o perdona las cuotas) y Túnicas da el puesto y la ropa, que
 * es cuando nace la papeleta. Después de la salida, Devolución recibe la ropa: todo lo
 * prestado vuelve al ropero. Cada ordenador se entera de lo que hacen los otros por un
 * canal en vivo (`URL_EVENTOS_MESA`).
 *
 * Las operaciones que mueven algo llevan una `clave` que el ordenador genera
 * al abrirlas y repite si reintenta: si la WiFi se corta después de cobrar,
 * volver a pulsar no cobra dos veces.
 */

export type Situacion = 'activo' | 'baja' | 'pendiente'
export type OrigenTunica = 'ROPERO' | 'PROPIA' | 'NINGUNA'
export type TipoRopa = 'TUNICA' | 'CAPIROTE' | 'FARAONA'
/**
 * `apuntar`: quien no está apuntado ni tiene papeleta en esa salida (de baja
 * sale igual, con su situación). `reparto`: Tesorería, quien aún no ha
 * recogido (apuntado o no).
 */
export type ZonaDeBusqueda = 'apuntar' | 'reparto' | 'inscripcion' | 'tesoreria' | 'tunicas' | 'devolucion' | 'todas'
/** Qué pasa con el cíngulo de una papeleta. Los cíngulos no van numerados: se cuentan. */
export type Cingulo = 'PRESTADO' | 'DEBIDO' | 'PROPIO' | 'NINGUNO' | 'DEVUELTO'
/** Lo que la mesa elige al dar la ropa (DEVUELTO lo pone la devolución). */
export type CinguloEnMesa = Exclude<Cingulo, 'DEVUELTO'>

/** Los cíngulos del ropero. */
export interface RecuentoDeCingulos {
  /** Los que tiene el Grupo. */
  total: number
  /** Prestados y sin devolver. */
  prestados: number
  /** Los que quedan para prestar. */
  enElRopero: number
  /** A quien se le deben porque no quedaban. */
  debidos: number
}
export type MetodoEnMesa = Exclude<MetodoPago, 'DOMICILIACION'>

export interface PersonaEncontrada {
  id: number
  nombre: string
  apellidos: string
  fechaNacimiento: string
  numeroHermano: number | null
  situacion: Situacion
  /** Si ya está apuntado a la salida: con la solicitud pendiente, o ya recogida. */
  apuntado: { puesto: string | null; recogida: boolean } | null
  /** Sin cuenta, en el censo importado: no puede ser tutora de un menor. */
  enCensoImportado?: boolean
}

export interface Esperado {
  citaId: number
  id: number
  nombre: string
  apellidos: string
  fechaNacimiento: string
}

export interface CuotaPendiente {
  id: number
  year: number
  concepto: string
  importe: number
  estado: ReceiptStatus
}

export interface Requisitos {
  /** Lo de la salida (la cuota de salida o el donativo) está pagado o no hay nada que pagar. */
  salidaPagada: boolean
  /** Lo que falta de la salida, en euros. */
  salidaPendiente: number
  cuotasPendientes: CuotaPendiente[]
  cuotasEnElBanco: CuotaPendiente[]
  totalPendiente: number
  puedeRecoger: boolean
  motivos: string[]
}

/** Lo que pidió (en su área o en Inscripción) y aún no ha recogido. */
export interface SolicitudDeLaMesa {
  id: number
  /** Null si se apuntó en su área sin puesto del año pasado: se le da en Túnicas. */
  puesto: string | null
  observaciones: string | null
  origen: 'WEB' | 'MESA'
  /** La voluntad que dijo dar (Rosario). */
  donativo: number | null
  /** Lo que falta pagar de la salida. */
  pendiente: number
  /** Lo de la salida ya saldado (pagado o perdonado). Con la cuota a 0, `pendiente` es 0 sin estarlo. */
  cobrada: boolean
  /** Cómo se llamará su recibo al cobrarlo. */
  concepto: string
  cita: { fecha: string; horaInicio: string } | null
}

/** La papeleta, que nace al recoger en Túnicas. */
export interface PapeletaDeLaMesa {
  id: number
  year: number
  puesto: string
  /** Lo que había pedido, si lo pidió. */
  puestoPedido: string | null
  tramo: string | null
  observaciones: string | null
  numTunicaAsignada: string | null
  numCapiroteAsignado: string | null
  numFaraonaAsignada: string | null
  origenTunica: OrigenTunica | null
  cingulo: Cingulo | null
  recibo: { id: number; concepto: string; importe: number; estado: ReceiptStatus; metodoPago: MetodoPago | null; tipo: string }
}

/** Una prenda numerada del ropero que la persona tiene sin devolver. */
export interface PrendaPrestada {
  id: number
  tipo: string
  numero: string
  talla: string | null
  fechaAsignacion: string | null
}

export interface FichaDeMesa {
  id: number
  nombre: string
  primerApellido: string | null
  segundoApellido: string | null
  apellidos: string
  fechaNacimiento: string
  sexo: 'HOMBRE' | 'MUJER' | null
  /**
   * Con `contactoCompleto: false` (quien no lleva el censo: Tesorería,
   * Albacería), enmascarados: «••••••927», «vi•••@dominio.es». Sirven para
   * confirmar con la persona delante, no para llamar ni para corregirlos.
   */
  telefono: string | null
  email: string | null
  /** `null` también cuando quien pide no lleva el censo: no se le enseña. */
  dni: string | null
  tipoDocumento?: TipoDocumento | null
  /** Si el DNI y el contacto van enteros. Sin ellos, la mesa no deja corregir el teléfono ni el correo (el servidor da 403). */
  contactoCompleto: boolean
  numeroHermano: number | null
  esTitular: boolean
  situacion: Situacion
  tieneTunicaPropia: boolean
  /** En centímetros. */
  alturaHombro: number | null
  puesto: string | null
  /** La ropa del año pasado (de la importación) y la numeración nueva de la ficha. */
  tallaAntigua?: string | null
  tunicaAntigua?: string | null
  tocadoAntiguo?: string | null
  tallaNueva?: string | null
  tunicaNueva?: string | null
  tocadoNuevo?: string | null
  /** El slug de la salida. */
  salida: string
  year: number
  /** Lo que tiene del ropero sin devolver. */
  prendas: PrendaPrestada[]
  /** Sus cíngulos sin devolver, por la papeleta con que se le prestaron. */
  cingulosSinDevolver: { papeletaId: number; year: number }[]
  cingulos: RecuentoDeCingulos
  solicitud: SolicitudDeLaMesa | null
  papeleta: PapeletaDeLaMesa | null
  requisitos: Requisitos
  /** Las otras fichas de la cuenta con cuotas por pagar: la familia suele pagar junta. */
  familia: { id: number; nombre: string; apellidos: string; cuotasPendientes: CuotaPendiente[] }[]
  anterior: {
    year: number
    puesto: string
    origenTunica: OrigenTunica | null
    numTunicaAsignada: string | null
    numCapiroteAsignado: string | null
    numFaraonaAsignada: string | null
    cingulo: Cingulo | null
  } | null
  propuesta: {
    puesto: string
    /** `porTalla`: no tenía una en casa ni estaba libre la de antes; esta la elige su altura al hombro. */
    tunica: { origen: OrigenTunica; numero: string | null; porTalla?: boolean }
    capirote: string | null
    faraona: string | null
    /** El que va con la túnica: la mesa lo cambia a «se le debe» si no quedan. */
    cingulo: 'PRESTADO' | 'PROPIO' | 'NINGUNO'
  }
  /** La cuota de la salida; null en las de donativo. */
  cuotaSalida: number | null
  /**
   * `sin-cuenta`: la cuenta que gestiona la ficha (la propia o la del tutor)
   * nunca puso contraseña. De ahí se sabe si Apuntar ofrece la invitación.
   */
  cuentaWeb: 'sin-cuenta' | 'activa'
  /** Sin cuenta y con correo a donde mandar la invitación: la casilla solo sale si es true. */
  invitable: boolean
  /** «En 2026 salió de X», como dato en Apuntar. */
  salidaAnterior: { anio: number; puesto: string } | null
  /**
   * La cuota de hermano del año de la mesa, por su edad el 1 de enero.
   * `importe` es null mientras Tesorería no lo ponga; `emitida`, que ya tiene
   * recibo de ese año (y entonces, si lo debe, va en `requisitos`).
   */
  cuotaDelAnio: CuotaDelAnio
}

export interface CuotaDelAnio {
  year: number
  edad: number
  tramo: 'MAYOR_DE_11' | 'HASTA_11'
  importe: number | null
  emitida: boolean
}

export interface PrendaDelRopero {
  id: number
  numero: string
  talla: string | null
  estado: 'DISPONIBLE' | 'PRESTADA' | 'LAVADO' | 'TALLER' | 'BAJA'
  hermano: { id: number; nombre: string; apellidos: string } | null
  /** Quién la lleva en su papeleta de este año, si alguien: no se repite en la misma procesión. */
  enPapeleta?: { id: number; nombre: string; apellidos: string } | null
}

export type EstadoEnLaMesa = 'por-pagar' | 'lista' | 'recogida'

/** Una fila del listado: una solicitud sin recoger, o una papeleta ya recogida. */
export interface Apuntado {
  tipo: 'solicitud' | 'papeleta'
  id: number
  /** Null en una solicitud sin puesto todavía. */
  puesto: string | null
  puestoPedido: string | null
  tramo: string | null
  observaciones: string | null
  createdAt: string
  numTunicaAsignada: string | null
  numCapiroteAsignado: string | null
  numFaraonaAsignada: string | null
  origenTunica: OrigenTunica | null
  cingulo: Cingulo | null
  /** Lo pagado por la salida, si hay recibo. */
  pagado: { importe: number; estado: ReceiptStatus; metodoPago: MetodoPago | null } | null
  estado: EstadoEnLaMesa
  /** Lo que le falta por pagar, en euros. */
  pendiente: number
  hermano: {
    id: number
    nombre: string
    apellidos: string
    fechaNacimiento: string
    /** Enmascarados para quien no lleva el censo («••••••927»): no valen para llamar ni escribir. */
    telefono: string | null
    email: string | null
    alturaHombro: number | null
    numeroHermano: number | null
  }
}

export interface Apuntados {
  year: number
  /** El slug de la salida. */
  salida: string
  apuntados: Apuntado[]
  /** Cuántos recogieron sin cíngulo porque no quedaban. */
  faltanCingulos: number
  puestos: { puesto: string; total: number }[]
  /** Los apuntados sin puesto todavía: cuentan en «Todos». */
  sinPuesto: number
}

/** Quien tiene algo del ropero sin devolver, y qué. */
export interface SinDevolver {
  hermano: { id: number; nombre: string; apellidos: string; fechaNacimiento: string; numeroHermano: number | null; telefono: string | null }
  prendas: { id: number; tipo: string; numero: string; fechaAsignacion: string | null }[]
  cingulos: { id: number; year: number }[]
}

export interface EnCola {
  solicitudId: number
  hermano: { id: number; nombre: string; apellidos: string; fechaNacimiento: string; numeroHermano: number | null }
  puesto: string | null
  /** De dónde viene: la pidió por la web, la apuntó Apuntar o es un alta nueva hecha en la mesa. */
  origen: 'web' | 'apuntar' | 'alta'
  conCitaHoy: boolean
  totalPendiente: number
  /** Lo pendiente más la cuota de hermano del año si aún no tiene recibo: lo que se le cobrará. */
  debe: number
  motivos: string[]
  puedeRecoger: boolean
}

export interface Colas {
  /** El slug de la salida. */
  salida: string
  year: number
  porCobrar: EnCola[]
  porRecoger: EnCola[]
}

/**
 * Quién ve el censo entero en la mesa (`esDelCensoEnMesa` del backend): busca
 * por un trozo de cualquier dato, ve el documento y el contacto, los corrige y
 * da de alta. Desde el 13-12-2026 también Tesorería y Albacería, que usan la
 * pestaña Apuntar. Activar o aprobar sigue siendo solo de Administración y
 * Secretaría (`piezas.tsx`).
 */
export const llevaElCensoEnMesa = (rol: string) => ['ADMIN', 'SECRETARIA', 'TESORERIA', 'ALBACERIA', 'MESA_APUNTAR'].includes(rol)

/** Quién puede apuntar sin cobrar ni dar puesto: la pestaña Apuntar. */
export const puedeApuntarEnMesa = llevaElCensoEnMesa

/** La invitación al área de hermanos que se manda al apuntar o dar de alta: `encolada` sale por correo; `no`, no salió (Secretaría se la manda luego). */
export type ResultadoInvitacion = 'encolada' | 'no'

/** El canal en vivo de la mesa (eventos del servidor). */
export const URL_EVENTOS_MESA = `${(import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '')}/procesion/admin/mesa/eventos`

/** La salida va siempre: el servidor no supone ninguna. */
const conSalida = (salida: string, params = new URLSearchParams()) => {
  params.set('salida', salida)
  return `?${params.toString()}`
}

export function apuntados(salida: string, filtro: { q?: string; puesto?: string; faltaCingulo?: boolean } = {}) {
  const params = new URLSearchParams()
  if (filtro.q) params.set('q', filtro.q)
  if (filtro.puesto) params.set('puesto', filtro.puesto)
  if (filtro.faltaCingulo) params.set('faltaCingulo', '1')
  return llamarApi<Apuntados>(`/procesion/admin/mesa/apuntados${conSalida(salida, params)}`)
}

export function buscarPersonas(q: string, salida: string, zona: ZonaDeBusqueda = 'todas') {
  const params = new URLSearchParams({ q, zona })
  return llamarApi<PersonaEncontrada[]>(`/procesion/admin/mesa/personas${conSalida(salida, params)}`)
}

export function esperadosHoy(salida: string) {
  return llamarApi<Esperado[]>(`/procesion/admin/mesa/esperados${conSalida(salida)}`)
}

export function fichaDeMesa(id: number, salida: string) {
  return llamarApi<FichaDeMesa>(`/procesion/admin/mesa/personas/${id}${conSalida(salida)}`)
}

export function colasDeLaMesa(salida: string) {
  return llamarApi<Colas>(`/procesion/admin/mesa/colas${conSalida(salida)}`)
}

export function sinDevolver() {
  return llamarApi<SinDevolver[]>('/procesion/admin/mesa/sin-devolver')
}

export function cingulosDeLaMesa() {
  return llamarApi<RecuentoDeCingulos>('/procesion/admin/mesa/cingulos')
}

export function prendasDelRopero(tipo: TipoRopa, q: string, salida: string) {
  return llamarApi<PrendaDelRopero[]>(`/procesion/admin/mesa/prendas?tipo=${tipo}&q=${encodeURIComponent(q)}&${deLaSalida(salida)}`)
}

export interface DatosDeAlta {
  nombre: string
  primerApellido: string
  segundoApellido?: string
  fechaNacimiento: string
  sexo?: 'HOMBRE' | 'MUJER'
  telefono?: string
  email?: string
  /** Con su tipo: el servidor comprueba el número según sea DNI, NIE o pasaporte. */
  tipoDocumento?: TipoDocumento
  dni?: string
  /** Mandarle la invitación al área (la del primer acceso, 14 días). */
  invitar?: boolean
  /** El slug de la salida: con él, en la misma operación se apunta sin puesto y pasa a Tesorería. */
  salida?: string
  parentesco?: 'HIJO' | 'SOBRINO' | 'NIETO' | 'AHIJADO' | 'OTRO'
  tutorHermanoId?: number
  tutorNuevo?: { nombre: string; primerApellido: string; segundoApellido?: string; tipoDocumento?: TipoDocumento; dni: string; telefono: string; email: string }
}

/** El número, escrito como lo guarda el servidor, y siempre con su tipo. */
const documento = (dni: string, tipo: TipoDocumento = 'DNI') => ({ tipoDocumento: tipo, dni: normalizarDocumento(dni, tipo) })

export function darDeAltaEnMesa({ dni, tipoDocumento, tutorNuevo, ...datos }: DatosDeAlta) {
  return llamarApi<{
    id: number; numeroHermano: number | null; nombre: string; apellidos: string
    invitacion: ResultadoInvitacion
    /** La solicitud creada, si se mandó `salida`. */
    solicitud?: { solicitudId: number } | null
  }>('/procesion/admin/mesa/personas', {
    method: 'POST',
    json: {
      ...datos,
      ...(dni ? documento(dni, tipoDocumento) : {}),
      ...(tutorNuevo ? { tutorNuevo: { ...tutorNuevo, ...documento(tutorNuevo.dni, tutorNuevo.tipoDocumento) } } : {}),
    },
  })
}

export interface CorreccionDeFicha {
  nombre?: string
  primerApellido?: string
  segundoApellido?: string | null
  fechaNacimiento?: string
  telefono?: string | null
  email?: string | null
  tipoDocumento?: TipoDocumento
  dni?: string
  alturaHombro?: string | null
}

export function corregirFicha(id: number, datos: CorreccionDeFicha) {
  return llamarApi<{ cambiados: number }>(`/procesion/admin/mesa/personas/${id}`, { method: 'PATCH', json: datos })
}

export function activarPersona(id: number) {
  return llamarApi<{ message: string }>(`/procesion/admin/mesa/personas/${id}/activar`, { method: 'POST' })
}

// --- Las zonas ---

interface Inscripcion {
  hermanoId: number
  /** El slug de la salida. */
  salida: string
  /** Sin él, la solicitud queda sin puesto: se lo da Túnicas. */
  puesto?: string
  observaciones?: string
  donativo?: number
  alturaHombro?: string
  /** Mandarle la invitación al área, si su cuenta lo admite. */
  invitar?: boolean
  clave: string
}

export function inscribirEnMesa(datos: Inscripcion) {
  return llamarApi<{ solicitudId: number; puesto: string | null; requisitos: Requisitos; invitacion: ResultadoInvitacion }>(
    '/procesion/admin/mesa/inscribir', { method: 'POST', json: datos },
  )
}

interface Cobro {
  hermanoId: number
  /** Cuotas por cobrar. */
  reciboIds: number[]
  /** Lo de la salida de una solicitud; `importe`, lo que se cobra (el donativo al final, o la cuota de salida escrita). */
  solicitudes?: { solicitudId: number; importe?: number }[]
  /** La cuota de hermano del año, si aún no tiene recibo: nace cobrada. */
  cuotaDelAnio?: { year: number; importe: number }
  metodoPago: MetodoEnMesa
  clave: string
}

export function cobrarEnMesa(datos: Cobro) {
  return llamarApi<{ cobrados: { id: number; concepto: string; importe: number }[]; total: number; repetida: boolean }>(
    '/procesion/admin/mesa/cobrar', { method: 'POST', json: datos },
  )
}

export function perdonarCuotas(datos: { reciboIds: number[]; motivo?: string; clave: string }) {
  return llamarApi<{ perdonadas: { id: number; concepto: string }[]; repetida: boolean }>('/procesion/admin/mesa/perdonar', { method: 'POST', json: datos })
}

interface Entrega {
  solicitudId: number
  puesto?: string
  origenTunica?: OrigenTunica
  numTunicaAsignada?: string
  numCapiroteAsignado?: string
  numFaraonaAsignada?: string
  crearPrendas?: TipoRopa[]
  cingulo?: CinguloEnMesa
  alturaHombro?: string
  /** Solo los que cambian respecto a la ficha; vacío la deja sin dato. */
  tallaNueva?: string
  tunicaNueva?: string
  tocadoNuevo?: string
  observaciones?: string
  clave: string
}

export function entregarEnMesa(datos: Entrega) {
  return llamarApi<{ papeletaId: number; puesto: string; numTunicaAsignada: string | null; cingulo: Cingulo | null; repetida: boolean }>(
    '/procesion/admin/mesa/entregar', { method: 'POST', json: datos },
  )
}

interface Devolucion {
  hermanoId: number
  /** Las prendas que devuelve; `rota`, si hay que arreglarla. */
  prendas: { id: number; rota?: boolean }[]
  /** Las papeletas cuyo cíngulo devuelve. */
  cingulos: number[]
  clave: string
}

export function devolverEnMesa(datos: Devolucion) {
  return llamarApi<{ prendas: { id: number; numero: string; estado: string }[]; cingulos: number; repetida: boolean }>(
    '/procesion/admin/mesa/devolver', { method: 'POST', json: datos },
  )
}

interface CambiosDePapeleta {
  puesto?: string
  observaciones?: string | null
  origenTunica?: OrigenTunica
  numTunicaAsignada?: string | null
  numCapiroteAsignado?: string | null
  numFaraonaAsignada?: string | null
  crearPrendas?: TipoRopa[]
  cingulo?: CinguloEnMesa
}

export function corregirPapeleta(id: number, cambios: CambiosDePapeleta) {
  return llamarApi<{ id: number }>(`/procesion/admin/papeletas/${id}`, { method: 'PATCH', json: cambios })
}

export function corregirSolicitud(id: number, cambios: { puesto?: string; observaciones?: string | null; donativo?: number }) {
  return llamarApi<{ id: number }>(`/procesion/admin/solicitudes/${id}`, { method: 'PATCH', json: cambios })
}

export function cancelarSolicitud(id: number) {
  return llamarApi<{ message: string }>(`/procesion/admin/solicitudes/${id}`, { method: 'DELETE' })
}

export function anularPapeleta(id: number) {
  return llamarApi<{ message: string }>(`/procesion/admin/papeletas/${id}/anular`, { method: 'DELETE' })
}

/**
 * Abre la papeleta en A4 en otra pestaña para imprimirla en la mesa. La
 * pestaña se abre ya, en el mismo clic, porque el navegador bloquea las que
 * nacen después de esperar al servidor; si aun así la bloquea, se descarga.
 */
export async function imprimirPapeleta(papeletaId: number) {
  const ventana = window.open('', '_blank')
  try {
    const archivo = await traerArchivo(`/procesion/admin/papeletas/${papeletaId}/pdf`)
    if (ventana) ventana.location.href = URL.createObjectURL(archivo.blob)
    else guardarEnDisco(archivo, `papeleta-${papeletaId}.pdf`)
  } catch (e) {
    ventana?.close()
    throw e
  }
}
