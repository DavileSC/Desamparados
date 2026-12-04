import { z, type RefinementCtx } from 'zod'
import { contrasenaNueva } from '../../../lib/politicaDeContrasena'
import { hoy as hoyAqui } from '../../../lib/fechas'
import {
  ESPERADO_DOCUMENTO, TIPOS_DOCUMENTO, documentoValido, esTelefonoValido, esCodigoPostalValido, esTextoValido, esIbanValido,
  normalizarDocumento, type TipoDocumento,
} from '../../../lib/validacion/identidad'

/**
 * Las mismas reglas que aplica el servidor (`lib/validacion/identidad.ts`).
 * Antes eran más flojas y el alta se caía con un 400 que no decía qué campo
 * fallaba: el navegador daba por bueno lo que el servidor rechazaba.
 */
export const textoLibre = (etiqueta: string) =>
  z.string().refine(esTextoValido, `${etiqueta} es obligatorio y no puede llevar < ni >`)

/** Un texto que puede ir vacío (el segundo apellido), pero sin < ni >. */
export const textoOpcional = (etiqueta: string) =>
  z.string().refine((valor) => !/[<>]/.test(valor), `${etiqueta} no puede llevar < ni >`)

/**
 * Los tres caminos del alta. Lo primero que se pregunta, porque ordena todo lo
 * demás: qué pantallas salen y en qué orden.
 */
const CAMINOS = ['HERMANO', 'HERMANO_Y_MENORES', 'SOLO_MENORES'] as const
export type Camino = (typeof CAMINOS)[number]

/** Si el camino trae familia, hay una pantalla para apuntarla. */
export const conMenores = (camino: Camino) => camino !== 'HERMANO'
/** Y si quien la manda se hace hermano, tiene ficha propia: sexo, estado civil, bautismo y documentos. */
export const conFichaPropia = (camino: Camino) => camino !== 'SOLO_MENORES'

export const MAXIMO_MENORES = 8
/** Los otros adultos que caben en un alta (`MAXIMO_ADULTOS_POR_ALTA` en el servidor). */
export const MAXIMO_ADULTOS = 6

/** Años cumplidos a día de hoy. La misma cuenta que hace el servidor. */
export function aniosCumplidos(fechaNacimiento: string, hoy = new Date()): number {
  const nacimiento = new Date(`${fechaNacimiento}T00:00:00`)
  let edad = hoy.getFullYear() - nacimiento.getFullYear()
  const mes = hoy.getMonth() - nacimiento.getMonth()
  if (mes < 0 || (mes === 0 && hoy.getDate() < nacimiento.getDate())) edad -= 1
  return edad
}

export const MAYORIA_DE_EDAD = 18

export const SEXOS = ['HOMBRE', 'MUJER'] as const
export const ESTADOS_CIVILES = ['SOLTERO', 'CASADO', 'PAREJA_DE_HECHO', 'SEPARADO', 'DIVORCIADO', 'VIUDO'] as const

/**
 * Los dos documentos que se adjuntan. Las mismas reglas que el servidor
 * (`alta-documentos.middleware.ts`), que además los mira por su contenido.
 * Sin Word: un .doc puede llevar macros, y una partida fotografiada vale igual.
 */
export const DOCUMENTOS_ALTA = {
  foto: { extensiones: ['.jpg', '.jpeg', '.png'], megas: 5, tipos: 'JPG o PNG', ayuda: 'JPG o PNG. Una foto de frente, como la del DNI.' },
  certificadoBautismo: { extensiones: ['.pdf', '.jpg', '.jpeg', '.png'], megas: 10, tipos: 'PDF o una foto', ayuda: 'PDF o una foto legible del papel.' },
} as const

export const documento = (cual: keyof typeof DOCUMENTOS_ALTA, nombre: string) => {
  const reglas = DOCUMENTOS_ALTA[cual]
  return z.custom<File | null>((valor) => valor === null || valor instanceof File)
    .refine(
      (fichero) => !fichero || (reglas.extensiones as readonly string[]).some((ext) => fichero.name.toLowerCase().endsWith(ext)),
      `${nombre} tiene que ser ${reglas.tipos}`,
    )
    .refine((fichero) => !fichero || fichero.size <= reglas.megas * 1024 * 1024, `${nombre} pesa más de ${reglas.megas} MB`)
}

const tipoDocumento = z.enum(TIPOS_DOCUMENTO)
const sinElegir = z.literal('')

/** Lo que tiene cualquier persona del alta: bautismo (opcional) y sus dos documentos. */
const bautismoShape = {
  fechaBautismo: z.string(),
  lugarBautismo: textoOpcional('El lugar de bautismo'),
  parroquiaBautismo: textoOpcional('La parroquia'),
  foto: documento('foto', 'La foto'),
  certificadoBautismo: documento('certificadoBautismo', 'La partida'),
}

/** Bautismo: no obligatorio; si se da la fecha, ni antes del nacimiento ni después de hoy. */
function revisarBautismo(datos: { fechaBautismo: string; fechaNacimiento: string }, ctx: RefinementCtx, ruta: (string | number)[] = []) {
  if (!datos.fechaBautismo) return
  if (datos.fechaBautismo > hoyAqui() || (datos.fechaNacimiento && datos.fechaBautismo < datos.fechaNacimiento)) {
    ctx.addIssue({ code: 'custom', path: [...ruta, 'fechaBautismo'], message: 'No puede ser anterior al nacimiento ni posterior a hoy' })
  }
}

/** El número, comprobado según su tipo. Sin tipo (un menor sin documento), nada. */
function revisarDocumento(datos: { tipoDocumento: TipoDocumento | ''; dni: string }, ctx: RefinementCtx, ruta: (string | number)[] = [], obligatorio = true) {
  if (!datos.tipoDocumento) {
    if (obligatorio) ctx.addIssue({ code: 'custom', path: [...ruta, 'tipoDocumento'], message: 'Elige el tipo de documento' })
    else if (datos.dni.trim()) ctx.addIssue({ code: 'custom', path: [...ruta, 'tipoDocumento'], message: 'Di qué documento es' })
    return
  }
  if (!datos.dni.trim()) {
    ctx.addIssue({ code: 'custom', path: [...ruta, 'dni'], message: obligatorio ? 'Escribe el número' : 'Escribe el número, o quita el tipo si no tiene' })
  } else if (!documentoValido(datos.tipoDocumento, datos.dni)) {
    ctx.addIssue({ code: 'custom', path: [...ruta, 'dni'], message: ESPERADO_DOCUMENTO[datos.tipoDocumento] })
  }
}

/** Contraseña y repetición: la política entera, como el servidor. */
function revisarContrasena(datos: { password: string; repetir: string }, ctx: RefinementCtx, ruta: (string | number)[] = []) {
  const resultado = contrasenaNueva.safeParse(datos.password)
  if (!resultado.success) {
    ctx.addIssue({ code: 'custom', path: [...ruta, 'password'], message: resultado.error.issues[0]?.message ?? 'Revisa la contraseña' })
  } else if (datos.password !== datos.repetir) {
    ctx.addIssue({ code: 'custom', path: [...ruta, 'repetir'], message: 'No coincide con la contraseña' })
  }
}

const correoOpcional = z.string().refine(
  (valor) => valor.trim() === '' || z.email().safeParse(valor.trim()).success,
  'Escribe un correo válido o déjalo en blanco',
)

/**
 * Un menor a cargo. El documento y el correo son opcionales a propósito: un
 * niño de siete años no tiene ninguno de los dos, pero uno de quince suele
 * tener los dos, y obligar a dejarlos vacíos lo dejaría fuera.
 */
const menorSchema = z.object({
  nombre: textoLibre('El nombre'),
  primerApellido: textoLibre('El primer apellido'),
  segundoApellido: textoOpcional('El segundo apellido'),
  parentesco: z.enum(['HIJO', 'SOBRINO', 'NIETO', 'AHIJADO', 'OTRO']),
  fechaNacimiento: z.string().min(1, 'La fecha de nacimiento es obligatoria'),
  tipoDocumento: tipoDocumento.or(sinElegir),
  dni: z.string(),
  email: correoOpcional,
  ...bautismoShape,
}).superRefine((menor, ctx) => {
  revisarDocumento(menor, ctx, [], false)
  revisarBautismo(menor, ctx)
})

export type MenorFormData = z.infer<typeof menorSchema>

/**
 * Otro adulto de la familia. Tendrá su propia cuenta, así que su documento y
 * su correo son obligatorios. Si está delante (`presente`), pone él su
 * contraseña y acepta lo suyo en su propia pantalla; si no, le llega una
 * invitación. Vive en el mismo domicilio salvo que se diga lo contrario.
 */
const adultoSchema = z.object({
  nombre: textoLibre('El nombre'),
  primerApellido: textoLibre('El primer apellido'),
  segundoApellido: textoOpcional('El segundo apellido'),
  parentesco: z.enum(['CONYUGE', 'PAREJA', 'HIJO', 'PADRE', 'HERMANO', 'OTRO']),
  fechaNacimiento: z.string()
    .min(1, 'La fecha de nacimiento es obligatoria')
    .refine((valor) => aniosCumplidos(valor) >= MAYORIA_DE_EDAD, 'Es menor de edad: apúntalo como menor, a tu cargo.'),
  tipoDocumento: tipoDocumento.or(sinElegir),
  dni: z.string(),
  sexo: z.enum(SEXOS).or(sinElegir),
  estadoCivil: z.enum(ESTADOS_CIVILES).or(sinElegir),
  telefono: z.string(),
  mismoDomicilio: z.boolean(),
  direccion: textoOpcional('La dirección'),
  codigoPostal: z.string(),
  poblacion: textoOpcional('La población'),
  provincia: textoOpcional('La provincia'),
  pais: textoOpcional('El país'),
  ...bautismoShape,
  email: z.string(),
  presente: z.boolean(),
  password: z.string(),
  repetir: z.string(),
  boletin: z.boolean(),
  autorizaImagen: z.boolean(),
  aceptarPolitica: z.boolean(),
}).superRefine((adulto, ctx) => {
  revisarDocumento(adulto, ctx)
  if (!adulto.sexo) ctx.addIssue({ code: 'custom', path: ['sexo'], message: 'Elige una opción' })
  if (!adulto.estadoCivil) ctx.addIssue({ code: 'custom', path: ['estadoCivil'], message: 'Elige una opción' })
  if (adulto.telefono.trim() && !esTelefonoValido(adulto.telefono)) {
    ctx.addIssue({ code: 'custom', path: ['telefono'], message: 'El teléfono son nueve dígitos, o déjalo en blanco' })
  }
  if (!adulto.mismoDomicilio) {
    if (!esTextoValido(adulto.direccion)) ctx.addIssue({ code: 'custom', path: ['direccion'], message: 'La dirección es obligatoria' })
    if (!esCodigoPostalValido(adulto.codigoPostal)) ctx.addIssue({ code: 'custom', path: ['codigoPostal'], message: 'El código postal son cinco dígitos' })
    if (!esTextoValido(adulto.poblacion)) ctx.addIssue({ code: 'custom', path: ['poblacion'], message: 'La población es obligatoria' })
  }
  revisarBautismo(adulto, ctx)
  if (!z.email().max(254).safeParse(adulto.email.trim()).success) {
    ctx.addIssue({ code: 'custom', path: ['email'], message: 'Su correo: con él entrará en su cuenta' })
  }
  if (adulto.presente) {
    revisarContrasena(adulto, ctx)
    if (!adulto.aceptarPolitica) ctx.addIssue({ code: 'custom', path: ['aceptarPolitica'], message: 'Tiene que aceptar la política de privacidad' })
  }
})

export type AdultoFormData = z.infer<typeof adultoSchema>

export const menorVacio: MenorFormData = {
  nombre: '', primerApellido: '', segundoApellido: '', parentesco: 'HIJO', fechaNacimiento: '', tipoDocumento: '', dni: '', email: '',
  fechaBautismo: '', lugarBautismo: '', parroquiaBautismo: '', foto: null, certificadoBautismo: null,
}

export const adultoVacio: AdultoFormData = {
  nombre: '', primerApellido: '', segundoApellido: '', parentesco: 'CONYUGE', fechaNacimiento: '', tipoDocumento: 'DNI', dni: '',
  sexo: '', estadoCivil: '', telefono: '', mismoDomicilio: true, direccion: '', codigoPostal: '', poblacion: '', provincia: '', pais: 'España',
  fechaBautismo: '', lugarBautismo: '', parroquiaBautismo: '', foto: null, certificadoBautismo: null,
  email: '', presente: true, password: '', repetir: '', boletin: false, autorizaImagen: false, aceptarPolitica: false,
}

/** Lo que un formulario necesita para apuntar a la familia: el de «Hazte hermano» y el de la cuenta. */
export const familiaShape = { menores: z.array(menorSchema), adultos: z.array(adultoSchema) }
export type FamiliaFormData = { menores: MenorFormData[]; adultos: AdultoFormData[] }

/**
 * Las reglas que cruzan a las personas de una solicitud. `propio` es quien la
 * manda: su documento y su correo no pueden ser los de un familiar (cada
 * adulto tiene su cuenta). `exigir` dice qué hace falta al menos: un menor
 * (quien no se hace hermano solo puede apuntar a menores) o a alguien.
 */
export function revisarFamilia(
  datos: FamiliaFormData,
  ctx: RefinementCtx,
  { propio, exigir }: { propio: { dni: string; email: string; tipoDocumento?: TipoDocumento | '' }; exigir: 'menor' | 'alguien' },
) {
  if (exigir === 'menor' && datos.menores.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['menores'], message: 'Añade al menos un menor: sin hacerte hermano, la solicitud es para un menor a tu cargo' })
  }
  if (exigir === 'alguien' && datos.menores.length + datos.adultos.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['menores'], message: 'Añade al menos a un familiar' })
  }

  datos.menores.forEach((menor, i) => {
    if (menor.fechaNacimiento && aniosCumplidos(menor.fechaNacimiento) >= MAYORIA_DE_EDAD) {
      ctx.addIssue({
        code: 'custom',
        path: ['menores', i, 'fechaNacimiento'],
        message: `Ya tiene ${MAYORIA_DE_EDAD} años cumplidos: apúntalo como adulto, con su documento y su correo.`,
      })
    }
  })

  // Dos fichas con el mismo número chocarían en el servidor; se dice antes y
  // se señala cuál de las dos hay que corregir. El número es único sea cual
  // sea el tipo, como en el servidor.
  const normal = (persona: { tipoDocumento?: TipoDocumento | ''; dni: string }) =>
    persona.dni.trim() ? normalizarDocumento(persona.dni, persona.tipoDocumento || 'DNI') : ''
  // Sin quitar los vacíos: la posición en esta lista es la de la persona.
  const numeros = [...datos.menores, ...datos.adultos].map(normal)
  const suyoPropio = propio.dni.trim() ? normalizarDocumento(propio.dni, propio.tipoDocumento || 'DNI') : ''
  const revisarNumero = (lista: 'menores' | 'adultos', desde: number) => (persona: { tipoDocumento: TipoDocumento | ''; dni: string }, i: number) => {
    const suyo = normal(persona)
    if (!suyo) return
    if (suyo === suyoPropio || suyo === propio.dni.trim().toUpperCase()) {
      ctx.addIssue({ code: 'custom', path: [lista, i, 'dni'], message: 'Ese es tu propio documento' })
    } else if (numeros.indexOf(suyo) !== desde + i) {
      ctx.addIssue({ code: 'custom', path: [lista, i, 'dni'], message: 'Este documento ya está en otra persona de la solicitud' })
    }
  }
  datos.menores.forEach(revisarNumero('menores', 0))
  datos.adultos.forEach(revisarNumero('adultos', datos.menores.length))

  // Cada adulto tiene su cuenta, y una cuenta es un correo.
  const correo = (email: string) => email.trim().toLowerCase()
  const correos = datos.adultos.map((a) => correo(a.email))
  datos.adultos.forEach((adulto, i) => {
    const suyo = correo(adulto.email)
    if (!suyo) return
    if (suyo === correo(propio.email)) {
      ctx.addIssue({ code: 'custom', path: ['adultos', i, 'email'], message: 'Es tu correo: pon el suyo, que tendrá su propia cuenta' })
    } else if (correos.indexOf(suyo) !== i) {
      ctx.addIssue({ code: 'custom', path: ['adultos', i, 'email'], message: 'Este correo ya está en otro adulto de la solicitud' })
    }
  })
}

/** La cuota: los campos y sus reglas, para el alta desde la cuenta. */
export const cuotaShape = {
  formaPago: z.enum(['DOMICILIACION', 'EFECTIVO']).or(z.literal('')),
  iban: z.string(),
  titularidad: z.enum(['PROPIA', 'FAMILIAR_HERMANO', 'OTRA_PERSONA']),
  titularCuenta: textoOpcional('El titular'),
}
export type CuotaFormData = { [K in keyof typeof cuotaShape]: z.infer<(typeof cuotaShape)[K]> }

export function revisarCuota(datos: CuotaFormData, ctx: RefinementCtx) {
  if (!datos.formaPago) {
    ctx.addIssue({ code: 'custom', path: ['formaPago'], message: 'Elige cómo vas a pagar la cuota' })
  }
  if (datos.formaPago === 'DOMICILIACION') {
    if (!datos.iban.trim()) {
      ctx.addIssue({ code: 'custom', path: ['iban'], message: 'Para domiciliar la cuota hace falta el IBAN' })
    } else if (!esIbanValido(datos.iban)) {
      ctx.addIssue({ code: 'custom', path: ['iban'], message: 'Revisa el IBAN: los dígitos de control no cuadran' })
    }
    if (datos.titularidad !== 'PROPIA' && !datos.titularCuenta.trim()) {
      ctx.addIssue({ code: 'custom', path: ['titularCuenta'], message: 'Escribe el nombre del titular de la cuenta' })
    }
  }
}

/**
 * El formulario entero. Los campos están siempre presentes y es `superRefine`
 * quien decide cuáles hacen falta según el camino: así el formulario conserva
 * lo escrito si se vuelve atrás y se cambia de idea. Sin cuota: el 03-12-2026
 * se decidió que todo se paga en Secretaría.
 */
export const membershipSchema = z.object({
  camino: z.enum(CAMINOS),
  nombre: textoLibre('El nombre'),
  primerApellido: textoLibre('El primer apellido'),
  segundoApellido: textoOpcional('El segundo apellido'),
  fechaNacimiento: z.string(),
  tipoDocumento: tipoDocumento.or(sinElegir),
  dni: z.string(),
  // Sexo y estado civil son de la ficha propia: `superRefine` los exige solo
  // cuando quien manda se hace hermano. '' es «sin elegir».
  sexo: z.enum(SEXOS).or(sinElegir),
  estadoCivil: z.enum(ESTADOS_CIVILES).or(sinElegir),
  direccion: textoLibre('La dirección'),
  codigoPostal: z.string().refine(esCodigoPostalValido, 'El código postal son cinco dígitos'),
  ciudad: textoLibre('La población'),
  provincia: textoOpcional('La provincia'),
  comunidadAutonoma: textoOpcional('La comunidad autónoma'),
  pais: textoOpcional('El país'),
  telefono: z.string().refine(esTelefonoValido, 'El teléfono son nueve dígitos'),
  ...bautismoShape,
  email: z.string().trim().email('Escribe un correo válido').max(254, 'El correo es demasiado largo'),
  password: z.string(),
  repetir: z.string(),
  boletin: z.boolean(),
  autorizaImagen: z.boolean(),
  autorizaImagenMenores: z.boolean(),
  ...familiaShape,
  // Campo trampa: escondido en el formulario. Sin validación ninguna —una
  // persona nunca lo ve, así que no hay nada que corregirle— y opcional,
  // para que una web antigua en caché durante un despliegue siga enviando.
  comentarioAdicional: z.string().optional(),
  aceptarPolitica: z.boolean().refine((value) => value === true, {
    message: 'Para enviar la solicitud hay que aceptar la política de privacidad',
  }),
}).superRefine((datos, ctx) => {
  revisarDocumento(datos, ctx)
  revisarContrasena(datos, ctx)

  if (!datos.fechaNacimiento) {
    ctx.addIssue({ code: 'custom', path: ['fechaNacimiento'], message: 'La fecha de nacimiento es obligatoria' })
  } else if (aniosCumplidos(datos.fechaNacimiento) < MAYORIA_DE_EDAD) {
    // Se dice aquí lo mismo que diría el servidor, y además se apunta la salida:
    // un menor no abre cuenta, pero puede apuntarlo un adulto.
    ctx.addIssue({
      code: 'custom',
      path: ['fechaNacimiento'],
      message: conFichaPropia(datos.camino)
        ? `Para hacerte hermano por tu cuenta hacen falta ${MAYORIA_DE_EDAD} años. Si eres menor, tiene que apuntarte un adulto.`
        : `Para apuntar a un menor hay que ser mayor de edad.`,
    })
  }

  if (conFichaPropia(datos.camino)) {
    if (!datos.sexo) ctx.addIssue({ code: 'custom', path: ['sexo'], message: 'Elige una opción' })
    if (!datos.estadoCivil) ctx.addIssue({ code: 'custom', path: ['estadoCivil'], message: 'Elige una opción' })
    revisarBautismo(datos, ctx)
  }

  if (!conMenores(datos.camino)) return
  revisarFamilia(
    // Quien solo apunta a menores no trae adultos: los que quedaran de antes
    // de cambiar de camino no se mandan, así que tampoco se revisan.
    datos.camino === 'SOLO_MENORES' ? { menores: datos.menores, adultos: [] } : datos,
    ctx,
    { propio: { dni: datos.dni, email: datos.email, tipoDocumento: datos.tipoDocumento }, exigir: conFichaPropia(datos.camino) ? 'alguien' : 'menor' },
  )
})

export type MembershipFormData = z.infer<typeof membershipSchema>
