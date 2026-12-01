import { llamarApi } from './cliente'

/** Los hashtags y los emojis que la ficha de la noticia ofrece en fichas. */
export interface ListasDeRedes {
  hashtags: string[]
  emojis: string[]
}

export const CLAVE_LISTAS_DE_REDES = ['redes', 'listas'] as const

export const listasDeRedes = () => llamarApi<ListasDeRedes>('/redes/listas')

/** «Guardarlo para otras veces»: lo añade a los que se ofrecen; devuelve las listas como quedan. */
export const guardarHashtagParaOtrasVeces = (hashtag: string) =>
  llamarApi<ListasDeRedes>('/redes/hashtags', { method: 'POST', json: { hashtag } })

/** Las dos listas enteras, como quedan en Web → Plantillas de noticias. */
export const guardarListasDeRedes = (listas: ListasDeRedes) =>
  llamarApi<ListasDeRedes>('/redes/listas', { method: 'PUT', json: listas })
