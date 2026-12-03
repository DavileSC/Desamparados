import { useEffect } from 'react'
import { useModulos } from '../../../hooks/useModulos'

/**
 * Si el alta pregunta por la cuota. Solo con remesas: sin ellas nadie carga
 * un recibo en el banco, la única forma es pagarla en Secretaría y un paso
 * con una sola opción sobra. Entonces se deja puesta con `fijarEnSecretaria`,
 * para que el formulario (que exige elegir una) siga valiendo.
 *
 * Se espera a saber los módulos: antes de eso no se fija nada, o una
 * instalación con remesas vería «En Secretaría» ya marcado.
 */
export function useCuotaEnElAlta(fijarEnSecretaria: () => void): boolean {
  const { activos, activo } = useModulos()
  const conPaso = activo('remesas')
  const sabido = activos !== null
  useEffect(() => {
    if (sabido && !conPaso) fijarEnSecretaria()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fijarEnSecretaria` cambia en cada render y solo importa el módulo
  }, [sabido, conPaso])
  return conPaso
}
