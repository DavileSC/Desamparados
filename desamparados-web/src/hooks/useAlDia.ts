import { useCallback, useEffect, useRef } from 'react'

/**
 * Una función estable que, al llamarla, llama a la última versión de `funcion`.
 *
 * Para las subidas: entre que se elige un archivo y el servidor contesta pasan
 * segundos, y mientras tanto se sigue escribiendo. Con el `onCambio` de cuando
 * se pulsó, la lista del bloque se rehacía con los datos de entonces y se
 * perdía lo escrito en otra fila.
 *
 * El ref se pone al día en un efecto y no mientras se pinta: un render que
 * React descarte dejaría apuntando a algo que nunca llegó a verse.
 */
export function useAlDia<A extends unknown[]>(funcion: (...args: A) => void): (...args: A) => void {
  const ultima = useRef(funcion)
  useEffect(() => { ultima.current = funcion })
  return useCallback((...args: A) => ultima.current(...args), [])
}
