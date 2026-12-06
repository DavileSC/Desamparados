import type { EventoCalendario } from '../../lib/api/agenda'
import type { FilaDePrograma } from '../../lib/api/contenido'

/** Los actos de la Agenda que cuentan como culto del programa. */
const TIPOS_DE_CULTO: ReadonlySet<EventoCalendario['type']> = new Set(['CULTO', 'PROCESION'])

/** Un acto sin hora se guarda a las 00:00: sigue siendo «por delante» hasta que acaba su día. */
const UN_DIA = 24 * 60 * 60_000

/**
 * Palabras que salen en medio programa y no dicen qué culto es: con ellas, el
 * Triduo («…en honor a Ntra. Sra. de los Desamparados») casaría con cualquier
 * acto que nombre a la Virgen.
 */
const PALABRAS_COMUNES = new Set([
  'nuestra', 'nuestro', 'senora', 'senor', 'desamparados', 'virgen', 'honor', 'solemne', 'santa', 'santo',
  'misa', 'culto', 'cultos', 'hermanos', 'hermandad', 'grupo', 'parroquial', 'parroquia',
])

interface Proximo {
  /** La posición de la fila en el programa. */
  indice: number
  /** El acto de la Agenda que corresponde a esa fila, si ya está anunciado. */
  acto: EventoCalendario | null
}

const RELOJ = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: 'numeric' })

/** Año y mes (1–12) de una fecha en hora de Madrid. */
function anioYMes(fecha: Date): { anio: number; mes: number } {
  const partes = RELOJ.formatToParts(fecha)
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value)
  return { anio: valor('year'), mes: valor('month') }
}

/** Las palabras que distinguen un culto, sin tildes ni mayúsculas: «Via+Crucis» y «vía crucis» dan lo mismo. */
function palabras(texto: string): Set<string> {
  return new Set(
    texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
      .split(/[^a-z]+/)
      .filter((p) => p.length >= 5 && !PALABRAS_COMUNES.has(p)),
  )
}

/**
 * Un acto es de una fila si comparten alguna palabra propia. En un mes caben
 * varios cultos (en febrero, la Ceniza, el Triduo y su Vía Crucis), así que
 * no basta con el mes: la Ceniza no es el Triduo.
 */
function esDeLaFila(fila: FilaDePrograma, acto: EventoCalendario): boolean {
  const delActo = palabras(acto.title)
  for (const p of palabras(`${fila.cuando} ${fila.titulo}`)) if (delActo.has(p)) return true
  return false
}

/**
 * La fila que toca: la del primer mes, desde el actual, que tenga alguna en el
 * programa. Si en ese mes hay varias, la de su acto más cercano en la Agenda.
 * Del mes en curso solo vale una fila con su acto aún por delante (si el
 * Rosario ya pasó, el próximo es el de noviembre); de los meses que vienen
 * vale siempre, aunque la Agenda aún no tenga la fecha.
 *
 * Las filas sin mes fijo («Cada mes») no son nunca la próxima: serían siempre
 * ellas. Todo en hora de Madrid, como el horario de la Parroquia.
 */
export function proximaFila(filas: FilaDePrograma[], actos: EventoCalendario[], ahora = new Date()): Proximo | null {
  const hoy = anioYMes(ahora)
  const cultos = actos
    .filter((acto) => TIPOS_DE_CULTO.has(acto.type) && acto.start.getTime() + (acto.sinHora ? UN_DIA : 0) > ahora.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime())

  for (let salto = 0; salto < 12; salto++) {
    const mes = ((hoy.mes - 1 + salto) % 12) + 1
    const anio = hoy.anio + (hoy.mes - 1 + salto >= 12 ? 1 : 0)
    const delMes = cultos.filter((c) => {
      const cuando = anioYMes(c.start)
      return cuando.anio === anio && cuando.mes === mes
    })
    const candidatas = filas.flatMap((fila, indice) => {
      if (fila.mes !== mes) return []
      return [{ indice, acto: delMes.find((c) => esDeLaFila(fila, c)) ?? null }]
    })
    if (candidatas.length === 0) continue
    const conActo = candidatas.filter((c) => c.acto !== null)
    if (conActo.length > 0) {
      return conActo.reduce((a, b) => (b.acto!.start < a.acto!.start ? b : a))
    }
    if (salto === 0) continue
    return candidatas[0]
  }
  return null
}

/** «Sábado, 17 de octubre · 20:00», en hora de Madrid; sin la hora si el acto aún no la tiene. */
export function fechaDelActo(acto: EventoCalendario): string {
  const dia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long' }).format(acto.start)
  const conMayuscula = `${dia.charAt(0).toUpperCase()}${dia.slice(1)}`
  if (acto.sinHora) return conMayuscula
  const hora = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' }).format(acto.start)
  return `${conMayuscula} · ${hora}`
}

/** El año en que cae una fecha, en hora de Madrid: el Grupo lleva su año de enero a diciembre. */
export function anioDe(ahora = new Date()): string {
  return String(anioYMes(ahora).anio)
}
