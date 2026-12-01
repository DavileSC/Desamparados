import { llamarApi } from './cliente'

/**
 * Un punto de partida para escribir una noticia (Agenda, Comunicado
 * oficial…), con huecos entre corchetes. Los textos de Instagram y X van sin
 * la etiqueta: la ficha la pone delante al elegirla.
 */
export interface PlantillaNoticia {
  id: number
  nombre: string
  etiqueta: string
  uso: string
  orden: number
  /** Las redes que se marcan al elegirla en la pestaña de la web. */
  igActiva: boolean
  xActiva: boolean
  webTitulo: string
  webExtracto: string
  webContenido: string
  igTexto: string
  igHashtags: string[]
  xTexto: string
  xHashtags: string[]
}

export type DatosDePlantilla = Omit<PlantillaNoticia, 'id' | 'orden'>

export const CLAVE_PLANTILLAS_NOTICIA = ['plantillas-noticia'] as const

export const plantillasNoticia = () => llamarApi<PlantillaNoticia[]>('/plantillas-noticia')

export const crearPlantillaNoticia = (datos: DatosDePlantilla) =>
  llamarApi<PlantillaNoticia>('/plantillas-noticia', { method: 'POST', json: datos })

export const actualizarPlantillaNoticia = (id: number, datos: DatosDePlantilla) =>
  llamarApi<PlantillaNoticia>(`/plantillas-noticia/${id}`, { method: 'PUT', json: datos })

export const borrarPlantillaNoticia = (id: number) =>
  llamarApi<void>(`/plantillas-noticia/${id}`, { method: 'DELETE' })
