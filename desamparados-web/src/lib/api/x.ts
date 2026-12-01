import { llamarApi } from './cliente'

/** La cuenta de X conectada, tal como la ve el CMS: nunca las claves. */
export interface EstadoX {
  conectada: boolean
  usuario: string | null
  conectadoEl: string | null
  /** Si X rechazó las claves al publicar (cambiadas o de solo lectura), por qué; null si no. */
  errorDeClaves: string | null
}

/** Las cuatro claves de la app, tal como las da console.x.com. */
export interface ClavesX {
  apiKey: string
  apiSecret: string
  accessToken: string
  accessSecret: string
}

export interface PublicacionEnX {
  xId: string | null
  xEnlace: string | null
  xEl: string | null
}

export const CLAVE_X = ['x'] as const

export const estadoX = () => llamarApi<EstadoX>('/x')

export const conectarX = (claves: ClavesX) => llamarApi<EstadoX>('/x', { method: 'PUT', json: claves })

export const desconectarX = () => llamarApi<EstadoX>('/x', { method: 'DELETE' })

/**
 * Manda lo guardado en la pestaña de X de la noticia: el servidor compone el
 * post con lo que tiene, no con lo que haya en pantalla.
 * `otraVez`: mandarla aunque ya esté en X (el servidor lo para si no).
 */
export const publicarNoticiaEnX = (id: number, otraVez = false) =>
  llamarApi<PublicacionEnX>(`/x/noticias/${id}`, { method: 'POST', json: { otraVez } })

/**
 * La ventana de X con el post ya escrito, enlace incluido. Para cuando no hay
 * cuenta conectada: quien está en el CMS solo tiene que pulsar «Publicar».
 * La imagen la pone X con la tarjeta del enlace.
 */
export function enlaceParaPublicarEnX(texto: string) {
  return `https://x.com/intent/post?${new URLSearchParams({ text: texto })}`
}
