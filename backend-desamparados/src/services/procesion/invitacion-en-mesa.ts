/**
 * La invitación al área de hermanos que la mesa ofrece al apuntar a alguien
 * que aún no tiene cuenta que se pueda usar (la del primer acceso, 14 días).
 *
 * Se manda siempre después de la operación de la mesa y nunca la rompe: el
 * módulo apagado, una cuenta que ya confirmó o un fallo cualquiera dejan la
 * inscripción o el alta hechas y solo cambian lo que se le dice a la pantalla.
 */
import db from '../../config/db.js';
import { esCuentaDeCustodia, esDireccionDeNadie } from '../../domain/cuenta-de-custodia.js';
import { PrimerAccesoService } from '../primer-acceso.service.js';
import type { MetaDeAuditoria } from '../auditoria.service.js';

export type InvitacionDeLaMesa = 'encolada' | 'no';

interface CuentaParaInvitar {
  email: string;
  active: boolean;
  primerAccesoPendiente: boolean;
  contrasenaPuestaEn: Date | null;
}

/**
 * Si la cuenta que gestiona la ficha (la propia o la del tutor) nunca se ha
 * estrenado, e `invitable` si además hay a dónde mandar el correo. La de
 * custodia es del censo importado: no es de nadie y no tiene correo real.
 */
export function cuentaWebDe(cuenta: CuentaParaInvitar | null): { cuentaWeb: 'sin-cuenta' | 'activa'; invitable: boolean } {
  if (!cuenta) return { cuentaWeb: 'sin-cuenta', invitable: false };
  const custodia = esCuentaDeCustodia(cuenta);
  const sinEstrenar = custodia || (cuenta.primerAccesoPendiente && cuenta.contrasenaPuestaEn === null);
  if (!sinEstrenar) return { cuentaWeb: 'activa', invitable: false };
  return { cuentaWeb: 'sin-cuenta', invitable: !custodia && cuenta.active && !esDireccionDeNadie(cuenta.email) };
}

/** Pone en la cola la invitación de la cuenta de esa ficha, si se puede. */
export async function invitarDesdeLaMesa(hermanoId: number, meta: MetaDeAuditoria): Promise<InvitacionDeLaMesa> {
  try {
    const ficha = await db.hermano.findUnique({
      where: { id: hermanoId },
      select: { userId: true, user: { select: { email: true, active: true, primerAccesoPendiente: true, contrasenaPuestaEn: true } } },
    });
    if (!ficha || !cuentaWebDe(ficha.user).invitable) return 'no';
    await PrimerAccesoService.invitar([ficha.userId], meta);
    return 'encolada';
  } catch (error) {
    // Sin datos de la persona en el registro: solo qué ha pasado.
    console.warn('[Mesa] La invitación no se ha podido encolar:', error instanceof Error ? error.message : error);
    return 'no';
  }
}
