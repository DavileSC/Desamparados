import { llamarApi, urlDeApi } from './cliente'
import { paramsPagina, type RespuestaPaginada } from './tipos'
import { normalizarDocumento, type TipoDocumento } from '../validacion/identidad'
import { pagoParaLaApi, type PagoAlta, type Parentesco } from './auth'

export type Sexo = 'HOMBRE' | 'MUJER'
export type EstadoCivil = 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO'
export type FormaDePago = 'EFECTIVO' | 'BIZUM' | 'TRANSFERENCIA' | 'TARJETA' | 'DOMICILIACION'
/** Quién es el titular de la cuenta del IBAN, visto desde la ficha. */
export type TitularidadCuenta = 'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA'

export interface ApiProfile {
  id: number
  nombre: string
  /** Los dos juntos, como se enseñan: los compone el servidor desde los sueltos. */
  apellidos: string
  primerApellido: string | null
  segundoApellido: string | null
  /** Puede no tenerlo: un menor pequeño se apunta sin documento. */
  dni: string | null
  /** DNI, NIE o pasaporte; `null` en las fichas de antes de distinguirlos (eran DNI o NIE). */
  tipoDocumento?: TipoDocumento | null
  email: string | null
  telefono: string | null
  direccion: string | null
  poblacion: string | null
  codigoPostal: string | null
  fechaAlta: string
  fechaNacimiento: string
  numeroHermano: number | null
  activo: boolean
  /** `true` en la ficha de la persona que tiene la cuenta; `false` en la de sus tutelados. */
  esTitular: boolean
  /** Qué es para el titular. Null en la suya propia y en las de antes del campo. */
  parentesco: Parentesco | null
  sexo: Sexo | null
  estadoCivil: EstadoCivil | null
  profesion: string | null
  lugarNacimiento: string | null
  telefonoFijo: string | null
  email2: string | null
  provincia: string | null
  comunidadAutonoma: string | null
  pais: string | null
  /** Quiere el boletín de noticias por correo. */
  boletin: boolean
  /** Autoriza publicar las fotos de cultos y salidas en que aparece. */
  autorizaImagen: boolean
  fechaBautismo: string | null
  /** «Bautizado/a en»: la localidad. */
  lugarBautismo: string | null
  parroquiaBautismo: string | null
  /** Los documentos del alta, si los adjuntó (solo el nombre: los descarga Secretaría). */
  foto: string | null
  certificadoBautismo: string | null
  /** Los lleva Secretaría: se ven, no se editan desde aquí. */
  fechaJura: string | null
  presentadoPor: string | null
  presentadoPor2: string | null
  tieneTunicaPropia: boolean
  tunica: string | null
  alturaHombro: number | null
  puesto: string | null
  formaPagoPref: FormaDePago
  /** La cuenta nunca llega entera: «ES•• •••• … 1332». */
  ibanEnmascarado: string | null
  titularCuenta: string | null
  titularidadCuenta: TitularidadCuenta | null
  /** El día en que autorizó la domiciliación con la cuenta de ahora (el mandato). */
  fechaMandato: string | null
  /** La última cuota que se le emitió: cuánto paga al año. */
  cuota: { year: number; importe: number } | null
  /** Si Tesorería ya mandó la remesa al banco: qué día se carga y cuánto. */
  proximoCargo: { fecha: string; importe: number } | null
}

/**
 * La ficha que enseñan «Mi perfil» y su edición: la del titular de la cuenta.
 * El servidor ordena la familia por fecha de nacimiento descendente, así que la
 * primera es la del hijo más pequeño: tomar `data[0]` le enseñaba al tutor la
 * ficha de su hijo como si fuera la suya.
 *
 * Devuelve null cuando no hay ficha propia, que es el caso de quien solo apuntó
 * a menores a su cargo: entonces «Mi perfil» enseña los datos de la cuenta, y
 * las fichas de los menores viven en «Mi familia», que es donde se esperan.
 */
export function fichaPropia(fichas: ApiProfile[]): ApiProfile | null {
  return fichas.find((ficha) => ficha.esTitular) ?? null
}

/** Las de quienes están a su cargo, que es todo lo que no es su propia ficha. */
export function fichasACargo(fichas: ApiProfile[]): ApiProfile[] {
  return fichas.filter((ficha) => !ficha.esTitular)
}

/**
 * Las dos pantallas de perfil no listan fichas: eligen una —la del titular— para
 * mostrarla o editarla. Un selector paginado es mala interfaz, y con una página
 * corta el hermano con varias fichas dejaría de poder llegar a alguna, así que
 * piden la familia entera de una vez. Cincuenta es más de lo que ninguna
 * familia tendrá y queda por debajo del tope del servidor, que son cien.
 */
export const FICHAS_POR_FAMILIA = 50

export function misFichas(
  pagina: { pagina: number; porPagina: number } = { pagina: 1, porPagina: FICHAS_POR_FAMILIA },
) {
  return llamarApi<RespuestaPaginada<ApiProfile>>(`/hermanos/mis-perfiles?${paramsPagina(pagina)}`)
}

/**
 * Lo que se cambia de una ficha desde «Mi perfil», apartado a apartado: solo
 * van los campos del apartado que se guarda. `null` vacía un dato opcional.
 * Los apellidos van por separado: el servidor compone los dos juntos.
 */
export type CambiosDeFicha = Partial<{
  nombre: string
  primerApellido: string
  segundoApellido: string | null
  fechaNacimiento: string
  dni: string
  tipoDocumento: TipoDocumento
  sexo: Sexo | null
  estadoCivil: EstadoCivil | null
  profesion: string | null
  lugarNacimiento: string | null
  parentesco: Parentesco
  email: string
  email2: string | null
  telefono: string
  telefonoFijo: string | null
  direccion: string
  codigoPostal: string
  poblacion: string
  provincia: string | null
  comunidadAutonoma: string | null
  pais: string | null
  boletin: boolean
  autorizaImagen: boolean
  fechaBautismo: string | null
  lugarBautismo: string | null
  parroquiaBautismo: string | null
  formaPagoPref: FormaDePago
  iban: string | null
  titularCuenta: string | null
  titularidadCuenta: TitularidadCuenta | null
}>

export function actualizarFicha(id: number, cambios: CambiosDeFicha) {
  const { dni, tipoDocumento, ...resto } = cambios
  // El número y su tipo viajan juntos: el servidor comprueba uno con el otro.
  return llamarApi<{ message: string; data: ApiProfile }>(`/hermanos/mis-perfiles/${id}`, {
    method: 'PUT',
    json: { ...resto, ...(dni ? { tipoDocumento: tipoDocumento ?? 'DNI', dni: normalizarDocumento(dni, tipoDocumento ?? 'DNI') } : {}) },
  })
}

export type DocumentoDeFicha = 'foto' | 'certificado-bautismo'

/**
 * Dónde se ve el documento de una ficha propia o a cargo. La cookie de sesión
 * va sola (mismo dominio), así que vale para un `<img src>` o un enlace. El
 * servidor no deja cachearlo; `version` (el nombre guardado, que cambia con
 * cada subida) solo evita que el navegador enseñe la foto vieja tras cambiarla.
 */
export const urlDocumentoDeFicha = (id: number, documento: DocumentoDeFicha, version?: string | null) =>
  urlDeApi(`/hermanos/mis-perfiles/${id}/${documento}${version ? `?v=${encodeURIComponent(version)}` : ''}`)

/** Pone la foto o el certificado de bautismo; el anterior lo borra el servidor. */
export function subirDocumentoDeFicha(id: number, documento: DocumentoDeFicha, fichero: File) {
  const formData = new FormData()
  formData.append(documento === 'foto' ? 'foto' : 'certificadoBautismo', fichero)
  return llamarApi<{ message: string; data: { foto?: string; certificadoBautismo?: string } }>(
    `/hermanos/mis-perfiles/${id}/${documento}`,
    { method: 'PUT', formData },
  )
}

/** Lo que la cuenta ya sabe de quien se hace hermano: el formulario lo trae escrito. */
export interface DatosDeLaCuenta {
  nombre: string
  primerApellido: string
  segundoApellido: string
  /** No se cambia: es como el servidor sabe que la ficha es la suya. */
  dni: string | null
  tipoDocumento?: TipoDocumento | null
  telefono: string | null
  email: string
  yaTieneFicha: boolean
}

export function datosDeLaCuenta() {
  return llamarApi<DatosDeLaCuenta>('/hermanos/mi-familia/datos-de-la-cuenta')
}

export interface DatosDeFichaPropia {
  nombre: string
  primerApellido: string
  segundoApellido: string
  fechaNacimiento: string
  dni: string
  /** El de la cuenta, como el número. */
  tipoDocumento?: TipoDocumento | null
  sexo: 'HOMBRE' | 'MUJER'
  estadoCivil: EstadoCivil
  fechaBautismo: string
  lugarBautismo: string
  parroquiaBautismo: string
  autorizaImagen: boolean
  boletin: boolean
  pago: PagoAlta
  certificadoBautismo: File | null
  foto: File | null
}

/**
 * Hacerse hermano desde «Mi familia», para quien tiene cuenta sin ficha propia
 * (la abrió solo para gestionar a otros, o es un cargo). Pide lo mismo que
 * «Hazte hermano» salvo lo que ya tiene la cuenta, y nace pendiente de Secretaría.
 * Va en multipart, como el alta pública, por el certificado y la foto.
 *
 * A los familiares no se les apunta por aquí: van por el alta familiar
 * (`altaDesdeLaCuenta`).
 */
export function crearFichaPropia({ certificadoBautismo, foto, pago, ...datos }: DatosDeFichaPropia) {
  const texto = (valor: string) => (valor.trim() ? valor.trim() : undefined)
  const cuerpo = {
    nombre: datos.nombre.trim(),
    primerApellido: datos.primerApellido.trim(),
    segundoApellido: texto(datos.segundoApellido),
    fechaNacimiento: datos.fechaNacimiento,
    ...(datos.tipoDocumento ? { tipoDocumento: datos.tipoDocumento } : {}),
    dni: normalizarDocumento(datos.dni, datos.tipoDocumento ?? 'DNI'),
    sexo: datos.sexo,
    estadoCivil: datos.estadoCivil,
    fechaBautismo: datos.fechaBautismo,
    lugarBautismo: texto(datos.lugarBautismo),
    parroquiaBautismo: texto(datos.parroquiaBautismo),
    aceptarPolitica: true,
    autorizaImagen: datos.autorizaImagen,
    boletin: datos.boletin,
    pago: pagoParaLaApi(pago),
  }
  const formulario = new FormData()
  // JSON.stringify deja fuera los undefined: los opcionales vacíos no viajan.
  formulario.append('datos', JSON.stringify(cuerpo))
  if (foto) formulario.append('foto', foto)
  if (certificadoBautismo) formulario.append('certificadoBautismo', certificadoBautismo)
  return llamarApi<ApiProfile>('/hermanos/mis-perfiles', { method: 'POST', formData: formulario })
}

/**
 * Darle cuenta propia a quien ya tiene 18: la ficha se separa de esta cuenta y
 * pasa a ser suya, con su correo y su contraseña. A partir de ahí, quien la
 * gestionaba deja de verla.
 */
export function emanciparFicha(id: number, payload: { newEmail: string; newPassword: string; newDni?: string; newTipoDocumento?: TipoDocumento }) {
  return llamarApi<{ message: string }>(`/hermanos/mis-perfiles/${id}/emancipar`, {
    method: 'POST',
    json: {
      newEmail: payload.newEmail,
      newPassword: payload.newPassword,
      ...(payload.newDni
        ? { newTipoDocumento: payload.newTipoDocumento ?? 'DNI', newDni: normalizarDocumento(payload.newDni, payload.newTipoDocumento ?? 'DNI') }
        : {}),
    },
  })
}
