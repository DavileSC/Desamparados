import type { QueryClient } from '@tanstack/react-query'
import type { Noticia } from '../../types'
import { llamarApi } from './cliente'
import { paramsPagina, type RespuestaPaginada } from './tipos'
import type { RecorteInstagram } from '../../../../shared/instagram.mjs'

/**
 * Lo preparado para Instagram y X en la ficha, que se guarda con la noticia
 * aunque la red no esté marcada. Un texto null es «el propuesto»: sigue al
 * título y al extracto hasta que alguien lo toca. Solo lo trae el CMS.
 */
export interface BorradoresDeRedes {
  igActiva: boolean
  igTexto: string | null
  igHashtags: string[]
  igRecorte: RecorteInstagram
  /** El cartel que va a las redes en lugar de la foto; '' es la foto. */
  igImagenUrl: string
  xActiva: boolean
  xTexto: string | null
  xHashtags: string[]
  xConImagen: boolean
}

export interface NoticiaDeLaApi {
  id: number
  slug: string
  titulo: string
  extracto: string | null
  contenido: string
  imagenUrl: string | null
  /** El punto de encuadre de la foto, de 0 a 100; null es el centro. */
  encuadreX: number | null
  encuadreY: number | null
  fecha: string
  visible: boolean
  /** La destacada de la portada: va primera y lleva la cinta «Destacada». */
  fijada: boolean
  /** Última vez que se guardó; para decir de un borrador cuándo se tocó. */
  updatedAt?: string
  /** Si se mandó a Instagram desde el CMS: su id allí, el enlace y cuándo. */
  instagramId?: string | null
  instagramEnlace?: string | null
  instagramEl?: string | null
  /** Lo mismo en X: el id del post, su enlace y cuándo. */
  xId?: string | null
  xEnlace?: string | null
  xEl?: string | null
  igActiva?: boolean
  igTexto?: string | null
  igHashtags?: string[] | null
  igRecorte?: RecorteInstagram | null
  igImagenUrl?: string | null
  xActiva?: boolean
  xTexto?: string | null
  xHashtags?: string[] | null
  xConImagen?: boolean
}

/** Los listados públicos (portada y archivo) vienen sin `contenido`: solo lo trae la ficha. */
type NoticiaDeListado = Omit<NoticiaDeLaApi, 'contenido'> & { contenido?: string }

function aNoticia(noticia: NoticiaDeListado): Noticia {
  return {
    id: String(noticia.id),
    titulo: noticia.titulo,
    extracto: noticia.extracto ?? '',
    contenido: noticia.contenido,
    imagen: noticia.imagenUrl ?? undefined,
    encuadre: { x: noticia.encuadreX ?? 50, y: noticia.encuadreY ?? 50 },
    categoria: 'Noticias',
    fecha: noticia.fecha,
    slug: noticia.slug,
    fijada: noticia.fijada,
  }
}

/**
 * Las de la portada, enteras: las guarda `CLAVE_NOTICIAS_DE_PORTADA` y de ahí
 * cogen la portada y el bloque «Noticias recientes» las que enseña cada uno.
 */
export async function pedirUltimasNoticias() {
  const noticias = await llamarApi<NoticiaDeListado[]>('/news/latest')
  return noticias.map(aNoticia)
}

/**
 * Lo que guarda la caché de las noticias públicas: el archivo con «Cargar más»
 * y (debajo de 'noticias') los destinos de enlace del CMS. Publicar, cambiar o
 * borrar una noticia invalida todo lo que cuelga de aquí y la portada
 * (`CLAVE_NOTICIAS_DE_PORTADA`), o la web sigue enseñando lo de antes.
 */
export const CLAVE_ARCHIVO_DE_NOTICIAS = ['noticias', 'archivo'] as const
export const CLAVE_NOTICIAS_DE_PORTADA = ['portada', 'noticias'] as const

/** Tras crear, cambiar o borrar una noticia en el CMS: que la web pública la vuelva a pedir. */
export function invalidarNoticiasPublicas(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: CLAVE_NOTICIAS_DE_PORTADA })
  void queryClient.invalidateQueries({ queryKey: ['noticias'] })
}

export async function archivoDeNoticias(pagina: { pagina: number; porPagina: number }) {
  const respuesta = await llamarApi<RespuestaPaginada<NoticiaDeListado>>(`/news/archive?${paramsPagina(pagina)}`)
  return { noticias: respuesta.data.map(aNoticia), meta: respuesta.meta }
}

export async function noticiaPorDireccion(slug: string) {
  const noticia = await llamarApi<NoticiaDeLaApi>(`/news/${encodeURIComponent(slug)}`)
  return aNoticia(noticia)
}

export type EstadoNoticia = 'publicadas' | 'borradores' | 'incompletas'

/** Lo que acompaña al listado del CMS: cifras del archivo entero y qué sale en la portada. */
export interface ResumenNoticias {
  publicadas: number
  borradores: number
  incompletas: number
  ultimaPublicacion: string | null
  /**
   * `ids`: las que la portada enseña ahora, en su orden; `limite`: cuántas
   * enseña; `fijada`: la destacada a mano, que va primera, o null si la portada
   * va sola por fecha.
   */
  portada: { limite: number; ids: number[]; fijada: number | null }
}

export function noticiasDelCms(pagina: { pagina: number; porPagina: number }, filtros: { q?: string; estado?: EstadoNoticia | '' } = {}) {
  return llamarApi<RespuestaPaginada<NoticiaDeLaApi> & { resumen: ResumenNoticias }>(
    `/news/admin/archive?${paramsPagina(pagina, { q: filtros.q, estado: filtros.estado || undefined })}`,
  )
}

export interface DatosDeNoticia extends Partial<BorradoresDeRedes> {
  titulo: string
  contenido: string
  extracto?: string
  imagenUrl?: string
  /** El punto de encuadre de la foto, de 0 a 100; null vuelve al centro. */
  encuadreX?: number | null
  encuadreY?: number | null
  visible: boolean
  /** Solo al editar: destacar es algo que se hace sobre una noticia publicada. */
  fijada?: boolean
  fecha?: string
  slug?: string
}

export function crearNoticia(payload: DatosDeNoticia) {
  return llamarApi<NoticiaDeLaApi>('/news', { method: 'POST', json: payload })
}

export function actualizarNoticia(id: number, payload: Partial<DatosDeNoticia>) {
  return llamarApi<NoticiaDeLaApi>(`/news/${id}`, { method: 'PUT', json: payload })
}

export function eliminarNoticia(id: number) {
  return llamarApi<{ message: string }>(`/news/${id}`, { method: 'DELETE' })
}

export function noticiaDelCms(id: number) {
  return llamarApi<NoticiaDeLaApi>(`/news/admin/${id}`)
}
