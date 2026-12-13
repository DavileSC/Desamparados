import db from '../config/db';
import { HttpError } from '../utils/error.handle';
import { ModulosService } from './modulos.service.js';

export interface PagoDelAlta {
  forma: 'DOMICILIACION' | 'EFECTIVO';
  iban?: string;
  titularidad?: 'PROPIA' | 'FAMILIAR_HERMANO' | 'OTRA_PERSONA';
  titularCuenta?: string;
}

/**
 * La cuota que se elige al apuntarse, la misma en las tres altas (la pública,
 * «Apuntar a un familiar» y «Hacerme hermano»). Domiciliar solo vale con las
 * remesas encendidas: sin ellas nadie carga el recibo en el banco, y un IBAN
 * guardado sin uso es un dato bancario de más. Devuelve si va domiciliada.
 */
export async function comprobarPagoDelAlta(pago: PagoDelAlta | undefined): Promise<boolean> {
  if (pago?.forma !== 'DOMICILIACION') return false;
  if (!(await ModulosService.activo('remesas'))) {
    throw new HttpError('La cuota se paga en Secretaría: aquí no se domicilia.');
  }
  if (!pago.iban) throw new HttpError('Para domiciliar la cuota hace falta el IBAN de la cuenta.');
  if (!pago.titularidad) throw new HttpError('Indica quién es el titular de la cuenta.');
  if (pago.titularidad !== 'PROPIA' && !pago.titularCuenta?.trim()) throw new HttpError('Escribe el nombre del titular de la cuenta.');
  return true;
}

/**
 * La cuota de la cuenta, para apuntar a la familia sin volver a preguntarla
 * (primer acceso): sale de la ficha titular activa. Domiciliada solo si tiene
 * IBAN y las remesas están encendidas; si no, en efectivo, como también cuando
 * no hay ficha titular. «Propia» pasa tal cual: `altaDesdeLaCuenta` ya la
 * traduce según quien apunte sea hermano o no.
 */
export async function pagoDelTitular(userId: number): Promise<PagoDelAlta> {
  const ficha = await db.hermano.findFirst({
    where: { userId, esTitular: true, activo: true },
    select: { formaPagoPref: true, iban: true, titularidadCuenta: true, titularCuenta: true },
    orderBy: { id: 'asc' },
  });
  const domicilia = ficha?.formaPagoPref === 'DOMICILIACION' && Boolean(ficha.iban) && await ModulosService.activo('remesas');
  if (!ficha || !domicilia) return { forma: 'EFECTIVO' };
  const titularidad = ficha.titularidadCuenta ?? 'PROPIA';
  // Una titularidad ajena sin nombre no se puede domiciliar: mejor efectivo que un mandato a medias.
  if (titularidad !== 'PROPIA' && !ficha.titularCuenta?.trim()) return { forma: 'EFECTIVO' };
  return { forma: 'DOMICILIACION', iban: ficha.iban!, titularidad, titularCuenta: ficha.titularCuenta ?? undefined };
}
