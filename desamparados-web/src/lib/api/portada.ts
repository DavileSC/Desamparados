import { llamarApi } from './cliente'

export interface ImagenPortada {
  id?: number
  /** Ruta relativa (`/storage/public/…` o `/images/…`), nunca una URL absoluta. */
  url: string
  /** Texto alternativo de la foto; cadena vacía si no se ha escrito. */
  descripcion: string
  /**
   * Qué punto de la foto queda a la vista en cada pantalla. La que no está se
   * ve como siempre: ENCUADRE_POR_DEFECTO.
   */
  encuadres?: EncuadresPortada
}

export const PANTALLAS = ['pc', 'tableta', 'movil'] as const
export type Pantalla = (typeof PANTALLAS)[number]

/** De 0 a 100 en cada eje: lo que se le da a `object-position`. */
export interface Punto { x: number; y: number }

export type EncuadresPortada = Partial<Record<Pantalla, Punto>>

/**
 * Como se veía antes de poder elegirlo: en el PC, centrada; en la tableta y el
 * móvil, un poco a la izquierda del centro, donde suele quedar la cara.
 */
export const ENCUADRE_POR_DEFECTO: Record<Pantalla, Punto> = {
  pc: { x: 50, y: 50 },
  tableta: { x: 35, y: 50 },
  movil: { x: 35, y: 50 },
}

/** El punto de una pantalla: el elegido en el CMS o, sin él, el de siempre. */
export const puntoEn = (encuadres: EncuadresPortada | undefined, pantalla: Pantalla): Punto =>
  encuadres?.[pantalla] ?? ENCUADRE_POR_DEFECTO[pantalla]

/**
 * `object-position` por tamaño de pantalla, con los mismos cortes que la
 * cabecera: por debajo de `sm` es el móvil; de `sm` a `md`, la tableta en
 * vertical; desde `md` (incluida la tableta apaisada), la forma del PC.
 */
export function posicionEnCadaPantalla(encuadres?: EncuadresPortada) {
  const css = (p: Punto) => `${p.x}% ${p.y}%`
  return { xs: css(puntoEn(encuadres, 'movil')), sm: css(puntoEn(encuadres, 'tableta')), md: css(puntoEn(encuadres, 'pc')) }
}

interface ApiImagenPortada {
  id: number
  url: string
  descripcion: string | null
  encuadres: EncuadresPortada
  orden: number
}

export interface TextosPortada {
  /** `video`: el vídeo de fondo (`/storage/public/….mp4`), o vacío para que roten las fotos. */
  /** `cuentaAtras`: la cuenta atrás hasta la próxima salida; sin el campo (portadas de antes), sale. */
  hero: { ceja: string; titulo: string; parrafo: string; botonPrincipal: string; enlaceSecundario: string; video: string; cuentaAtras?: boolean }
  actualidad: { titulo: string; enlace: string }
  /** `imagenUrl`: la foto velada del fondo; vacía, fondo oscuro liso. */
  agenda: { titulo: string; parrafo: string; enlace: string; imagenUrl: string }
  accesos: {
    placa: { titulo: string; texto: string; boton: string }
    teselas: { clave: string; titulo: string; descripcion: string }[]
  }
  sabadoDePasion: { ceja: string; titulo: string; parrafo: string; enlace: string; destino: string; imagenUrl: string; imagenAlt: string }
  publicaciones: { boton: string; marcaDeAgua: string }
  /**
   * `opacidad`: lo opaco del fondo del menú del móvil y la tableta, de 40 a 100 (%). Vale para toda la web.
   * `foto`: la que se ve siempre detrás al abrirlo; vacía, la de la página que haya debajo.
   * `encuadre`: qué punto de ella queda a la vista (0 a 100 en cada eje).
   */
  menuMovil: { opacidad: number; foto?: string; encuadre?: Punto }
}

export interface Portada {
  imagenes: ImagenPortada[]
  textos: TextosPortada
}

/** Fotos y textos de la portada, de una sola petición. Se leen sin sesión. */
export async function portadaDelInicio(): Promise<Portada> {
  const { imagenes, textos } = await llamarApi<{ imagenes: ApiImagenPortada[]; textos: TextosPortada }>('/portada')
  return {
    imagenes: imagenes.map((i) => ({ id: i.id, url: i.url, descripcion: i.descripcion ?? '', encuadres: i.encuadres ?? {} })),
    textos,
  }
}

/** Sustituye la lista entera: la posición en el array es el orden en la portada. */
export function guardarImagenesPortada(imagenes: Pick<ImagenPortada, 'url' | 'descripcion' | 'encuadres'>[]) {
  return llamarApi<{ message: string; data: ApiImagenPortada[] }>('/portada/imagenes', {
    method: 'PUT',
    // Sin ninguna pantalla ajustada no se manda: la lista se sustituye entera y
    // lo que no llega se guarda como «como siempre».
    json: { imagenes: imagenes.map(({ url, descripcion, encuadres }) => ({ url, descripcion, ...(encuadres && Object.keys(encuadres).length ? { encuadres } : {}) })) },
  })
}
