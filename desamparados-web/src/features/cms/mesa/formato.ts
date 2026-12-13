import type { MetodoPago } from '../../../lib/api/contabilidad'
import type { PuestoDelCatalogo } from '../../../lib/api/salidas'

/** El puesto del catálogo de la salida con ese nombre, sin mirar mayúsculas ni tildes: la mesa lo escribe a mano. */
export const puestoDelCatalogo = (nombre: string, puestos: PuestoDelCatalogo[]) =>
  puestos.find((p) => p.nombre.localeCompare(nombre.trim(), 'es', { sensitivity: 'base' }) === 0) ?? null

/** Cómo va el cupo de un puesto: cuántos lo ocupan, cuántos caben y si ya no cabe uno más. */
export interface EstadoDelCupo {
  ocupados: number
  cupo: number
  lleno: boolean
}

/**
 * El cupo del puesto para quien se está apuntando, o null si el puesto no
 * tiene tope. `ocupacion` cuenta papeletas y solicitudes sin recoger; si ya
 * estaba en ese puesto (`actual`), él es uno de los contados y no ocupa otra
 * plaza: está lleno solo si, sin él, no queda sitio.
 */
export function estadoDelCupo(
  puesto: string, puestos: PuestoDelCatalogo[], ocupacion: Record<string, number>, actual: string | null,
): EstadoDelCupo | null {
  const cupo = puestoDelCatalogo(puesto, puestos)?.cupo
  if (!cupo) return null
  const ocupados = ocupacion[puesto] ?? 0
  const otros = ocupados - (actual === puesto ? 1 : 0)
  return { ocupados, cupo, lleno: otros >= cupo }
}

/**
 * El puesto de una solicitud, o lo que se dice si no lo trae: quien pide la
 * papeleta en su área sin haber salido antes se apunta sin puesto, y se le da
 * en Túnicas.
 */
export const puestoOPorConfirmar = (puesto: string | null) => puesto ?? 'Puesto por confirmar'

/** «06/05/2009», como en la hoja: la fecha de nacimiento es lo que distingue a dos Alejandro García. */
export function fechaCorta(iso: string) {
  const [anio, mes, dia] = iso.slice(0, 10).split('-')
  return `${dia}/${mes}/${anio}`
}

/** El día AAAA-MM-DD de una fecha del censo, para un campo de fecha. */
export const diaDe = (iso: string) => iso.slice(0, 10)

/** «1.250,00 €»: el de toda la web. */
export { euros } from '../../../lib/euros'

/** 145 → «1,45»: la altura de hombro como la dicta quien talla. */
export const alturaEnMetros = (cm: number | null) => (cm === null ? '' : (cm / 100).toFixed(2).replace('.', ','))

export const METODOS: { valor: Exclude<MetodoPago, 'DOMICILIACION'>; etiqueta: string }[] = [
  { valor: 'EFECTIVO', etiqueta: 'Efectivo' },
  { valor: 'TARJETA', etiqueta: 'Tarjeta' },
  { valor: 'BIZUM', etiqueta: 'Bizum' },
  { valor: 'TRANSFERENCIA', etiqueta: 'Transferencia' },
]

export const NOMBRE_METODO: Record<string, string> = {
  EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta', BIZUM: 'Bizum', TRANSFERENCIA: 'Transferencia', DOMICILIACION: 'Domiciliación',
}

export const mensajeDe = (e: unknown, porDefecto: string) => (e instanceof Error && e.message ? e.message : porDefecto)

const NOMBRE_PRENDA: Record<string, string> = { TUNICA: 'túnica', CAPIROTE: 'capirote', FARAONA: 'faraona', CAPA: 'capa', OTRO: 'prenda' }

/** Una prenda del ropero por su nombre: «túnica 145-31». */
export const nombrePrenda = (p: { tipo: string; numero: string }) => `${NOMBRE_PRENDA[p.tipo] ?? 'prenda'} ${p.numero}`

/** «túnica 145-31, capirote 150 y cíngulo»: lo que alguien tiene sin devolver. */
export function ropaSinDevolver(prendas: { tipo: string; numero: string }[], cingulos: number) {
  const partes = [...prendas.map(nombrePrenda), ...(cingulos > 0 ? [cingulos === 1 ? 'cíngulo' : `${cingulos} cíngulos`] : [])]
  return partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

/**
 * El nombre que encabeza los avisos de la mesa. Media censo importado no
 * tiene el primer apellido aparte: entonces van los apellidos enteros, que
 * cortar por la primera palabra deja «de» en un «de la Torre».
 */
export const nombreEnAviso = (f: { nombre: string; primerApellido?: string | null; apellidos: string }) =>
  `${f.nombre} ${f.primerApellido ?? f.apellidos}`.trim()
