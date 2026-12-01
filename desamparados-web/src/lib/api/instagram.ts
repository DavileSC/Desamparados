import { llamarApi } from './cliente'

/** La cuenta de Instagram conectada, tal como la ve el CMS: nunca el token. */
export interface EstadoInstagram {
  conectada: boolean
  usuario: string | null
  /** null: no caduca (token de usuario del sistema) o no hay cuenta. */
  caducaEl: string | null
  conectadoEl: string | null
  /** Por qué falló la última renovación del token; null si fue bien. */
  errorAlRenovar: string | null
}

export interface PublicacionEnInstagram {
  instagramId: string | null
  instagramEnlace: string | null
  instagramEl: string | null
}

export const CLAVE_INSTAGRAM = ['instagram'] as const

export const estadoInstagram = () => llamarApi<EstadoInstagram>('/instagram')

/** `cuentaId`, solo con un token `EA…`: por esa puerta Meta no dice de qué cuenta es. */
export const conectarInstagram = (token: string, cuentaId?: string) =>
  llamarApi<EstadoInstagram>('/instagram', { method: 'PUT', json: cuentaId ? { token, cuentaId } : { token } })

export const desconectarInstagram = () => llamarApi<EstadoInstagram>('/instagram', { method: 'DELETE' })

/**
 * Manda lo guardado en la pestaña de Instagram de la noticia: el servidor
 * compone el pie con lo que tiene, no con lo que haya en pantalla.
 * `otraVez`: mandarla aunque ya esté en Instagram (el servidor lo para si no).
 */
export const publicarNoticiaEnInstagram = (id: number, otraVez = false) =>
  llamarApi<PublicacionEnInstagram>(`/instagram/noticias/${id}`, { method: 'POST', json: { otraVez } })
