import { useCallback, useEffect, useRef, useState } from 'react'
import { MARCA, alfa } from '../../theme/marca'

/** Lo que dura el resalte de lo que se acaba de mover. */
export const RESALTE_MS = 1800

/**
 * Deja marcado un momento lo que se acaba de mover: un anillo del oro de la
 * marca (se ve sobre el CMS claro y el oscuro; el burdeos, en el oscuro, no)
 * que se apaga solo. Sin fondo: al acabar volvería de golpe el de la fila. Es
 * solo color, sin desplazamientos, así que vale con «reducir movimiento». Sin la API de animaciones
 * (jsdom en las pruebas) no hace nada.
 */
export function resaltar(el: HTMLElement) {
  el.animate?.(
    [
      // Entero un rato, para que dé tiempo a verlo mientras la pantalla llega.
      { boxShadow: `0 0 0 3px ${MARCA.acento}, 0 0 22px ${alfa(MARCA.acento, 0.5)}` },
      { boxShadow: `0 0 0 3px ${MARCA.acento}, 0 0 22px ${alfa(MARCA.acento, 0.5)}`, offset: 0.45 },
      { boxShadow: `0 0 0 3px ${alfa(MARCA.acento, 0)}, 0 0 22px ${alfa(MARCA.acento, 0)}` },
    ],
    { duration: RESALTE_MS, easing: 'ease-out' },
  )
}

/**
 * Lleva la pantalla a un elemento sin que se esconda tras la barra de Guardar,
 * que va pegada abajo en las pantallas de edición.
 */
export function llevarALaVista(el: HTMLElement) {
  const sinMovimiento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.style.scrollMarginBlock = '96px'
  el.scrollIntoView?.({ block: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
}

/**
 * Al pulsar «Subir» o «Bajar», la pantalla acompaña a lo que se mueve y lo
 * deja resaltado: con una lista larga de fotos o bloques, lo movido se iba de
 * la vista y no se sabía dónde había caído.
 *
 * Cada fila se registra con `fila(clave)`; al mover se llama a
 * `seguir(claveDeDestino)`. En las listas con clave estable la clave es la del
 * elemento; en las que van por posición, la posición a la que llega. El foco
 * se queda en la misma flecha de la fila movida (o en la otra, si esa se ha
 * apagado al llegar a un extremo), para poder seguir pulsando.
 */
export function useSeguirAlMover<K extends string | number>() {
  const filas = useRef(new Map<K, HTMLElement>())
  const [pendiente, setPendiente] = useState<{ clave: K; flecha: string | null } | null>(null)

  const fila = useCallback((clave: K) => (el: HTMLElement | null) => {
    if (el) filas.current.set(clave, el)
    else filas.current.delete(clave)
  }, [])

  /**
   * `pulsada` hace falta cuando se sigue después de esperar al servidor: para
   * entonces la flecha se ha apagado mientras guardaba y ya no tiene el foco.
   */
  const seguir = useCallback((clave: K, pulsada?: 'Subir' | 'Bajar') => {
    // La flecha pulsada, por su nombre: todas empiezan por «Subir» o «Bajar».
    const activo = document.activeElement
    const etiqueta = activo instanceof HTMLElement ? activo.getAttribute('aria-label') ?? '' : ''
    const flecha = pulsada ?? (/^Subir/.test(etiqueta) ? 'Subir' : /^Bajar/.test(etiqueta) ? 'Bajar' : null)
    setPendiente({ clave, flecha })
  }, [])

  // Después de pintar la lista ya movida: antes, la fila aún está en su sitio viejo.
  useEffect(() => {
    if (!pendiente) return
    const el = filas.current.get(pendiente.clave)
    setPendiente(null)
    if (!el) return
    llevarALaVista(el)
    resaltar(el)
    if (pendiente.flecha) {
      const otra = pendiente.flecha === 'Subir' ? 'Bajar' : 'Subir'
      const boton = [pendiente.flecha, otra]
        .map((f) => el.querySelector<HTMLButtonElement>(`button[aria-label^="${f}"]:not(:disabled)`))
        .find(Boolean)
      boton?.focus({ preventScroll: true })
    }
  }, [pendiente])

  return { fila, seguir }
}
