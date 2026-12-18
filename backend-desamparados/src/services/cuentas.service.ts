/**
 * Las cuentas de la tesorera: el dinero que hay en la caja y en el banco, los
 * últimos movimientos, lo que se debe y el deshacer del mismo día. La regla
 * (qué es caja, qué se puede deshacer) vive en `domain/cuentas.ts`.
 */
import { EstadoPago, MetodoPago, Prisma, SentidoTraspaso, TipoTransaccion } from '@prisma/client';
import db from '../config/db.js';
import { HttpError, NotFoundError } from '../utils/error.handle.js';
import { transactionWithRetry } from '../utils/transaction-retry.js';
import { AuditoriaService, ACCIONES_AUDITORIA, type MetaDeAuditoria } from './auditoria.service.js';
import { diaMadrid, inicioDiaMadrid, motivoFechaApunte, motivoImporteInvalido } from '../domain/contabilidad.js';
import { aCentimos } from '../domain/sepa.js';
import {
  MOTIVO_OTRO_DIA, centimosATexto, dondeDeUnApunte, esDeHoy, ordenarMovimientos, queDebe, queSePuedeDeshacer, saldosDeCuentas,
  type ApunteParaDeshacer, type DondeDelMovimiento, type EnlaceDeApunte,
} from '../domain/cuentas.js';
import { filasDeImpagos } from './recibo.service.js';

/** Cuántos movimientos enseña la pantalla, y cuántos hermanos de «Quién debe». */
const MOVIMIENTOS_A_LA_VISTA = 7;
const DEUDORES_A_LA_VISTA = 3;
/**
 * Cuántos se piden a cada tabla antes de mezclarlos. La base ordena por
 * instante y la pantalla por día y luego por cuándo se apuntó: dentro de un
 * mismo día pueden no coincidir, y con este margen los siete de arriba salen
 * bien aunque se apunte algo con otra hora del día.
 */
const CANDIDATOS_POR_ORIGEN = 30;

export interface MovimientoDeCuentas {
  clave: string;
  id: number;
  clase: 'apunte' | 'traspaso' | 'tienda';
  tipo: 'INGRESO' | 'GASTO' | 'TRASPASO';
  /** El día (AAAA-MM-DD, de Madrid). */
  fecha: string;
  concepto: string;
  detalle: string;
  /** Con quién es el cobro de un recibo (para decirlo al confirmar el deshacer); `null` en lo demás. */
  hermano: string | null;
  donde: DondeDelMovimiento;
  importe: string;
  deshacer: 'apunte' | 'cobro' | 'traspaso' | null;
}

const enlace = { select: { id: true } } as const;
const INCLUIR_PARA_DESHACER = {
  categoria: { select: { nombre: true } },
  hermano: { select: { nombre: true, apellidos: true } },
  talonarioLoteria: enlace, compraDeLoteria: enlace, ventaDeCaja: enlace, pedidoTienda: enlace,
  reembolsoDePedido: enlace, apadrinamiento: enlace, pagoEnLinea: enlace,
  recibo: { select: { estado: true, metodoPago: true, remesaId: true, createdAt: true, solicitud: enlace, papeleta: enlace } },
} satisfies Prisma.TransaccionInclude;

type ApunteCargado = Prisma.TransaccionGetPayload<{ include: typeof INCLUIR_PARA_DESHACER }>;
type Cliente = Prisma.TransactionClient | typeof db;

const enlaceDe = (a: ApunteCargado): EnlaceDeApunte | null =>
  a.talonarioLoteria || a.compraDeLoteria ? 'loteria'
    : a.ventaDeCaja ? 'caja'
      : a.pedidoTienda || a.reembolsoDePedido ? 'tienda'
        : a.apadrinamiento ? 'apadrinamiento'
          : a.pagoEnLinea ? 'donativo' : null;

/**
 * Lo que decide el deshacer de cada apunte. La misma función alimenta el botón
 * del resumen y la comprobación del POST: si discreparan, saldría un botón que
 * la API rechaza (o al revés).
 */
async function paraDeshacer(cliente: Cliente, apuntes: ApunteCargado[]): Promise<Map<number, ApunteParaDeshacer>> {
  const recibos = [...new Set(apuntes.flatMap((a) => (a.reciboId === null ? [] : [a.reciboId])))];
  const cuenta = new Map<number, number>();
  if (recibos.length > 0) {
    const grupos = await cliente.transaccion.groupBy({ by: ['reciboId'], where: { reciboId: { in: recibos } }, _count: { _all: true } });
    for (const g of grupos) cuenta.set(g.reciboId!, g._count._all);
  }
  return new Map(apuntes.map((a) => [a.id, {
    createdAt: a.createdAt, tipo: a.tipo, reciboId: a.reciboId, enlace: enlaceDe(a),
    recibo: a.recibo && {
      estado: a.recibo.estado, metodoPago: a.recibo.metodoPago, remesaId: a.recibo.remesaId, createdAt: a.recibo.createdAt,
      tieneSolicitud: a.recibo.solicitud !== null, tienePapeleta: a.recibo.papeleta !== null,
    },
    otrosApuntesDelRecibo: a.reciboId === null ? 0 : (cuenta.get(a.reciboId) ?? 1) - 1,
  }]));
}

const fotoApunte = (a: { tipo: TipoTransaccion; categoriaId: number; concepto: string; importe: Prisma.Decimal; fecha: Date; metodoPago: MetodoPago | null; reciboId?: number | null }) => ({
  tipo: a.tipo, categoriaId: a.categoriaId, concepto: a.concepto, importe: Number(a.importe), fecha: a.fecha.toISOString(), metodoPago: a.metodoPago, reciboId: a.reciboId ?? null,
});

async function nombreDe(meta: MetaDeAuditoria) {
  if (!meta.userId) return null;
  const u = await db.user.findUnique({ where: { id: meta.userId }, select: { nombre: true, apellidos: true } });
  return u ? `${u.nombre} ${u.apellidos ?? ''}`.trim().slice(0, 120) : null;
}

const aEuros = (centimos: number) => new Prisma.Decimal(centimos).div(100);
const nombreCompleto = (h: { nombre: string; apellidos: string }) => `${h.nombre} ${h.apellidos}`.trim();

/** Las sumas de siempre, hechas por la base: ni una fila de apuntes viaja hasta aquí. */
async function saldos() {
  const [porTipoYMetodo, tienda, traspasos] = await Promise.all([
    db.transaccion.groupBy({ by: ['tipo', 'metodoPago'], _sum: { importe: true } }),
    db.ingresoEfectivoTienda.aggregate({ _sum: { importe: true } }),
    db.traspasoCajaBanco.groupBy({ by: ['sentido'], _sum: { importe: true } }),
  ]);
  const suma = (tipo: TipoTransaccion, enEfectivo: boolean) => porTipoYMetodo
    .filter((g) => g.tipo === tipo && (g.metodoPago === MetodoPago.EFECTIVO) === enEfectivo)
    .reduce((t, g) => t + aCentimos(g._sum.importe ?? 0), 0);
  const traspaso = (sentido: SentidoTraspaso) => aCentimos(traspasos.find((g) => g.sentido === sentido)?._sum.importe ?? 0);
  return saldosDeCuentas({
    ingresosEfectivo: suma('INGRESO', true), gastosEfectivo: suma('GASTO', true),
    ingresosBanco: suma('INGRESO', false), gastosBanco: suma('GASTO', false),
    tiendaAlBanco: aCentimos(tienda._sum.importe ?? 0),
    traspasosABanco: traspaso('A_BANCO'), traspasosACaja: traspaso('A_CAJA'),
  });
}

export class CuentasService {
  static saldos = saldos;

  /** Todo lo que pinta la pantalla, en una petición. */
  static async resumen(ahora = new Date()) {
    const anio = Number(diaMadrid(ahora).slice(0, 4));
    const desde = inicioDiaMadrid(`${anio}-01-01`);
    const hasta = inicioDiaMadrid(`${anio + 1}-01-01`);

    const [saldo, delAnio, impagos, apuntes, tienda, traspasos] = await Promise.all([
      saldos(),
      db.transaccion.groupBy({ by: ['tipo'], where: { fecha: { gte: desde, lt: hasta } }, _sum: { importe: true } }),
      // Los mismos que la pestaña Impagos de Tesorería, sin el año en curso.
      filasDeImpagos(false, 1),
      db.transaccion.findMany({ orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }], take: CANDIDATOS_POR_ORIGEN, include: INCLUIR_PARA_DESHACER }),
      db.ingresoEfectivoTienda.findMany({ orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }], take: CANDIDATOS_POR_ORIGEN }),
      db.traspasoCajaBanco.findMany({ orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }], take: CANDIDATOS_POR_ORIGEN }),
    ]);
    const deshacer = await paraDeshacer(db, apuntes);

    const del = (tipo: TipoTransaccion) => aCentimos(delAnio.find((g) => g.tipo === tipo)?._sum.importe ?? 0);
    const deudores = [...impagos].sort((a, b) => b.total - a.total);

    const movimientos = ordenarMovimientos([
      ...apuntes.map((a) => ({
        fecha: a.fecha, creadoEl: a.createdAt, id: a.id, clase: 'apunte' as const,
        movimiento: {
          clave: `apunte-${a.id}`, id: a.id, clase: 'apunte', tipo: a.tipo, fecha: diaMadrid(a.fecha), concepto: a.concepto,
          detalle: a.hermano && a.reciboId !== null ? `${nombreCompleto(a.hermano)} · cobro de recibo` : a.categoria.nombre,
          hermano: a.hermano && a.reciboId !== null ? nombreCompleto(a.hermano) : null,
          donde: dondeDeUnApunte(a.metodoPago), importe: centimosATexto(aCentimos(a.importe)),
          deshacer: queSePuedeDeshacer(deshacer.get(a.id)!, ahora).deshacer,
        } satisfies MovimientoDeCuentas,
      })),
      ...tienda.map((t) => ({
        fecha: t.fecha, creadoEl: t.createdAt, id: t.id, clase: 'tienda' as const,
        movimiento: {
          clave: `tienda-${t.id}`, id: t.id, clase: 'tienda', tipo: 'TRASPASO', fecha: diaMadrid(t.fecha),
          concepto: 'Tienda: efectivo ingresado en el banco', detalle: t.nota ?? '', hermano: null, donde: 'CAJA_A_BANCO',
          importe: centimosATexto(aCentimos(t.importe)), deshacer: null,
        } satisfies MovimientoDeCuentas,
      })),
      ...traspasos.map((t) => ({
        fecha: t.fecha, creadoEl: t.createdAt, id: t.id, clase: 'traspaso' as const,
        movimiento: {
          clave: `traspaso-${t.id}`, id: t.id, clase: 'traspaso', tipo: 'TRASPASO', fecha: diaMadrid(t.fecha),
          concepto: t.sentido === 'A_BANCO' ? 'Efectivo llevado al banco' : 'Efectivo sacado del banco', detalle: t.nota ?? '', hermano: null,
          donde: t.sentido === 'A_BANCO' ? 'CAJA_A_BANCO' : 'BANCO_A_CAJA', importe: centimosATexto(aCentimos(t.importe)),
          deshacer: esDeHoy(t.createdAt, ahora) ? 'traspaso' : null,
        } satisfies MovimientoDeCuentas,
      })),
    ]).slice(0, MOVIMIENTOS_A_LA_VISTA).map((m) => m.movimiento);

    return {
      anio,
      saldos: { total: centimosATexto(saldo.total), caja: centimosATexto(saldo.caja), banco: centimosATexto(saldo.banco) },
      delAnio: { entrado: centimosATexto(del('INGRESO')), salido: centimosATexto(del('GASTO')) },
      deben: {
        hermanos: deudores.length,
        importe: centimosATexto(deudores.reduce((t, d) => t + Math.round(d.total * 100), 0)),
        primeros: deudores.slice(0, DEUDORES_A_LA_VISTA).map((d) => ({
          hermanoId: d.hermano.id, nombre: nombreCompleto(d.hermano), que: queDebe(d.cuotas.map((c) => c.year)),
          importe: centimosATexto(Math.round(d.total * 100)),
        })),
      },
      movimientos,
    };
  }

  /** Lleva efectivo al banco o lo saca de él. Un traspaso no es ni ingreso ni gasto. */
  static async traspasar(datos: { sentido: SentidoTraspaso; importe: number; fecha?: string; nota?: string }, meta: MetaDeAuditoria, ahora = new Date()) {
    const dia = datos.fecha ?? diaMadrid(ahora);
    const motivoImporte = motivoImporteInvalido(datos.importe);
    if (motivoImporte) throw new HttpError(`El importe ${motivoImporte}.`);
    const motivoFecha = motivoFechaApunte(dia, ahora);
    if (motivoFecha) throw new HttpError(`La fecha ${motivoFecha}.`);
    const nota = datos.nota?.trim() || null;
    const apuntadoPor = await nombreDe(meta);
    const creado = await db.traspasoCajaBanco.create({
      data: { fecha: inicioDiaMadrid(dia), importe: aEuros(Math.round(datos.importe * 100)), sentido: datos.sentido, nota, apuntadoPor },
    });
    await AuditoriaService.log(ACCIONES_AUDITORIA.CUENTAS_TRASPASO, meta, 'traspasoCajaBanco', creado.id, {
      despues: { fecha: dia, importe: datos.importe, sentido: datos.sentido, nota },
    });
    return { id: creado.id, clave: `traspaso-${creado.id}` };
  }

  /** Borra un traspaso, solo el mismo día en que se apuntó. */
  static async borrarTraspaso(id: number, meta: MetaDeAuditoria, ahora = new Date()) {
    const traspaso = await db.traspasoCajaBanco.findUnique({ where: { id } });
    if (!traspaso) throw new NotFoundError('Ese traspaso no existe.');
    if (!esDeHoy(traspaso.createdAt, ahora)) throw new HttpError(MOTIVO_OTRO_DIA, 409);
    // `deleteMany`: si dos personas lo deshacen a la vez, la segunda ve 0 y no revienta en un 500.
    const { count } = await db.traspasoCajaBanco.deleteMany({ where: { id } });
    if (count !== 1) throw new NotFoundError('Ese traspaso ya no existe.');
    await AuditoriaService.log(ACCIONES_AUDITORIA.CUENTAS_TRASPASO_BORRAR, meta, 'traspasoCajaBanco', id, {
      antes: { fecha: diaMadrid(traspaso.fecha), importe: Number(traspaso.importe), sentido: traspaso.sentido, nota: traspaso.nota },
    });
    return { id };
  }

  /**
   * Deshace lo apuntado hoy: un apunte a mano se borra; el cobro de un recibo
   * en mano se borra y el recibo vuelve a quedar pendiente, sin fecha ni forma
   * de pago. Todo en una transacción, con el estado del recibo condicionado
   * para la carrera con una devolución o una remesa.
   */
  static async deshacerApunte(id: number, meta: MetaDeAuditoria, ahora = new Date()) {
    const resultado = await transactionWithRetry(async (tx) => {
      const apunte = await tx.transaccion.findUnique({ where: { id }, include: INCLUIR_PARA_DESHACER });
      if (!apunte) throw new NotFoundError('El apunte no existe.');
      const { deshacer, motivo } = queSePuedeDeshacer((await paraDeshacer(tx, [apunte])).get(id)!, ahora);
      if (!deshacer) throw new HttpError(motivo!, 409);

      if (deshacer === 'cobro') {
        const vuelto = await tx.recibo.updateMany({
          where: { id: apunte.reciboId!, estado: EstadoPago.PAGADO },
          data: { estado: EstadoPago.PENDIENTE, fechaPago: null, metodoPago: null },
        });
        if (vuelto.count !== 1) throw new HttpError('El recibo ya no consta como pagado: recarga la pantalla.', 409);
      }
      const borrado = await tx.transaccion.deleteMany({ where: { id, reciboId: apunte.reciboId } });
      if (borrado.count !== 1) throw new HttpError('Ese apunte ya se había deshecho.', 409);
      return { apunte, deshacer };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const { apunte, deshacer } = resultado;
    if (deshacer === 'cobro') {
      await AuditoriaService.log(ACCIONES_AUDITORIA.CUENTAS_COBRO_DESHACER, meta, 'recibo', apunte.reciboId!, {
        antes: { apunteId: id, ...fotoApunte(apunte), reciboEstado: EstadoPago.PAGADO },
        despues: { reciboEstado: EstadoPago.PENDIENTE },
      });
    } else {
      await AuditoriaService.log(ACCIONES_AUDITORIA.TRANSACCION_ELIMINAR, meta, 'transaccion', id, { antes: fotoApunte(apunte) });
    }
    return { id, deshecho: deshacer };
  }
}
