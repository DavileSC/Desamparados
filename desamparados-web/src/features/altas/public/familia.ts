import { useState } from 'react'
import { flushSync } from 'react-dom'
import type { UseFormReturn } from 'react-hook-form'
import type { AdultoAlta, MenorAlta } from '../../../lib/api/auth'
import type { TipoDocumento } from '../../../lib/validacion/identidad'
import { adultoVacio, menorVacio, type AdultoFormData, type FamiliaFormData, type MenorFormData } from './schema'

/**
 * La lógica de la familia de una solicitud, sin pantalla: quién se está
 * editando, qué campos tiene cada una de sus dos pantallas y cómo pasa cada
 * familiar a la API. La usan «Hazte hermano» y el alta desde la cuenta
 * (las pantallas están en `PasoFamilia`).
 */
export type Lista = 'menores' | 'adultos'
export interface Edicion { lista: Lista; indice: number; pantalla: 0 | 1; nueva: boolean }

type Formulario = UseFormReturn<FamiliaFormData>

const CAMPOS_MENOR: [readonly (keyof MenorFormData)[], readonly (keyof MenorFormData)[]] = [
  ['nombre', 'primerApellido', 'segundoApellido', 'fechaNacimiento', 'parentesco', 'email', 'tipoDocumento', 'dni'],
  ['fechaBautismo', 'lugarBautismo', 'parroquiaBautismo', 'foto', 'certificadoBautismo'],
]
const CAMPOS_ADULTO: [readonly (keyof AdultoFormData)[], readonly (keyof AdultoFormData)[]] = [
  ['nombre', 'primerApellido', 'segundoApellido', 'fechaNacimiento', 'tipoDocumento', 'dni', 'sexo', 'estadoCivil', 'parentesco',
    'telefono', 'mismoDomicilio', 'direccion', 'codigoPostal', 'poblacion', 'provincia', 'pais'],
  ['fechaBautismo', 'lugarBautismo', 'parroquiaBautismo', 'foto', 'certificadoBautismo'],
]

/** Las rutas de las dos pantallas de un familiar (sin su acceso), para revisarlas. */
export const camposDeFamiliar = (lista: Lista, indice: number) =>
  [...(lista === 'menores' ? CAMPOS_MENOR : CAMPOS_ADULTO).flat()].map((c) => `${lista}.${indice}.${c}`)

/** Las de una sola pantalla de un familiar, para validarla antes de pasar a la siguiente. */
export const camposDePantalla = (lista: Lista, indice: number, pantalla: 0 | 1) =>
  [...(lista === 'menores' ? CAMPOS_MENOR : CAMPOS_ADULTO)[pantalla]].map((c) => `${lista}.${indice}.${c}`)

export const nombreDe = (persona: { nombre: string; primerApellido: string; segundoApellido: string }) =>
  [persona.nombre, persona.primerApellido, persona.segundoApellido].map((t) => t.trim()).filter(Boolean).join(' ')

/** Del formulario a la API: lo de cada familiar, con su documento y sus ficheros. */
export const menorParaLaApi = (m: MenorFormData): MenorAlta => ({
  ...m,
  tipoDocumento: m.tipoDocumento || undefined,
  dni: m.tipoDocumento ? m.dni : undefined,
})

export const adultoParaLaApi = (a: AdultoFormData): AdultoAlta => ({
  nombre: a.nombre, primerApellido: a.primerApellido, segundoApellido: a.segundoApellido, fechaNacimiento: a.fechaNacimiento,
  parentesco: a.parentesco, tipoDocumento: a.tipoDocumento as TipoDocumento, dni: a.dni, email: a.email,
  sexo: a.sexo as AdultoAlta['sexo'], estadoCivil: a.estadoCivil as AdultoAlta['estadoCivil'],
  telefono: a.telefono,
  // Sin domicilio, el servidor le pone el de quien lo apunta.
  domicilio: a.mismoDomicilio ? undefined : { direccion: a.direccion, poblacion: a.poblacion, codigoPostal: a.codigoPostal, provincia: a.provincia, pais: a.pais },
  fechaBautismo: a.fechaBautismo, lugarBautismo: a.lugarBautismo, parroquiaBautismo: a.parroquiaBautismo,
  foto: a.foto, certificadoBautismo: a.certificadoBautismo,
  // Sin acceso, le llega una invitación para ponerlo él.
  acceso: a.presente ? { password: a.password, boletin: a.boletin, autorizaImagen: a.autorizaImagen } : undefined,
})

/**
 * Quién se está editando y en qué pantalla. `conAccesoAparte`: en «Hazte
 * hermano» el correo y la contraseña de cada adulto van en su propia pantalla
 * al final; desde la cuenta, el correo va con sus datos y le llega invitación.
 */
export function useEditorFamilia(form: Formulario, conAccesoAparte: boolean) {
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const { getValues, setValue, setFocus, trigger, clearErrors } = form

  const mostrar = (e: Edicion | null) => {
    flushSync(() => setEdicion(e))
    if (e) setFocus(`${e.lista}.${e.indice}.${e.pantalla === 0 ? 'nombre' : 'fechaBautismo'}` as never)
    // De vuelta a la lista no hay campo al que llevar el foco, y la pantalla
    // del familiar era más larga: sin esto, la lista se veía desde la mitad.
    else document.getElementById('paso-titulo')?.scrollIntoView?.({ block: 'start' })
  }

  const anadir = (lista: Lista) => {
    // «Añade al menos a un familiar» lo puso «Continuar» con la lista vacía y
    // nadie lo quitaba: seguía ahí con el familiar ya en la lista. Solo se
    // borra ese aviso general (con la lista vacía no hay fallos de nadie).
    for (const l of ['menores', 'adultos'] as const) {
      if (typeof form.formState.errors[l]?.message === 'string') clearErrors(l)
    }
    const indice = getValues(lista).length
    if (lista === 'menores') setValue('menores', [...getValues('menores'), { ...menorVacio }])
    else setValue('adultos', [...getValues('adultos'), { ...adultoVacio, presente: conAccesoAparte }])
    mostrar({ lista, indice, pantalla: 0, nueva: true })
  }

  const quitar = (lista: Lista, indice: number) => {
    if (lista === 'menores') setValue('menores', getValues('menores').filter((_, i) => i !== indice))
    else setValue('adultos', getValues('adultos').filter((_, i) => i !== indice))
  }

  const editar = (lista: Lista, indice: number, pantalla: 0 | 1 = 0) => mostrar({ lista, indice, pantalla, nueva: false })

  /** «Continuar» en sus datos pasa al bautismo; en el bautismo, vuelve a la lista. Solo si lo de la pantalla vale. */
  const adelante = async () => {
    if (!edicion) return
    const campos = (edicion.lista === 'menores' ? CAMPOS_MENOR : CAMPOS_ADULTO)[edicion.pantalla]
    const extra = edicion.lista === 'adultos' && edicion.pantalla === 0 && !conAccesoAparte ? ['email'] : []
    const rutas = [...campos, ...extra].map((c) => `${edicion.lista}.${edicion.indice}.${c}`)
    if (!(await trigger(rutas as never, { shouldFocus: true }))) return
    mostrar(edicion.pantalla === 0 ? { ...edicion, pantalla: 1 } : null)
  }

  /** «Atrás»: del bautismo a sus datos; de sus datos, a la lista (quien acababa de añadirse, se quita). */
  const atras = () => {
    if (!edicion) return
    if (edicion.pantalla === 1) return mostrar({ ...edicion, pantalla: 0 })
    if (edicion.nueva) quitar(edicion.lista, edicion.indice)
    mostrar(null)
  }

  return { edicion, anadir, quitar, editar, adelante, atras }
}

export type EditorFamilia = ReturnType<typeof useEditorFamilia>
