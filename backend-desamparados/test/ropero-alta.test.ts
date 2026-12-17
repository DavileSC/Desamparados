import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { leerLotesDeRopero, partirNumeroDePrenda, prendasDeLosLotes, ultimasPorTalla } from '../src/domain/ropero-alta.js';

describe('alta del ropero: lectura de los argumentos', () => {
  test('lee tipos y tallas, sin distinguir mayúsculas', () => {
    const r = leerLotesDeRopero(['Tunica', 'xs=2', 'M=3', 'CAPIROTE', 'l=1']);
    assert.deepEqual(r, {
      lotes: [
        { tipo: 'TUNICA', tallas: [{ talla: 'XS', cantidad: 2 }, { talla: 'M', cantidad: 3 }] },
        { tipo: 'CAPIROTE', tallas: [{ talla: 'L', cantidad: 1 }] },
      ],
    });
  });

  test('numera cada talla desde el 1', () => {
    const r = leerLotesDeRopero(['faraona', 'S=2', 'M=1']);
    assert.ok('lotes' in r);
    assert.deepEqual(prendasDeLosLotes(r.lotes).map((p) => p.numero), ['S-1', 'S-2', 'M-1']);
  });

  test('rechaza lo que está mal con un mensaje', () => {
    for (const malos of [[], ['tunica'], ['M=3'], ['manto', 'M=3'], ['tunica', 'M=0'], ['tunica', 'M=2.5'], ['tunica', 'M=-1'], ['tunica', 'M=x'], ['tunica', 'M=1', 'M=2'], ['tunica', 'M-1=2']]) {
      const r = leerLotesDeRopero(malos);
      assert.ok('error' in r, `debería rechazar ${JSON.stringify(malos)}`);
    }
  });
});

describe('alta del ropero por tallas: el número más alto', () => {
  test('parte el número por el último guion', () => {
    assert.deepEqual(partirNumeroDePrenda('M-40'), { talla: 'M', n: 40 });
    assert.equal(partirNumeroDePrenda('18'), null);
  });

  test('con huecos manda el más alto, no el recuento', () => {
    const r = ultimasPorTalla(['M-1', 'M-2', 'M-40', 'S-3', '18']);
    assert.deepEqual(r.find((t) => t.talla === 'M'), { talla: 'M', ultimo: 40, total: 3 });
    assert.deepEqual(r.find((t) => t.talla === 'S'), { talla: 'S', ultimo: 3, total: 1 });
    assert.equal(r.length, 2);
  });
});
