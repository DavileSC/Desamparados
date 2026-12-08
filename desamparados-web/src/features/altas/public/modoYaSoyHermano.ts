import { useSearchParams } from 'react-router-dom'

/** El parámetro con que el acceso manda a quien dice que ya es hermano al mismo formulario de alta. */
export const PARAM_YA_SOY_HERMANO = 'ya-soy-hermano'

/** Dirección del formulario de alta para quien dice que ya es hermano (la usa el acceso). */
export const RUTA_YA_SOY_HERMANO = `/hazte-hermano?${PARAM_YA_SOY_HERMANO}=1`

/**
 * ¿Se llegó por «Ya soy hermano»? Es el mismo formulario y los mismos
 * requisitos; solo cambian los textos y el alta lleva la marca. Se lee de la
 * dirección y no de un estado para que sobreviva a una recarga, y quien
 * cambia `?paso=` solo toca ese parámetro, así que no se pierde entre pasos.
 */
export function useYaSoyHermano(): boolean {
  const [params] = useSearchParams()
  return params.get(PARAM_YA_SOY_HERMANO) === '1'
}

/** La misma dirección sin la marca (conserva `?paso=`): de «Ya soy hermano» a «Hazte hermano». */
export function sinYaSoyHermano(params: URLSearchParams): string {
  const resto = new URLSearchParams(params)
  resto.delete(PARAM_YA_SOY_HERMANO)
  const texto = resto.toString()
  return texto ? `?${texto}` : ''
}
