import { after, before } from 'node:test';
import db from '../../src/config/db.js';
import { CLAVE_NUMERO_VISIBLE } from '../../src/services/numero-visible.service.js';

/**
 * Pone el ajuste «Enseñar número y antigüedad» y devuelve cómo dejarlo como
 * estaba. Directo a la base, sin auditoría, como `encenderModulos`.
 */
export async function ponerNumeroVisible(visible: boolean): Promise<() => Promise<void>> {
  const antes = await db.configuracion.findUnique({ where: { key: CLAVE_NUMERO_VISIBLE }, select: { value: true } });
  const value = visible ? 'si' : 'no';
  await db.configuracion.upsert({ where: { key: CLAVE_NUMERO_VISIBLE }, update: { value }, create: { key: CLAVE_NUMERO_VISIBLE, value } });
  return async () => {
    if (antes) await db.configuracion.update({ where: { key: CLAVE_NUMERO_VISIBLE }, data: { value: antes.value } });
    else await db.configuracion.deleteMany({ where: { key: CLAVE_NUMERO_VISIBLE } });
  };
}

/**
 * Para los ficheros que prueban cómo se reparten los números: apagado (lo de
 * partida) aprobar no da número, y lo que comprueban es el reparto. Se llama
 * antes de declarar el after() que cierra la conexión, en el mismo nivel: los
 * after() corren en el orden en que se declaran.
 */
export function conNumerosVisibles(): void {
  let restaurar: (() => Promise<void>) | null = null;
  // Sin base, nada que encender: cada prueba ya se omite con su motivo.
  before(async () => { restaurar = await ponerNumeroVisible(true).catch(() => null); });
  after(async () => { await restaurar?.(); });
}
