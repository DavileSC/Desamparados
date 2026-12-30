import { useLayoutEffect, useRef, useState } from 'react'

/** Lo que deja el contenido del CMS por debajo (su relleno en escritorio, MarcoCms). */
const RELLENO_ABAJO = 32

/**
 * El alto que queda desde el principio de una caja hasta el final de la
 * ventana, para que quepa entera y lo que sobre haga scroll dentro. Se vuelve a
 * medir al cambiar la ventana o lo de arriba (un aviso que aparece). `null` si
 * no se mide o no llega a `minimo`: ahí manda el scroll normal de la página.
 */
export function useAltoHastaAbajo(activo: boolean, minimo: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [alto, setAlto] = useState<number | null>(null)
  useLayoutEffect(() => {
    const caja = ref.current
    if (!activo || !caja) { setAlto(null); return }
    const medir = () => {
      const arriba = caja.getBoundingClientRect().top + window.scrollY
      const libre = Math.floor(window.innerHeight - arriba - RELLENO_ABAJO)
      setAlto((antes) => {
        const nuevo = libre >= minimo ? libre : null
        return antes !== null && nuevo !== null && Math.abs(antes - nuevo) < 2 ? antes : nuevo
      })
    }
    medir()
    window.addEventListener('resize', medir)
    // Lo de arriba (un aviso, el título que salta de línea) mueve la caja sin cambiar la ventana.
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    if (caja.parentElement) observador?.observe(caja.parentElement)
    return () => { window.removeEventListener('resize', medir); observador?.disconnect() }
  }, [activo, minimo])
  return { alto, ref }
}
