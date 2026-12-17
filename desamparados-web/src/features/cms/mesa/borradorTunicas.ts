import type { CinguloEnMesa, FichaDeMesa, OrigenTunica, TipoRopa } from '../../../lib/api/mesa'
import type { Salida } from '../../../lib/api/salidas'
import { cinguloInicial } from './cinguloInicial'
import { alturaEnMetros, puestoDelCatalogo } from './formato'

export type Tocado = 'CAPIROTE' | 'FARAONA' | 'NINGUNO'

/**
 * Lo que la mesa lleva escrito en la ficha de Túnicas de una persona. Va en
 * un solo objeto para que el probador lo guarde tal cual y, al volver a ella,
 * siga donde se dejó.
 */
export interface BorradorTunicas {
  puesto: string
  origen: OrigenTunica
  tunica: string
  tocado: Tocado
  capirote: string
  faraona: string
  cingulo: CinguloEnMesa
  altura: string
  observaciones: string
}

/**
 * El tocado que se propone: el que trae prestado, el del año pasado o el del
 * puesto. Un puesto sin tocado (los de trono) no lleva ninguno.
 */
function tocadoInicial(ficha: FichaDeMesa, puesto: string, salida: Salida): Tocado {
  const catalogo = puestoDelCatalogo(puesto, salida.puestos)
  if (catalogo && !catalogo.tocado) return 'NINGUNO'
  if (ficha.propuesta.faraona) return 'FARAONA'
  if (ficha.propuesta.capirote) return 'CAPIROTE'
  return catalogo?.tocado ?? 'NINGUNO'
}

/**
 * Lo que llega propuesto: la túnica del año pasado (o la que trae sin
 * devolver), su tocado, el cíngulo, su talla. El puesto manda también al
 * abrir: uno sin túnica llega con túnica y cíngulo «No lleva» aunque el año
 * pasado llevara, y uno sin tocado, sin capirote ni faraona.
 */
export function borradorInicial(ficha: FichaDeMesa, salida: Salida): BorradorTunicas {
  const puesto = ficha.solicitud?.puesto ?? ficha.propuesta.puesto
  const catalogo = puestoDelCatalogo(puesto, salida.puestos)
  const sinTunica = catalogo ? !catalogo.tunica : false
  const origen: OrigenTunica = sinTunica ? 'NINGUNA' : ficha.propuesta.tunica.origen
  return {
    puesto,
    origen,
    tunica: sinTunica ? '' : ficha.propuesta.tunica.numero ?? '',
    tocado: tocadoInicial(ficha, puesto, salida),
    capirote: ficha.propuesta.capirote ?? '',
    faraona: ficha.propuesta.faraona ?? '',
    cingulo: sinTunica
      ? 'NINGUNO'
      : cinguloInicial(ficha.propuesta.cingulo, ficha.cingulos.enElRopero, ficha.cingulosSinDevolver.length > 0),
    altura: alturaEnMetros(ficha.alturaHombro),
    observaciones: ficha.solicitud?.observaciones ?? '',
  }
}

export const mismoBorrador = (a: BorradorTunicas, b: BorradorTunicas) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Los números de prenda que se le van a dar, solo los que cuentan: la túnica
 * si es del ropero, y el capirote o la faraona según el tocado elegido.
 */
export function numerosDelBorrador(b: BorradorTunicas): { tipo: TipoRopa; numero: string }[] {
  const numeros: { tipo: TipoRopa; numero: string }[] = []
  if (b.origen === 'ROPERO' && b.tunica.trim()) numeros.push({ tipo: 'TUNICA', numero: b.tunica.trim() })
  if (b.tocado === 'CAPIROTE' && b.capirote.trim()) numeros.push({ tipo: 'CAPIROTE', numero: b.capirote.trim() })
  if (b.tocado === 'FARAONA' && b.faraona.trim()) numeros.push({ tipo: 'FARAONA', numero: b.faraona.trim() })
  return numeros
}
