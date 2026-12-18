// Las cuentas de la tesorera, sin base de datos: el saldo de caja y banco, qué
// se puede deshacer y el orden de los últimos movimientos.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  centimosATexto, dondeDeUnApunte, esDeHoy, ordenarMovimientos, queDebe, queSePuedeDeshacer, saldosDeCuentas,
  type ApunteParaDeshacer, type SumasDeCuentas,
} from '../src/domain/cuentas.js';

const CERO: SumasDeCuentas = { ingresosEfectivo: 0, gastosEfectivo: 0, ingresosBanco: 0, gastosBanco: 0, tiendaAlBanco: 0, traspasosABanco: 0, traspasosACaja: 0 };

describe('saldos de caja y banco', () => {
  test('la caja es el efectivo cobrado menos el pagado y el llevado al banco; el banco, el resto', () => {
    const s = saldosDeCuentas({ ...CERO, ingresosEfectivo: 10000, gastosEfectivo: 2500, ingresosBanco: 5000, gastosBanco: 1000, tiendaAlBanco: 1000, traspasosABanco: 2000, traspasosACaja: 500 });
    assert.deepEqual(s, { caja: 10000 - 2500 - 1000 - 2000 + 500, banco: 5000 - 1000 + 1000 + 2000 - 500, total: 10000 - 2500 + 5000 - 1000 });
  });

  test('un traspaso cambia el dinero de sitio y el total no se mueve', () => {
    const antes = saldosDeCuentas({ ...CERO, ingresosEfectivo: 8000 });
    const despues = saldosDeCuentas({ ...CERO, ingresosEfectivo: 8000, traspasosABanco: 3000 });
    assert.deepEqual([despues.caja, despues.banco], [5000, 3000]);
    assert.equal(despues.total, antes.total);
  });

  test('puede salir negativo, sin saldo de partida', () => {
    assert.equal(saldosDeCuentas({ ...CERO, gastosEfectivo: 1250 }).caja, -1250);
    assert.equal(centimosATexto(-1250), '-12.50');
    assert.equal(centimosATexto(5), '0.05');
    assert.equal(centimosATexto(123456), '1234.56');
  });

  test('el efectivo es caja y cualquier otra forma de pago, también null, es banco', () => {
    assert.equal(dondeDeUnApunte('EFECTIVO'), 'CAJA');
    for (const m of ['TRANSFERENCIA', 'BIZUM', 'TARJETA', 'DOMICILIACION', null]) assert.equal(dondeDeUnApunte(m), 'BANCO', String(m));
  });
});

describe('qué se puede deshacer', () => {
  const AHORA = new Date('2026-12-18T12:00:00Z');
  const hoy = new Date('2026-12-18T09:00:00Z');
  const recibo = { estado: 'PAGADO', metodoPago: 'EFECTIVO', remesaId: null, createdAt: new Date('2026-12-01T09:00:00Z'), tieneSolicitud: false, tienePapeleta: false };
  const manual: ApunteParaDeshacer = { createdAt: hoy, tipo: 'GASTO', reciboId: null, enlace: null, recibo: null, otrosApuntesDelRecibo: 0 };
  const cobro: ApunteParaDeshacer = { createdAt: hoy, tipo: 'INGRESO', reciboId: 4, enlace: null, recibo, otrosApuntesDelRecibo: 0 };
  const quedaDe = (a: ApunteParaDeshacer) => queSePuedeDeshacer(a, AHORA).deshacer;

  test('un apunte a mano de hoy se borra; de otro día, no', () => {
    assert.equal(quedaDe(manual), 'apunte');
    assert.equal(quedaDe({ ...manual, createdAt: new Date('2026-12-17T09:00:00Z') }), null);
    assert.match(queSePuedeDeshacer({ ...manual, createdAt: new Date('2026-12-17T09:00:00Z') }, AHORA).motivo!, /hoy/);
  });

  test('el día es el de Madrid: la medianoche de allí no es la de UTC', () => {
    // 23:30 UTC del 17 ya es el 18 en Madrid (UTC+1): cuenta como hoy.
    assert.equal(esDeHoy(new Date('2026-12-17T23:30:00Z'), AHORA), true);
    assert.equal(esDeHoy(new Date('2026-12-17T22:30:00Z'), AHORA), false);
  });

  test('lo que apuntan la lotería, la caja, la tienda, un apadrinamiento o un donativo en línea no se deshace aquí', () => {
    for (const enlace of ['loteria', 'caja', 'tienda', 'apadrinamiento', 'donativo'] as const) {
      assert.equal(quedaDe({ ...manual, enlace }), null, enlace);
    }
  });

  test('un cobro de recibo en mano de hoy se deshace', () => {
    assert.equal(quedaDe(cobro), 'cobro');
  });

  test('no se deshace un cobro por domiciliación o remesa, una devolución, un recibo con más apuntes o uno que ya no está pagado', () => {
    assert.equal(quedaDe({ ...cobro, recibo: { ...recibo, metodoPago: 'DOMICILIACION' } }), null);
    assert.equal(quedaDe({ ...cobro, recibo: { ...recibo, remesaId: 3 } }), null);
    assert.equal(quedaDe({ ...cobro, tipo: 'GASTO' }), null);
    assert.equal(quedaDe({ ...cobro, otrosApuntesDelRecibo: 1 }), null);
    assert.equal(quedaDe({ ...cobro, recibo: { ...recibo, estado: 'DEVUELTO' } }), null);
    assert.equal(quedaDe({ ...cobro, recibo: null }), null);
  });

  test('no se deshace el cobro de una papeleta o solicitud ni el de un recibo que nació ya cobrado', () => {
    assert.equal(quedaDe({ ...cobro, recibo: { ...recibo, tienePapeleta: true } }), null);
    assert.equal(quedaDe({ ...cobro, recibo: { ...recibo, tieneSolicitud: true } }), null);
    assert.equal(quedaDe({ ...cobro, recibo: { ...recibo, createdAt: new Date(hoy.getTime() - 200) } }), null);
  });
});

describe('orden de los movimientos', () => {
  const m = (id: number, clase: string, fecha: string, creado: string) => ({ id, clase, fecha: new Date(fecha), creadoEl: new Date(creado) });

  test('lo más reciente primero y, en un empate total, por clase e id', () => {
    const orden = ordenarMovimientos([
      m(1, 'apunte', '2026-12-10T00:00:00Z', '2026-12-10T08:00:00Z'),
      m(2, 'apunte', '2026-12-16T00:00:00Z', '2026-12-16T08:00:00Z'),
      m(3, 'traspaso', '2026-12-16T00:00:00Z', '2026-12-16T09:00:00Z'),
      m(5, 'apunte', '2026-12-12T00:00:00Z', '2026-12-12T08:00:00Z'),
      m(6, 'apunte', '2026-12-12T00:00:00Z', '2026-12-12T08:00:00Z'),
    ]);
    assert.deepEqual(orden.map((x) => `${x.clase}-${x.id}`), ['traspaso-3', 'apunte-2', 'apunte-6', 'apunte-5', 'apunte-1']);
  });

  test('el traspaso de hoy, que guarda la medianoche, va delante de un apunte de hoy hecho antes', () => {
    // El apunte guarda la hora del día (10:30 en Madrid); el traspaso, las 00:00.
    const orden = ordenarMovimientos([
      m(7, 'apunte', '2026-12-18T09:30:00Z', '2026-12-18T09:30:00Z'),
      m(8, 'traspaso', '2026-12-17T23:00:00Z', '2026-12-18T11:00:00Z'),
    ]);
    assert.deepEqual(orden.map((x) => `${x.clase}-${x.id}`), ['traspaso-8', 'apunte-7']);
  });
});

test('quién debe, dicho en una frase', () => {
  assert.equal(queDebe([2025]), 'Cuota de 2025');
  assert.equal(queDebe([2025, 2024]), 'Cuotas de 2024 y 2025');
  assert.equal(queDebe([2023, 2025, 2024]), 'Cuotas de 2023, 2024 y 2025');
});
