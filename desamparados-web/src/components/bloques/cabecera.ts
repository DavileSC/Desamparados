import { useCallback, useState, type SyntheticEvent } from 'react'
import CATALOGO from '../../../../shared/paginas-publicas.json'
import { aplanarMenu, menuPublico, ponerNombres, type EntradaMenu } from '../../config/navegacion'
import { CABECERA_CON_COPIA } from '../../config/fotosDeLaInstalacion'

/** Encuadre de partida: el punto de la foto (en % de su alto) que se queda a la vista. */
export const ENCUADRE_POR_DEFECTO = 40

const RUTAS = new Map(CATALOGO.paginas.map((p) => [p.slug, p.ruta]))

/** Las secciones del menú por las que se llega a `ruta`, de fuera adentro. */
function seccionesHasta(ruta: string, entradas: EntradaMenu[], camino: string[] = []): string[] | null {
  for (const entrada of entradas) {
    // Primero las de dentro: «Publicaciones» es a la vez sección y, dentro,
    // «Todas las publicaciones» con la misma ruta; manda la hoja.
    if (entrada.hijos) {
      const dentro = seccionesHasta(ruta, entrada.hijos, [...camino, entrada.label])
      if (dentro) return dentro
    }
    if (entrada.href === ruta) return camino
  }
  return null
}

/**
 * Como `seccionesHasta`, pero una página que no sale en el menú (el Rosario,
 * apartado de Cultos) toma el camino de la página de la que cuelga por su
 * ruta, con ella dentro: «Corporación · Cultos».
 */
function caminoHasta(ruta: string, menu: EntradaMenu[]): string[] | null {
  const camino = seccionesHasta(ruta, menu)
  if (camino) return camino
  const padre = ruta.slice(0, ruta.lastIndexOf('/'))
  if (!padre) return null
  const entrada = aplanarMenu(menu).find((e) => e.href === padre)
  const arriba = caminoHasta(padre, menu)
  return entrada && arriba ? [...arriba, entrada.label] : null
}

const normal = (texto: string) => texto.trim().toLocaleLowerCase('es')

/**
 * La línea pequeña de encima del título: dónde está la página en el menú
 * («Corporación · Sábado de Pasión» en Enseres). Sale del menú y no se escribe
 * en el CMS, para que no pueda quedarse desfasada si el menú cambia. Una
 * sección que se llama como la propia página no se repite, y las de primer
 * nivel (Contacto) no llevan ninguna. Con los nombres del menú que se pusieron
 * en el CMS (`useNombresEnMenu`), como los ve el visitante en la barra.
 */
export function cejaDePagina(slug: string, titulo: string, nombres: Readonly<Record<string, string>> = {}): string[] {
  const ruta = RUTAS.get(slug)
  if (!ruta) return []
  return (caminoHasta(ruta, ponerNombres(menuPublico, nombres)) ?? []).filter((seccion) => normal(seccion) !== normal(titulo))
}

/**
 * Las fotos de cabecera de la instalación (`instalacion/imagenes/cabeceras/`)
 * tienen una copia de 1000 px al lado, con `-1000` en el nombre: el móvil se
 * baja esa (el convenio, en `config/fotosDeLaInstalacion.ts`). Una foto subida
 * desde el CMS es un solo fichero.
 */
export function srcSetDeCabecera(url: string): string | undefined {
  const m = CABECERA_CON_COPIA.exec(url)
  return m ? `${m[1]}-1000.webp 1000w, ${url} 2000w` : undefined
}

/** Dónde está la cara en la foto, en % del ancho y del alto. */
export interface FocoDeCabecera { x: number; y: number }

/**
 * Hacia qué altura de lo que se ve (bajo la barra) se lleva el foco: un 35 %
 * desde arriba, el tercio de arriba. El título va abajo, sobre el velo oscuro,
 * y la ceja arriba; en medio queda lo que se mira. Más abajo, la cara chocaría
 * con el título; más arriba, pegaría a la barra.
 */
export const FOCO_ALTURA_VISIBLE = 0.35

/**
 * El `object-position` que lleva el foco a la parte visible de la banda, en
 * CSS puro: se recalcula solo al cambiar el tamaño, sin JavaScript. Necesita
 * que la caja de la foto sea un contenedor (`container-type: size`), porque
 * mide con `cqw` y `cqh`.
 *
 * Con `object-fit: cover` la foto mide h = max(H, W·r) por w = max(W, H/r)
 * (r = alto/ancho). Se desplaza para que el foco quede a `FOCO_ALTURA_VISIBLE`
 * de lo que queda libre bajo la barra (`barra`, una longitud CSS: 0px si no
 * tapa nada), sin dejar nunca un hueco: el desplazamiento se acota entre
 * «foto pegada abajo/derecha» y «pegada arriba/izquierda». Así, si la foto
 * puede bajar, la cara no queda bajo la barra; si no, queda lo más abajo posible.
 */
export function posicionDeFoco(foco: FocoDeCabecera, proporcion: number, barra: string): string {
  const r = Number(proporcion.toFixed(4))
  const fx = foco.x / 100
  const fy = foco.y / 100
  const alto = `max(100cqh, 100cqw * ${r})`
  const ancho = `max(100cqw, 100cqh / ${r})`
  const x = `clamp(100cqw - ${ancho}, 50cqw - ${fx} * ${ancho}, 0px)`
  const y = `clamp(100cqh - ${alto}, ${barra} + ${FOCO_ALTURA_VISIBLE} * (100cqh - ${barra}) - ${fy} * ${alto}, 0px)`
  return `${x} ${y}`
}

/**
 * La proporción alto/ancho de una foto en cuanto el navegador la conoce. La
 * foto puede estar ya cargada (de caché) antes de que React enganche `onLoad`,
 * por eso también se mira al montar el `<img>`. Va ligada a la ruta: al
 * cambiar de foto no se usa la proporción de la anterior.
 */
export function useProporcionDeFoto(src: string) {
  const [medida, setMedida] = useState<{ src: string; r: number } | null>(null)
  const medir = useCallback((img: HTMLImageElement) => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) setMedida({ src, r: img.naturalHeight / img.naturalWidth })
  }, [src])
  const ref = useCallback((img: HTMLImageElement | null) => { if (img?.complete) medir(img) }, [medir])
  const alCargar = useCallback((e: SyntheticEvent<HTMLImageElement>) => medir(e.currentTarget), [medir])
  return { proporcion: medida?.src === src ? medida.r : null, ref, alCargar }
}
