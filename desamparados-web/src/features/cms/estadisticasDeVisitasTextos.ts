import type { PeriodoDeVisitas, ResumenDeVisitas } from '../../lib/api/estadisticas'

/**
 * Las frases de «Estadísticas de visitas»: lo que una Junta lee sin saber qué
 * es una página vista. Aquí, sin React, para que las cifras redondeadas y los
 * plurales se prueben aparte.
 */

// El año y el 1.210 de la maqueta: es-ES no agrupa los de cuatro cifras si no se le obliga.
const formato = new Intl.NumberFormat('es-ES', { useGrouping: 'always' } as Intl.NumberFormatOptions)
export const miles = (n: number) => formato.format(n)

/** Por encima de 100, a decenas: una cuenta que no es exacta no debe parecerlo. */
export const redondeada = (n: number) => (n >= 100 ? Math.round(n / 10) * 10 : n)

/** «unas 340 personas» o, por debajo de 100, la cifra tal cual: «37 personas», «1 persona». */
export function personasEnPalabras(n: number): string {
  if (n >= 100) return `unas ${miles(redondeada(n))} personas`
  return `${n} ${n === 1 ? 'persona' : 'personas'}`
}

export const ESTE: Record<PeriodoDeVisitas, string> = { semana: 'Esta semana', mes: 'Este mes', anio: 'Este año' }
const PASADO: Record<'semana' | 'mes', string> = { semana: 'la semana pasada', mes: 'el mes pasado' }

export interface FraseGrande {
  antes: string
  /** Lo que va en negrita. */
  fuerte: string
  /** `mas` y `menos` van en color; `igual` y sin comparación, no. */
  comparacion: { texto: string; sentido: 'mas' | 'menos' | 'igual' } | null
  /** Lo que cierra la frase tras la comparación. */
  despues: string
}

export function fraseGrande(r: ResumenDeVisitas): FraseGrande {
  if (r.periodo === 'anio') {
    return { antes: `En ${r.anio} han entrado en la web `, fuerte: personasEnPalabras(r.personas), comparacion: null, despues: '.' }
  }
  const sujeto = ESTE[r.periodo]
  if (r.personas === 0) return { antes: `${sujeto} aún no ha entrado nadie en la web.`, fuerte: '', comparacion: null, despues: '' }
  const frase: FraseGrande = { antes: `${sujeto} han entrado en la web `, fuerte: personasEnPalabras(r.personas), comparacion: null, despues: '.' }
  if (r.personasAntes === null) return frase
  const dif = r.personas - r.personasAntes
  const cifra = Math.abs(dif) >= 100 ? `unas ${miles(redondeada(Math.abs(dif)))}` : String(Math.abs(dif))
  const pasado = PASADO[r.periodo]
  frase.comparacion = dif === 0
    ? { texto: `las mismas que ${pasado}`, sentido: 'igual' }
    : { texto: `${cifra} ${dif > 0 ? 'más' : 'menos'}`, sentido: dif > 0 ? 'mas' : 'menos' }
  // «, 58 más que la semana pasada.»
  frase.despues = dif === 0 ? '.' : ` que ${pasado}.`
  return frase
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const diaDeLaSemana = (fecha: string) => DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()]
export const nombreDelMes = (mes: number) => MESES[mes - 1]

/** «unas 3 o 4 cada una»: las páginas por persona, sin decimales que no significan nada. */
export function paginasPorPersona(paginas: number, personas: number): string {
  const r = paginas / personas
  const base = Math.floor(r)
  const resto = r - base
  if (r < 1.25) return 'una cada una'
  if (resto < 0.25) return `unas ${base} cada una`
  if (resto > 0.75) return `unas ${base + 1} cada una`
  return `unas ${base} o ${base + 1} cada una`
}

/** «Entre todas han abierto 1.210 páginas, unas 3 o 4 cada una. El día con más gente fue el jueves.» */
export function fraseDeApoyo(r: ResumenDeVisitas): string {
  if (r.personas === 0) return ''
  const partes = [`Entre todas han abierto ${miles(r.paginas)} ${r.paginas === 1 ? 'página' : 'páginas'}, ${paginasPorPersona(r.paginas, r.personas)}.`]
  if (r.periodo === 'anio') {
    const mejor = r.meses.reduce((m, x) => (x.personas > m.personas ? x : m), r.meses[0])
    if (mejor && mejor.personas > 0) partes.push(`El mes con más gente fue ${nombreDelMes(mejor.mes)}.`)
  } else if (r.diaConMas) {
    const dia = diaDeLaSemana(r.diaConMas.fecha)
    partes.push(`El día con más gente fue el ${r.periodo === 'mes' ? `${dia} ${Number(r.diaConMas.fecha.slice(8))}` : dia}.`)
  }
  return partes.join(' ')
}

/** «8 de cada 10», con «casi todas» y «casi ninguna» en los extremos. */
export function deCadaDiez(parte: number, total: number): string {
  if (total === 0) return '—'
  const n = Math.round((parte / total) * 10)
  if (n >= 10) return 'Casi todas'
  if (n <= 0) return parte === 0 ? 'Ninguna' : 'Menos de 1 de cada 10'
  return `${n} de cada 10`
}

/** Lo que cuelga del nombre del origen más fuerte: «4 de cada 10. Después, Google y WhatsApp.» */
export function fraseDeOrigenes(origenes: ResumenDeVisitas['origenes']): string {
  const total = origenes.reduce((s, o) => s + o.personas, 0)
  if (!origenes.length || total === 0) return ''
  const siguientes = origenes.slice(1, 3).map((o) => o.nombre)
  const primero = deCadaDiez(origenes[0].personas, total)
  const despues = siguientes.length ? ` Después, ${siguientes.join(' y ')}.` : ''
  return `${primero}.${despues}`
}

/** «Personas que abrieron cada página esta semana.» */
export function cuandoEnPalabras(r: ResumenDeVisitas): string {
  if (r.periodo === 'semana') return 'esta semana'
  if (r.periodo === 'mes') return 'este mes'
  return `en ${r.anio}`
}
