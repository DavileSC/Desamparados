import { errorImporte } from '../contabilidad/apunte'
import { euros } from '../../../lib/euros'
import type { MovimientoDeCuentas, SentidoTraspaso } from '../../../lib/api/cuentas'

/** Un importe de la API («85.00», «-12.50») en euros con formato español. */
export const eurosDeTexto = (texto: string) => euros(Number(texto))

/** El importe que se ha tecleado, o `null` si aún no vale (vacío, cero, con tres decimales…). */
export function importeTecleado(texto: string): number | null {
  if (!texto.trim() || errorImporte(texto)) return null
  return Number(texto.trim().replace(',', '.'))
}

export type Sitio = 'caja' | 'banco'
/** «de la caja» / «del banco» al gastar; «en la caja» / «en el banco» al ingresar. */
export const dondeEnFrase = (tipo: 'GASTO' | 'INGRESO', sitio: Sitio) =>
  tipo === 'GASTO' ? (sitio === 'caja' ? 'de la caja' : 'del banco') : (sitio === 'caja' ? 'en la caja' : 'en el banco')

/** El texto del botón final de «Apuntar un gasto»: repite lo que se va a hacer. */
export function fraseDeApunte(tipo: 'GASTO' | 'INGRESO', importe: number | null, sitio: Sitio | null) {
  if (importe === null) return tipo === 'GASTO' ? 'Apuntar el gasto' : 'Apuntar el ingreso'
  return `Apuntar ${euros(importe)}${sitio ? ` ${dondeEnFrase(tipo, sitio)}` : ''}`
}

/** El aviso de abajo al apuntar: «Apuntado: Flores y exorno, 85,00 € de la caja.» */
export const avisoDeApunte = (tipo: 'GASTO' | 'INGRESO', categoria: string, importe: number, sitio: Sitio) =>
  `Apuntado: ${categoria}, ${euros(importe)} ${dondeEnFrase(tipo, sitio)}.`

export const fraseDeTraspaso = (sentido: SentidoTraspaso, importe: number | null) =>
  importe === null ? (sentido === 'A_BANCO' ? 'Llevar al banco' : 'Sacar del banco')
    : sentido === 'A_BANCO' ? `Llevar ${euros(importe)} al banco` : `Sacar ${euros(importe)} del banco`

export const avisoDeTraspaso = (sentido: SentidoTraspaso, importe: number) =>
  `Apuntado: ${euros(importe)} ${sentido === 'A_BANCO' ? 'llevados al banco' : 'sacados del banco'}.`

/**
 * El concepto que se guarda: la categoría y, si hay, la nota. El servidor pide
 * de 4 a 191 caracteres, y hay categorías de tres letras («Luz»).
 */
export function conceptoDeApunte(tipo: 'GASTO' | 'INGRESO', categoria: string, nota: string) {
  const base = nota.trim() ? `${categoria}: ${nota.trim()}` : categoria
  const conLargo = base.length < 4 ? `${base} (${tipo === 'GASTO' ? 'gasto' : 'ingreso'})` : base
  return conLargo.slice(0, 191)
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** «Hoy» o «16 dic»: el día de un movimiento (`AAAA-MM-DD`) frente al de hoy. */
export function etiquetaDeDia(fecha: string, hoy: string) {
  if (fecha === hoy) return 'Hoy'
  const [, mes, d] = fecha.split('-').map(Number)
  return `${d} ${MESES[mes - 1]}`
}

export const DONDE: Record<MovimientoDeCuentas['donde'], string> = {
  CAJA: 'Caja', BANCO: 'Banco', CAJA_A_BANCO: 'Caja → Banco', BANCO_A_CAJA: 'Banco → Caja',
}

/** Importe de la fila: ingreso con «+», gasto con «−», traspaso sin signo. */
export function importeDeFila(m: Pick<MovimientoDeCuentas, 'tipo' | 'importe'>) {
  const cifra = euros(Math.abs(Number(m.importe)))
  return m.tipo === 'INGRESO' ? `+${cifra}` : m.tipo === 'GASTO' ? `−${cifra}` : cifra
}

/** Lo que dice el diálogo de confirmar un deshacer, según lo que se deshace. */
export function textoDeDeshacer(m: MovimientoDeCuentas) {
  const cifra = euros(Math.abs(Number(m.importe)))
  const sitio = m.donde === 'CAJA' ? 'en la caja' : m.donde === 'BANCO' ? 'en el banco' : m.donde === 'CAJA_A_BANCO' ? 'de la caja al banco' : 'del banco a la caja'
  if (m.deshacer === 'cobro') {
    return {
      titulo: '¿Deshacer este cobro?',
      mensaje: `${m.concepto}${m.hermano ? ` de ${m.hermano}` : ''}, ${cifra} ${sitio}. El apunte desaparece de las cuentas y la cuota vuelve a quedar por cobrar. Queda anotado en el registro quién lo deshizo.`,
      confirmar: 'Deshacer el cobro',
    }
  }
  if (m.deshacer === 'traspaso') {
    return { titulo: '¿Deshacer este traspaso?', mensaje: `${m.concepto}, ${cifra}. El dinero vuelve a donde estaba.`, confirmar: 'Deshacer' }
  }
  return { titulo: '¿Deshacer este apunte?', mensaje: `${m.concepto}, ${cifra} ${sitio}. El apunte desaparece de las cuentas. Queda anotado en el registro.`, confirmar: 'Deshacer' }
}
