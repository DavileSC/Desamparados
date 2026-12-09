import { use, type ComponentType } from 'react'
import BloqueTexto from './BloqueTexto'
import BloqueFoto from './BloqueFoto'
import BloqueTarjetas from './BloqueTarjetas'
import BloqueLlamada from './BloqueLlamada'
import BloqueDatos from './BloqueDatos'
import BloqueItinerario from './BloqueItinerario'
import BloqueFotoTexto from './BloqueFotoTexto'
import BloqueCita from './BloqueCita'
import BloqueVideo from './BloqueVideo'
import BloqueBotones from './BloqueBotones'
import BloquePreguntas from './BloquePreguntas'
import BloqueDescargas from './BloqueDescargas'
import BloqueMapa from './BloqueMapa'
import BloqueCuentaAtras from './BloqueCuentaAtras'
import BloqueEspacio from './BloqueEspacio'
import BloqueFotoFija from './BloqueFotoFija'
import BloqueAnillos from './BloqueAnillos'
import BloquePuertas from './BloquePuertas'
import BloquePrograma from './BloquePrograma'
import BloqueRelacion from './BloqueRelacion'
import BloqueNotasAlMargen from './BloqueNotasAlMargen'
import BloqueCalendarioDePared from './BloqueCalendarioDePared'
import BloqueConversacion from './BloqueConversacion'
import BloquePliegue from './BloquePliegue'
import BloqueDetalles from './BloqueDetalles'
import { valorDe } from './presentacion'
import type { Bloque } from '../../lib/api/contenido'

type ComponenteDeBloque = ComponentType<{ bloque: never }>

interface BloquePerezoso {
  Componente: ComponenteDeBloque
  cargar: () => Promise<void>
  listo: () => boolean
}

/**
 * Un bloque que se descarga aparte, la primera vez que una página lo lleva.
 *
 * Todos juntos pesaban unos 42 KB comprimidos, y los bajaba cualquier página
 * de bloques aunque fuera solo texto y fotos. Los que van aquí son los grandes
 * (el calendario del listado, la cronología, el carrusel, el formulario de
 * contacto con react-hook-form y zod…); los pequeños siguen dentro.
 *
 * No es `React.lazy` porque aquel suspende siempre la primera vez que se pinta
 * cada sitio, aunque el código ya esté descargado: un instante en blanco que
 * cambiaría el alto de la página. Este, una vez cargado, pinta directamente, y
 * `ConBloquesCargados` lo descarga antes de enseñar la página.
 */
function perezoso(importar: () => Promise<{ default: unknown }>): BloquePerezoso {
  let cargado: ComponenteDeBloque | null = null
  let promesa: Promise<void> | null = null
  const cargar = () => (promesa ??= marcarAlCumplirse(importar().then(
    (modulo) => { cargado = modulo.default as ComponenteDeBloque },
    // Si falla (un despliegue nuevo borró el trozo, la red), se olvida para
    // que el siguiente intento vuelva a pedirlo en vez de fallar para siempre.
    (error: unknown) => { promesa = null; throw error },
  )))
  // El registro es de constantes y este componente es parte de una: si cambia
  // este fichero, el fast refresh recarga la página, que es lo que conviene.
  // eslint-disable-next-line react/only-export-components
  function Perezoso(props: { bloque: never }) {
    // Siempre, aunque ya haya llegado: si suspende al montarse y al reintentar
    // no llama a `use`, React 19.3 avisa en la consola («called use() to
    // suspend in a previous render…»). Ya cumplida no suspende.
    use(cargar())
    const Componente = cargado as ComponenteDeBloque
    // eslint-disable-next-line react/static-components -- es el componente del módulo descargado, siempre el mismo
    return <Componente {...props} />
  }
  return { Componente: Perezoso, cargar, listo: () => cargado !== null }
}

const PEREZOSOS: Record<string, BloquePerezoso> = {
  galeria: perezoso(() => import('./BloqueGaleria')),
  cronologia: perezoso(() => import('./BloqueCronologia')),
  listado: perezoso(() => import('./BloqueListado')),
  contacto: perezoso(() => import('./BloqueContacto')),
  horario: perezoso(() => import('./BloqueHorario')),
  dibujo: perezoso(() => import('./BloqueDibujo')),
  carrusel: perezoso(() => import('./BloqueCarrusel')),
  donativo: perezoso(() => import('./BloqueDonativo')),
}

/**
 * Deja la promesa como la deja `use` cuando la sigue él: con `status`. Así, una
 * que ya llegó no suspende la primera vez que se la da `use` otro componente
 * (sin `status`, React suspende un instante para mirarla, y la página volvería
 * al esqueleto).
 */
function marcarAlCumplirse(promesa: Promise<void>): Promise<void> {
  promesa.then(() => { Object.assign(promesa, { status: 'fulfilled', value: undefined }) }, () => undefined)
  return promesa
}

const CUMPLIDA = Object.assign(Promise.resolve(), { status: 'fulfilled', value: undefined })

const cargas = new Map<string, Promise<void>>()

/**
 * La descarga de los bloques perezosos que llevan estos bloques, o `null` si no
 * llevan ninguno. La misma promesa para los mismos tipos, también después de
 * llegar: si suspende al montarse, `use` tiene que recibirla otra vez al
 * reintentar, y no `null`.
 */
export function cargarBloques(bloques: Bloque[]): Promise<void> | null {
  const tipos = [...new Set(bloques.map((bloque) => bloque.tipo))]
    .filter((tipo) => PEREZOSOS[tipo])
    .sort()
  if (tipos.length === 0) return null
  const clave = tipos.join()
  let promesa = cargas.get(clave)
  if (!promesa) {
    promesa = tipos.every((tipo) => PEREZOSOS[tipo].listo())
      ? CUMPLIDA
      : marcarAlCumplirse(Promise.all(tipos.map((tipo) => PEREZOSOS[tipo].cargar())).then(() => undefined))
    cargas.set(clave, promesa)
    // La que falla se olvida, para que la próxima visita vuelva a pedirla.
    promesa.catch(() => cargas.delete(clave))
  }
  return promesa
}

/**
 * Qué componente pinta cada tipo de bloque.
 *
 * Los tipos salen de `shared/tipos-de-bloque.json`, que comparten el servidor y
 * la web. El test de este directorio comprueba que aquí está declarado cada uno
 * de los tipos de esa lista: sin él, añadir un bloque en el servidor y olvidar
 * su componente dejaría un hueco en blanco en la página sin que nada fallara.
 */
export const REGISTRO_BLOQUES: Record<string, ComponenteDeBloque> = {
  texto: BloqueTexto as ComponenteDeBloque,
  foto: BloqueFoto as ComponenteDeBloque,
  galeria: PEREZOSOS.galeria.Componente,
  tarjetas: BloqueTarjetas as ComponenteDeBloque,
  llamada: BloqueLlamada as ComponenteDeBloque,
  datos: BloqueDatos as ComponenteDeBloque,
  itinerario: BloqueItinerario as ComponenteDeBloque,
  cronologia: PEREZOSOS.cronologia.Componente,
  listado: PEREZOSOS.listado.Componente,
  contacto: PEREZOSOS.contacto.Componente,
  fotoTexto: BloqueFotoTexto as ComponenteDeBloque,
  cita: BloqueCita as ComponenteDeBloque,
  video: BloqueVideo as ComponenteDeBloque,
  botones: BloqueBotones as ComponenteDeBloque,
  preguntas: BloquePreguntas as ComponenteDeBloque,
  descargas: BloqueDescargas as ComponenteDeBloque,
  mapa: BloqueMapa as ComponenteDeBloque,
  cuentaAtras: BloqueCuentaAtras as ComponenteDeBloque,
  espacio: BloqueEspacio as ComponenteDeBloque,
  fotoFija: BloqueFotoFija as ComponenteDeBloque,
  horario: PEREZOSOS.horario.Componente,
  dibujo: PEREZOSOS.dibujo.Componente,
  anillos: BloqueAnillos as ComponenteDeBloque,
  puertas: BloquePuertas as ComponenteDeBloque,
  programa: BloquePrograma as ComponenteDeBloque,
  relacion: BloqueRelacion as ComponenteDeBloque,
  carrusel: PEREZOSOS.carrusel.Componente,
  donativo: PEREZOSOS.donativo.Componente,
  notasAlMargen: BloqueNotasAlMargen as ComponenteDeBloque,
  calendarioDePared: BloqueCalendarioDePared as ComponenteDeBloque,
  conversacion: BloqueConversacion as ComponenteDeBloque,
  pliegue: BloquePliegue as ComponenteDeBloque,
  detalles: BloqueDetalles as ComponenteDeBloque,
}

export const componenteDeBloque = (bloque: Bloque) => REGISTRO_BLOQUES[bloque.tipo]

/**
 * Los bloques que pintan su propio título. El listado lo necesita porque sus
 * versiones cortas llevan al lado el enlace al listado entero («Ver todas las
 * noticias»), que va dentro del mismo encabezado. El dibujo lo pone en la
 * columna del texto, al lado del dibujo y no encima de los dos. El programa lo
 * lleva con el año al otro lado; la relación, con el mandato; la foto con
 * texto fundida, sobre la foto; la llamada en nota, dentro de la nota; la ficha de datos, a su
 * izquierda; y el pliegue, que es su título.
 */
const CON_TITULO_PROPIO = new Set(['listado', 'dibujo', 'programa', 'relacion', 'pliegue'])

export const pintaSuTitulo = (bloque: Bloque) =>
  CON_TITULO_PROPIO.has(bloque.tipo) || (bloque.tipo === 'fotoTexto' && valorDe(bloque, 'estilo') === 'fundido')
  // En foco, el título va dentro, pequeño y en oro, sobre las tres palabras.
  || (bloque.tipo === 'anillos' && valorDe(bloque, 'disposicion') === 'foco')
  // La nota lleva el título dentro, a la izquierda del texto.
  || (bloque.tipo === 'llamada' && valorDe(bloque, 'estilo') === 'nota')
  // Un mes cada vez lo lleva en la columna del texto, sobre el nombre del mes.
  || (bloque.tipo === 'calendarioDePared' && valorDe(bloque, 'disposicion') === 'unMes')
  // La ficha lo lleva a la izquierda de los datos.
  || (bloque.tipo === 'datos' && valorDe(bloque, 'disposicion') === 'ficha')
  // El papel lo lleva dentro de la hoja, con su tinta.
  || (bloque.tipo === 'datos' && valorDe(bloque, 'disposicion') === 'papel')
