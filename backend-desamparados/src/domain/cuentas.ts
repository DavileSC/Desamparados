/**
 * Las cuentas de la tesorera: cuánto dinero hay en la caja (efectivo) y cuánto
 * en el banco, y qué apuntes se pueden deshacer. Funciones puras: la base solo
 * aporta las sumas y las filas, y aquí se decide.
 *
 * Caja y banco salen del `metodoPago`, igual que 570 y 572 en la partida doble
 * (`cuentaDeTesoreria`): EFECTIVO es caja; cualquier otra forma, y también
 * `null`, es banco. Todo en céntimos enteros.
 */
import { diaMadrid } from './contabilidad.js';

/** Lo que suma la base, ya partido en caja y banco. */
export interface SumasDeCuentas {
  ingresosEfectivo: number;
  gastosEfectivo: number;
  ingresosBanco: number;
  gastosBanco: number;
  /** Efectivo de la tienda llevado al banco (`IngresoEfectivoTienda`). */
  tiendaAlBanco: number;
  traspasosABanco: number;
  traspasosACaja: number;
}

/**
 * Caja = lo cobrado en efectivo menos lo pagado en efectivo y menos el efectivo
 * llevado al banco, más el sacado de él. El banco, al revés. Puede salir
 * negativo: aún no hay saldo de partida, y se enseña tal cual.
 */
export function saldosDeCuentas(s: SumasDeCuentas): { caja: number; banco: number; total: number } {
  const caja = s.ingresosEfectivo - s.gastosEfectivo - s.tiendaAlBanco - s.traspasosABanco + s.traspasosACaja;
  const banco = s.ingresosBanco - s.gastosBanco + s.tiendaAlBanco + s.traspasosABanco - s.traspasosACaja;
  return { caja, banco, total: caja + banco };
}

/** Céntimos → «12.50», con signo si es negativo: el texto decimal que viaja por la API. */
export function centimosATexto(centimos: number): string {
  const absoluto = Math.abs(centimos);
  return `${centimos < 0 ? '-' : ''}${Math.floor(absoluto / 100)}.${String(absoluto % 100).padStart(2, '0')}`;
}

/** ¿Se hizo hoy, en el día de Madrid? El deshacer solo vale para lo de hoy. */
export const esDeHoy = (creadoEl: Date, ahora = new Date()): boolean => diaMadrid(creadoEl) === diaMadrid(ahora);

export const MOTIVO_OTRO_DIA = 'Solo se puede deshacer lo que se apuntó hoy.';

/** Quién apuntó algo que no es un apunte a mano: su sección sabe deshacerlo. */
export type EnlaceDeApunte = 'loteria' | 'caja' | 'tienda' | 'apadrinamiento' | 'donativo';

const DE_SU_SECCION: Record<EnlaceDeApunte, string> = {
  loteria: 'Este apunte es de la lotería: se deshace desde Lotería.',
  caja: 'Este apunte es de una venta de la caja de la tienda: se anula desde la caja.',
  tienda: 'Este apunte es de un pedido de la tienda: se corrige desde la tienda.',
  apadrinamiento: 'Este apunte es de un apadrinamiento: se corrige desde Apadrinamientos.',
  donativo: 'Este apunte es de un donativo en línea y lo apuntó el banco: no se deshace aquí.',
};

/** Lo que hay que saber de un apunte para decidir si se deshace. */
export interface ApunteParaDeshacer {
  createdAt: Date;
  tipo: 'INGRESO' | 'GASTO';
  reciboId: number | null;
  enlace: EnlaceDeApunte | null;
  recibo: ReciboDeUnCobro | null;
  /** Otros apuntes con el mismo recibo (devolución, comisión, otro cobro). */
  otrosApuntesDelRecibo: number;
}

export interface ReciboDeUnCobro {
  estado: string;
  metodoPago: string | null;
  remesaId: number | null;
  createdAt: Date;
  tieneSolicitud: boolean;
  tienePapeleta: boolean;
}

/**
 * Un recibo que nació ya cobrado (la cuota o la reemisión que cobra la mesa de
 * reparto, el recibo de una papeleta) se crea en la misma transacción que su
 * apunte: los separan milisegundos. Uno emitido para cobrar luego, cuando
 * menos varios segundos. Deshacer lo primero lo dejaría pendiente sin haberlo
 * estado nunca.
 */
export const SEGUNDOS_DE_UN_RECIBO_NACIDO_COBRADO = 5;

export interface QueSePuedeDeshacer {
  deshacer: 'apunte' | 'cobro' | null;
  /** Por qué no, para el 409; `null` si se puede. */
  motivo: string | null;
}

/**
 * Qué deshace «Deshacer» en un apunte: un apunte a mano (se borra), el cobro de
 * un recibo en mano (se borra y el recibo vuelve a pendiente), o nada. La
 * comparten el resumen (si sale el botón) y el POST (si se deja), para que no
 * puedan discrepar.
 */
export function queSePuedeDeshacer(a: ApunteParaDeshacer, ahora = new Date()): QueSePuedeDeshacer {
  const no = (motivo: string): QueSePuedeDeshacer => ({ deshacer: null, motivo });
  if (!esDeHoy(a.createdAt, ahora)) return no(MOTIVO_OTRO_DIA);
  if (a.enlace) return no(DE_SU_SECCION[a.enlace]);
  if (a.reciboId === null) return { deshacer: 'apunte', motivo: null };

  const r = a.recibo;
  if (!r) return no('No se encuentra el recibo de este apunte.');
  if (a.tipo !== 'INGRESO') return no('Este apunte es una devolución o una comisión de un recibo: se corrige desde Tesorería.');
  if (a.otrosApuntesDelRecibo > 0) return no('Este recibo tiene más apuntes (una devolución, una comisión): se corrige desde Tesorería.');
  if (r.estado !== 'PAGADO') return no('Este recibo ya no consta como pagado: se corrige desde Tesorería.');
  if (r.remesaId !== null || r.metodoPago === 'DOMICILIACION') return no('Este recibo se cobró por domiciliación: se corrige desde la remesa.');
  if (r.tieneSolicitud || r.tienePapeleta) return no('Este cobro es de una papeleta o de una solicitud de salida: se corrige desde la papeleta.');
  if (a.createdAt.getTime() - r.createdAt.getTime() < SEGUNDOS_DE_UN_RECIBO_NACIDO_COBRADO * 1000) {
    return no('Este recibo nació ya cobrado (en la mesa de reparto): no hay un recibo pendiente al que volver. Se corrige desde Tesorería.');
  }
  return { deshacer: 'cobro', motivo: null };
}

export type DondeDelMovimiento = 'CAJA' | 'BANCO' | 'CAJA_A_BANCO' | 'BANCO_A_CAJA';

/** Un apunte está en la caja si fue en efectivo; todo lo demás, también `null`, en el banco. */
export const dondeDeUnApunte = (metodoPago: string | null): 'CAJA' | 'BANCO' => (metodoPago === 'EFECTIVO' ? 'CAJA' : 'BANCO');

interface Ordenable { fecha: Date; creadoEl: Date; id: number; clase: string }

/**
 * Lo más reciente primero: por día (de Madrid), luego por cuándo se apuntó, y
 * por último por clase e id, que nunca empatan (notas del proyecto, §7). Por
 * día y no por instante: un traspaso guarda la medianoche y un apunte la hora
 * en que se hizo, y comparando instantes el traspaso de hoy quedaba detrás de
 * todo lo apuntado hoy aunque fuera lo último.
 */
export function ordenarMovimientos<T extends Ordenable>(movimientos: T[]): T[] {
  return [...movimientos].sort((a, b) =>
    diaMadrid(b.fecha).localeCompare(diaMadrid(a.fecha))
    || b.creadoEl.getTime() - a.creadoEl.getTime()
    || a.clase.localeCompare(b.clase)
    || b.id - a.id);
}

/** «Cuota de 2025», «Cuotas de 2024 y 2025», «Cuotas de 2023, 2024 y 2025». */
export function queDebe(años: number[]): string {
  const orden = [...new Set(años)].sort((a, b) => a - b).map(String);
  if (orden.length <= 1) return `Cuota de ${orden[0] ?? ''}`.trim();
  return `Cuotas de ${orden.slice(0, -1).join(', ')} y ${orden[orden.length - 1]}`;
}
