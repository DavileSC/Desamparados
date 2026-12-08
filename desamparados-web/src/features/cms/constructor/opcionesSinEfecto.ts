import { pintaSuTitulo } from '../../../components/bloques/registro'
import { valorDe } from '../../../components/bloques/presentacion'
import type { Bloque } from '../../../lib/api/contenido'

/**
 * Los tipos que no hacen caso del ancho: llevan el suyo propio (el vídeo, por
 * su tamaño; la cuenta atrás, los botones) o el de la página entera.
 */
const SIN_ANCHO = new Set(['botones', 'contacto', 'cronologia', 'cuentaAtras', 'espacio', 'listado', 'video'])

/** Los listados cortos: los únicos que eligen cuántos y si van en lista. */
const LISTADOS_CORTOS = new Set(['noticias-recientes', 'agenda-proxima'])

/**
 * Las opciones de presentación que, con lo que el bloque es ahora, no
 * cambiarían nada: la pestaña no las enseña, porque un control que no hace
 * nada solo confunde. Lo guardado no se toca: si el bloque cambia (otro
 * estilo, otra fuente), la opción vuelve con el valor que tuviera.
 */
export function opcionesSinEfecto(bloque: Bloque): Set<string> {
  const fuera = new Set<string>()
  if (SIN_ANCHO.has(bloque.tipo)) fuera.add('ancho')
  // Sin título, o con uno que el bloque pinta a su manera, no hay nada que alinear.
  if (bloque.tipo === 'espacio' || pintaSuTitulo(bloque)) fuera.add('alineacionTitulo')

  if (bloque.tipo === 'listado') {
    const corto = LISTADOS_CORTOS.has(bloque.fuente)
    if (!corto) { fuera.add('cantidad'); fuera.add('disposicion') }
    // La agenda completa es un calendario, el archivo de noticias va siempre a
    // dos columnas (la principal y sus filas), la Newsletter y el Dossier tienen
    // su forma (estante y un año por fila) y un listado corto en lista no va en columnas.
    if (['agenda', 'noticias', 'boletines', 'dossier'].includes(bloque.fuente) || (corto && valorDe(bloque, 'disposicion') === 'lista')) fuera.add('columnas')
  }
  if (bloque.tipo === 'fotoTexto' && valorDe(bloque, 'estilo') === 'fundido') {
    // Fundida, la foto va de lado a lado de la ventana: ni su ancho ni el del bloque cambian nada.
    for (const clave of ['anchoFoto', 'proporcion', 'alineacionVertical', 'ancho']) fuera.add(clave)
  }
  // Numeradas y con filete son columnas de texto: ni van de lado ni llevan foto.
  if (bloque.tipo === 'tarjetas' && ['numeradas', 'filetes'].includes(valorDe(bloque, 'estilo'))) fuera.add('orientacion')
  // La foto «al pulsar» solo existe en los estilos que pinta `Tarjeta`; los
  // demás tienen su propia manera de llevar la foto. Y al pulsar, la foto
  // ocupa el recuadro entero: de lado o arriba ya no significa nada.
  if (bloque.tipo === 'tarjetas') {
    if (['numeradas', 'filetes', 'indice', 'historias', 'piezas'].includes(valorDe(bloque, 'estilo'))) fuera.add('foto')
    else if (valorDe(bloque, 'foto') === 'alPulsar') fuera.add('orientacion')
  }
  if (bloque.tipo === 'foto' && valorDe(bloque, 'tamano') === 'completa') fuera.add('marco')
  return fuera
}
