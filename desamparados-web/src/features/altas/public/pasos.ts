/**
 * Por dónde va el alta: las pantallas, los campos de cada una y la traducción
 * de los nombres que devuelve el servidor a los del formulario.
 *
 * Son datos puros, sin React, para que la pantalla se quede solo con lo que se
 * ve y esto se pueda leer (y probar) por separado.
 */
import type { Path } from 'react-hook-form'
import { conFichaPropia, type Camino, type MembershipFormData } from './schema'

export type Campo = Path<MembershipFormData>

export type ClavePaso = 'camino' | 'datos' | 'domicilio' | 'bautismo' | 'documentos' | 'familia' | 'acceso' | `acceso-${number}`

export type Paso = { clave: ClavePaso; titulo: string; campos: Campo[] }

const CAMPOS_ACCESO_ADULTO = ['email', 'presente', 'password', 'repetir', 'boletin', 'autorizaImagen', 'aceptarPolitica'] as const

/**
 * Pantallas de pocos campos, como en la maqueta aprobada el 03-12-2026:
 *
 * - «Solo yo»: tus datos, domicilio y contacto, bautismo, documentos y acceso.
 * - «Yo y mi familia»: lo mismo y, antes del acceso, la familia; después del
 *   tuyo, el acceso de cada adulto, que rellena él (`adultos`: sus nombres).
 * - «Un menor a mi cargo»: primero los menores (cada uno en sus dos
 *   pantallas), luego tus datos de tutor, domicilio y acceso.
 *
 * Cada familiar se rellena en dos pantallas dentro de «Tu familia»: no son
 * pasos aparte, porque se entra y se sale de ellas desde la lista.
 */
export function pasosDe(camino: Camino | null, adultos: string[] = []): Paso[] {
  const entrada: Paso = { clave: 'camino', titulo: '¿Quién se apunta?', campos: ['camino'] }
  if (!camino) return [entrada]
  const propia = conFichaPropia(camino)
  const datos: Paso = {
    clave: 'datos',
    titulo: 'Tus datos',
    campos: propia
      ? ['nombre', 'primerApellido', 'segundoApellido', 'fechaNacimiento', 'tipoDocumento', 'dni', 'sexo', 'estadoCivil']
      : ['nombre', 'primerApellido', 'segundoApellido', 'fechaNacimiento', 'tipoDocumento', 'dni'],
  }
  const domicilio: Paso = {
    clave: 'domicilio',
    titulo: 'Domicilio y contacto',
    campos: ['direccion', 'codigoPostal', 'ciudad', 'provincia', 'pais', 'telefono'],
  }
  const acceso: Paso = {
    clave: 'acceso',
    titulo: camino === 'HERMANO' ? 'Acceso al área de hermanos' : 'Tu acceso',
    campos: ['email', 'password', 'repetir', 'boletin', 'autorizaImagen', 'autorizaImagenMenores', 'aceptarPolitica'],
  }

  if (camino === 'SOLO_MENORES') {
    return [entrada, { clave: 'familia', titulo: 'Los menores que apuntas', campos: ['menores'] }, datos, domicilio, acceso]
  }
  const suyos: Paso[] = [
    datos,
    domicilio,
    { clave: 'bautismo', titulo: 'Bautismo', campos: ['fechaBautismo', 'lugarBautismo', 'parroquiaBautismo'] },
    { clave: 'documentos', titulo: 'Documentos', campos: ['foto', 'certificadoBautismo'] },
  ]
  if (camino === 'HERMANO') return [entrada, ...suyos, acceso]
  return [
    entrada,
    ...suyos,
    { clave: 'familia', titulo: 'Tu familia', campos: ['menores', 'adultos'] },
    acceso,
    ...adultos.map((nombre, i): Paso => ({
      clave: `acceso-${i}`,
      titulo: `Acceso de ${nombre.trim() || `el adulto ${i + 1}`}`,
      campos: CAMPOS_ACCESO_ADULTO.map((c) => `adultos.${i}.${c}` as Campo),
    })),
  ]
}

/** Del `usuario.dni` que manda el servidor al `dni` que conoce el formulario. */
export const CAMPOS_API: Record<string, Campo> = {
  'usuario.tipoDocumento': 'tipoDocumento',
  'usuario.dni': 'dni',
  'usuario.email': 'email',
  'usuario.telefono': 'telefono',
  'usuario.nombre': 'nombre',
  'usuario.apellidos': 'primerApellido',
  'usuario.primerApellido': 'primerApellido',
  'usuario.segundoApellido': 'segundoApellido',
  'usuario.fechaNacimiento': 'fechaNacimiento',
  'usuario.direccion': 'direccion',
  'usuario.poblacion': 'ciudad',
  'usuario.codigoPostal': 'codigoPostal',
  'usuario.provincia': 'provincia',
  'usuario.comunidadAutonoma': 'comunidadAutonoma',
  'usuario.pais': 'pais',
  'usuario.password': 'password',
  'usuario.aceptarPolitica': 'aceptarPolitica',
  'titular.sexo': 'sexo',
  'titular.estadoCivil': 'estadoCivil',
  'titular.fechaBautismo': 'fechaBautismo',
  'titular.lugarBautismo': 'lugarBautismo',
  'titular.parroquiaBautismo': 'parroquiaBautismo',
  // Los documentos los rechaza el servidor por su nombre de campo.
  foto: 'foto',
  certificadoBautismo: 'certificadoBautismo',
}

/**
 * Un campo de un familiar tal como lo nombra el servidor (`adultos.0.dni`,
 * `menores.1.foto`, `adultos.0.acceso.password`) al del formulario. Los de la
 * lista se llaman igual en los dos lados, salvo el acceso y el domicilio, que
 * en el formulario van sueltos.
 */
export function campoDeFamiliar(campoApi: string): Campo | null {
  const partes = /^(menores|adultos)\.(\d+)\.(?:acceso\.|domicilio\.)?([A-Za-z]+)$/.exec(campoApi)
  if (!partes) return null
  const [, lista, indice, campo] = partes
  if (campo === 'apellidos') return `${lista}.${indice}.primerApellido` as Campo
  return `${lista}.${indice}.${campo}` as Campo
}

export const VALORES_INICIALES: MembershipFormData = {
  camino: 'HERMANO', nombre: '', primerApellido: '', segundoApellido: '', fechaNacimiento: '', tipoDocumento: 'DNI', dni: '',
  sexo: '', estadoCivil: '',
  direccion: '', codigoPostal: '', ciudad: '', provincia: '', comunidadAutonoma: '', pais: 'España', telefono: '',
  fechaBautismo: '', lugarBautismo: '', parroquiaBautismo: '', foto: null, certificadoBautismo: null,
  email: '', password: '', repetir: '', boletin: false, autorizaImagen: false, autorizaImagenMenores: false,
  menores: [], adultos: [], aceptarPolitica: false, comentarioAdicional: '',
}
