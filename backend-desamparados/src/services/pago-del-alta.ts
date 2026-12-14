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
