import { diaEnMadrid } from '../../../lib/horaDeMadrid'
import type { CitaDelDia } from '../../../lib/api/procesion'
import type { TonoPildora } from '../listados/tonos'

export interface EstadoVisible { texto: 'Anuló' | 'Vino' | 'No vino' | 'Viene hoy' | 'Viene'; tono: TonoPildora }

/**
 * Lo que se le dice a Secretaría de cada cita. El estado guardado no basta:
 * NO_PRESENTADO lo pone el proceso de ausencias, que puede no haber pasado
 * aún, así que una reservada de un día que ya terminó se enseña como «No
 * vino» sin esperar a él.
 */
export function estadoVisible(estado: CitaDelDia['estado'], turno: { fecha: string; horaFin: string }, ahora: Date): EstadoVisible {
  if (estado === 'CANCELADA') return { texto: 'Anuló', tono: 'neutro' }
  if (estado === 'ATENDIDA') return { texto: 'Vino', tono: 'ok' }
  if (estado === 'NO_PRESENTADO') return { texto: 'No vino', tono: 'aviso' }
  if (new Date(turno.horaFin).getTime() < ahora.getTime()) return { texto: 'No vino', tono: 'aviso' }
  // El día se compara en Madrid: el turno guarda la medianoche en UTC y el reloj del equipo puede estar en otra zona.
  if (diaEnMadrid(turno.fecha) === diaEnMadrid(ahora)) return { texto: 'Viene hoy', tono: 'info' }
  return { texto: 'Viene', tono: 'info' }
}
