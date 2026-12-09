import type { Encuadre } from '../types'

/** El centro: lo que se ve de una foto que no tiene encuadre guardado. */
export const ENCUADRE_CENTRADO: Encuadre = { x: 50, y: 50 }

/**
 * El `object-position` de una foto recortada con `object-fit: cover`: el punto
 * elegido en el CMS queda a la vista, sea cual sea la forma del recorte (muy
 * apaisada en la principal del archivo, cuadrada en sus filas, 4:3 en la portada).
 */
export const posicionDe = (encuadre: Encuadre | undefined) => {
  const { x, y } = encuadre ?? ENCUADRE_CENTRADO
  return `${x}% ${y}%`
}

/** Dónde queda la foto dentro de su marco, todo en % del marco. */
export interface ColocacionDeFoto { ancho: number; alto: number; izquierda: number; arriba: number }

/**
 * Un eje de la foto acercada: si ya cubre el marco, el punto elegido se lleva
 * al centro pero sin dejar hueco en los bordes; si aún no lo cubre, va centrada.
 */
const ejeDe = (tamano: number, punto: number) => {
  if (tamano <= 100) return (100 - tamano) / 2
  const deseado = 50 - (punto / 100) * tamano
  return Math.min(0, Math.max(100 - tamano, deseado))
}

/**
 * Cómo colocar una foto acercada en su marco (el ajuar «una a una»). A 100 es
 * la foto entera y centrada, como `object-fit: contain`; por encima, se escala
 * `acercar / 100` sobre esa y el punto (x, y) busca el centro del marco. Las
 * proporciones son ancho / alto de la foto y del marco.
 */
export function colocacionDeFoto({ proporcionFoto, proporcionMarco, x, y, acercar }: {
  proporcionFoto: number; proporcionMarco: number; x: number; y: number; acercar: number
}): ColocacionDeFoto {
  const escala = Math.max(100, acercar) / 100
  const base = proporcionFoto >= proporcionMarco
    ? { ancho: 100, alto: (100 * proporcionMarco) / proporcionFoto }
    : { ancho: (100 * proporcionFoto) / proporcionMarco, alto: 100 }
  const ancho = base.ancho * escala
  const alto = base.alto * escala
  return { ancho, alto, izquierda: ejeDe(ancho, x), arriba: ejeDe(alto, y) }
}
