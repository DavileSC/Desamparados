import type { FieldError, FieldValues, RegisterOptions, UseFormReturn } from 'react-hook-form'
import { ESTADO_CIVIL, SEXO } from '../../areaHermano/perfil/etiquetas'
import { ESTADOS_CIVILES, SEXOS } from './schema'

/**
 * Lo que necesitan los campos de una persona del alta (`CamposDePersona`):
 * buscar su fallo por la ruta y registrarlos. Las rutas son de texto
 * (`menores.0.dni`) porque son los mismos campos en sitios distintos del
 * formulario.
 */
type Formulario = UseFormReturn<FieldValues>

/** El fallo de un campo, buscado por su ruta (`menores.0.dni`). */
export function falloDe(form: Formulario, ruta: string): FieldError | undefined {
  let nodo: unknown = form.formState.errors
  for (const parte of ruta.split('.')) {
    if (!nodo || typeof nodo !== 'object') return undefined
    nodo = (nodo as Record<string, unknown>)[parte]
  }
  return nodo && typeof nodo === 'object' && 'message' in nodo ? (nodo as FieldError) : undefined
}

/**
 * Las props de un campo de texto: su registro, su error y, si no hay error, su
 * ayuda. El `ref` del registro va a `inputRef`: en un `TextField` de MUI, `ref`
 * es la caja de fuera, y el formulario no podría devolver lo escrito al
 * `<input>` cuando la pantalla se vuelve a montar (al volver atrás) ni enfocarlo.
 */
export function campoDe(form: Formulario, ruta: string, ayuda?: string, opciones?: RegisterOptions) {
  const fallo = falloDe(form, ruta)
  const { ref, ...registro } = form.register(ruta, opciones)
  return { fullWidth: true, error: !!fallo, helperText: fallo?.message ?? ayuda, ...registro, inputRef: ref }
}

export const OPCIONES_SEXO = SEXOS.map((v) => ({ value: v, label: SEXO[v] }))
export const OPCIONES_ESTADO_CIVIL = ESTADOS_CIVILES.map((v) => ({ value: v, label: ESTADO_CIVIL[v] }))
