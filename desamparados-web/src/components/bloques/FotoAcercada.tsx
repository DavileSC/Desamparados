import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { Box } from '@mui/material'
import { propsDeFoto } from '../../lib/fotoSubida'
import { colocacionDeFoto } from '../../lib/encuadre'

/**
 * La foto de una pieza del ajuar dentro de su marco: entera (`contain`) o
 * acercada hacia el punto del encuadre, sin dejar hueco donde ya cubre el
 * marco. Llena el marco que le dé quien la use (el marco necesita alto propio).
 *
 * Con `acercar` en 100 o sin él (y sin `cubrir`), y mientras no se sepa la proporción de la foto
 * ni la del marco, es exactamente la foto entera de siempre. La proporción de
 * la foto se lee al cargar y la del marco se vigila: el marco cambia con la
 * pantalla.
 *
 * `agrandada` es el «acercada mientras se lee» de la web pública: va en un
 * envoltorio con transform, para componerse con el acercado y no pisarlo.
 */
export default function FotoAcercada({ url, alt, sizes, alFallar, x = 50, y = 50, acercar, cubrir = false, agrandada = false, transicion = 'none' }: {
  url: string
  alt: string
  sizes: string
  alFallar?: (e: SyntheticEvent<HTMLImageElement>) => void
  x?: number
  y?: number
  /** Porcentaje de 100 a 300; 100 o nada, la foto entera. */
  acercar?: number
  /**
   * La base es la foto recortada a cubrir el marco (`cover`) y no entera: es lo
   * que pintan las tarjetas. Sin acercar, el punto (x, y) hace de `object-position`;
   * con él, se acerca sobre ese recorte.
   */
  cubrir?: boolean
  agrandada?: boolean
  /** La `transition` del envoltorio, para animar `agrandada`. */
  transicion?: string
}) {
  const marco = useRef<HTMLDivElement>(null)
  const imagen = useRef<HTMLImageElement>(null)
  const [proporcionFoto, setProporcionFoto] = useState<number | null>(null)
  const [proporcionMarco, setProporcionMarco] = useState<number | null>(null)
  const zoom = cubrir || (acercar !== undefined && acercar > 100)

  const leerFoto = (img: HTMLImageElement) => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) setProporcionFoto(img.naturalWidth / img.naturalHeight)
  }
  // Una foto ya en caché puede haber cargado antes de que React enganche `onLoad`.
  useEffect(() => { if (imagen.current?.complete) leerFoto(imagen.current) }, [url])

  useEffect(() => {
    const caja = marco.current
    if (!zoom || !caja || typeof ResizeObserver === 'undefined') return
    const medir = () => { if (caja.clientWidth > 0 && caja.clientHeight > 0) setProporcionMarco(caja.clientWidth / caja.clientHeight) }
    medir()
    const vigilante = new ResizeObserver(medir)
    vigilante.observe(caja)
    return () => vigilante.disconnect()
  }, [zoom])

  const colocacion = zoom && proporcionFoto !== null && proporcionMarco !== null
    ? colocacionDeFoto({
      proporcionFoto, proporcionMarco, x, y,
      // De la foto entera al recorte que cubre el marco hay que escalar por la
      // razón entre las dos proporciones; el acercado va encima de eso.
      acercar: cubrir
        ? Math.max(100, acercar ?? 100) * Math.max(proporcionFoto / proporcionMarco, proporcionMarco / proporcionFoto)
        : (acercar as number),
    })
    : null

  return (
    <Box ref={marco} sx={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <Box sx={{ position: 'absolute', inset: 0, transform: agrandada ? 'scale(1.06)' : 'none', transition: transicion }}>
        <Box ref={imagen} component="img" {...propsDeFoto(url, sizes, alFallar)} onLoad={(e: SyntheticEvent<HTMLImageElement>) => leerFoto(e.currentTarget)}
          alt={alt} decoding="async"
          sx={colocacion
            ? {
              display: 'block', position: 'absolute', maxWidth: 'none', objectFit: 'contain',
              width: `${colocacion.ancho}%`, height: `${colocacion.alto}%`, left: `${colocacion.izquierda}%`, top: `${colocacion.arriba}%`,
            }
            // Mientras no se sepa la proporción, lo mismo que sin encuadre: `cover`
            // centrado en las tarjetas, la foto entera en el ajuar.
            : { display: 'block', width: '100%', height: '100%', objectFit: cubrir ? 'cover' : 'contain', ...(cubrir && { objectPosition: `${x}% ${y}%` }) }} />
      </Box>
    </Box>
  )
}
