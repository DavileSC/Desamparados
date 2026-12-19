import type { Articulo } from '../../../domain/articulos'

/** Lo que comparten la pantalla de Procesión y las acciones de la cita: cómo se dice un día de reparto. */

const ZONA = 'Europe/Madrid'
const formatoDia = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' })
const formatoHora = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' })
const formatoAnio = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, year: 'numeric' })

export const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

/**
 * «Martes 9 de marzo». Si el día es de otro año (la Pasión que se pide en
 * otoño es la del año siguiente), lleva el año.
 */
export const dia = (turno: { fecha: string }) => {
  const fecha = new Date(turno.fecha)
  const anio = formatoAnio.format(fecha)
  return mayuscula(formatoDia.format(fecha)) + (anio === formatoAnio.format(new Date()) ? '' : ` de ${anio}`)
}

/** «de 18:00 a 21:00». */
export const horas = (turno: { horaInicio: string; horaFin: string }) =>
  `de ${formatoHora.format(new Date(turno.horaInicio))} a ${formatoHora.format(new Date(turno.horaFin))}`

export const mensaje = (e: unknown, porDefecto: string) => (e instanceof Error && e.message ? e.message : porDefecto)

/** El artículo de una salida del catálogo público por su slug: `SalidaDelHermano` no lo trae, así que se busca en `useSalidas()`. */
export const articuloDe = (catalogo: { slug: string; articulo: Articulo }[], slug: string): Articulo => catalogo.find((s) => s.slug === slug)?.articulo ?? 'el'

/** La clave de lo que enseña la pantalla de Procesión: tras cambiar o cancelar se invalida para que Avisos la lea al día. */
export const CLAVE_MI_PROCESION = ['mi-procesion'] as const
