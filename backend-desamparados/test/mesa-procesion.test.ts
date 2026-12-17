// Reglas de la mesa de la procesión sin base de datos: la altura de hombro
// dictada al tallar, la talla escrita en el número de la túnica, qué ropa se
// propone a quien vuelve.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  alturaHombroEnCm,
  compararNumerosDePrenda,
  criteriosDeBusquedaDePrenda,
  normalizarNumeroPrenda,
  propuestaDeRopa,
  tallaDeTunica,
} from '../src/domain/mesa-procesion.js';

describe('la altura de hombro', () => {
  test('se dicta en metros, con coma o con punto, y se guarda en centímetros', () => {
    assert.equal(alturaHombroEnCm('1,45'), 145);
    assert.equal(alturaHombroEnCm('1.54'), 154);
    assert.equal(alturaHombroEnCm('1,5'), 150);
    assert.equal(alturaHombroEnCm('1.4 m'), 140);
  });

  test('también vale en centímetros', () => {
    assert.equal(alturaHombroEnCm('145'), 145);
    assert.equal(alturaHombroEnCm('160 cm'), 160);
  });

  test('lo que no es una altura de hombro razonable no se guarda', () => {
    for (const texto of ['', 'alto', '14,5', '1450', '0,90', '2,40', '1,4,5']) {
      assert.equal(alturaHombroEnCm(texto), null, texto);
    }
  });
});

describe('el número de las prendas', () => {
  test('la túnica «M-23» es de la talla M', () => {
    assert.equal(tallaDeTunica('M-23'), 'M');
    assert.equal(tallaDeTunica('3xl-4'), '3XL');
    assert.equal(tallaDeTunica('XL - 107'), 'XL');
  });

  test('un número sin guion no dice talla', () => {
    assert.equal(tallaDeTunica('XL'), null);
    assert.equal(tallaDeTunica('150'), null);
  });

  test('se guarda sin espacios y en mayúsculas', () => {
    assert.equal(normalizarNumeroPrenda(' 21m '), '21M');
    assert.equal(normalizarNumeroPrenda('m - 23'), 'M-23');
  });
});

describe('la ropa que se propone', () => {
  const sinNada = { anterior: null, prestadas: [], tieneTunicaPropia: false, puestoDeLaFicha: null };
  const anterior = {
    puesto: 'Nazareno', numTunicaAsignada: 'L-7', numCapiroteAsignado: '150',
    numFaraonaAsignada: null, origenTunica: 'ROPERO' as const,
  };

  test('lo que ya tiene prestado manda sobre lo del año pasado', () => {
    const p = propuestaDeRopa({ ...sinNada, anterior, prestadas: [{ tipo: 'TUNICA', numero: 'M-31' }] });
    assert.deepEqual(p.tunica, { origen: 'ROPERO', numero: 'M-31' });
    assert.equal(p.capirote, '150');
    assert.equal(p.puesto, 'Nazareno');
  });

  test('si no tiene nada prestado, lo que llevó la última vez', () => {
    const p = propuestaDeRopa({ ...sinNada, anterior });
    assert.deepEqual(p.tunica, { origen: 'ROPERO', numero: 'L-7' });
    assert.equal(p.capirote, '150');
  });

  test('quien salió con túnica propia o sin túnica vuelve igual', () => {
    assert.equal(propuestaDeRopa({ ...sinNada, anterior: { ...anterior, numTunicaAsignada: null, origenTunica: 'PROPIA' } }).tunica.origen, 'PROPIA');
    assert.equal(propuestaDeRopa({ ...sinNada, anterior: { ...anterior, numTunicaAsignada: null, origenTunica: 'NINGUNA' } }).tunica.origen, 'NINGUNA');
  });

  test('quien sale por primera vez: túnica propia si su ficha lo dice; si no, del ropero sin número', () => {
    assert.deepEqual(propuestaDeRopa({ ...sinNada, tieneTunicaPropia: true }).tunica, { origen: 'PROPIA', numero: null });
    assert.deepEqual(propuestaDeRopa(sinNada).tunica, { origen: 'ROPERO', numero: null });
    assert.equal(propuestaDeRopa({ ...sinNada, puestoDeLaFicha: 'Trono' }).puesto, 'Trono');
  });

  test('el cíngulo va con la túnica: del ropero se presta, con la propia lleva el suyo, sin túnica ninguno', () => {
    assert.equal(propuestaDeRopa(sinNada).cingulo, 'PRESTADO');
    assert.equal(propuestaDeRopa({ ...sinNada, tieneTunicaPropia: true }).cingulo, 'PROPIO');
    assert.equal(propuestaDeRopa({ ...sinNada, anterior: { ...anterior, numTunicaAsignada: null, origenTunica: 'NINGUNA' } }).cingulo, 'NINGUNO');
  });

  test('la faraona de guardería se propone aparte del capirote', () => {
    const p = propuestaDeRopa({ ...sinNada, prestadas: [{ tipo: 'FARAONA', numero: '21M' }] });
    assert.equal(p.faraona, '21M');
    assert.equal(p.capirote, null);
  });
});

describe('la ropa de la ficha', () => {
  const sinNada = { anterior: null, prestadas: [], tieneTunicaPropia: false, puestoDeLaFicha: null };
  const anterior = {
    puesto: 'Nazareno', numTunicaAsignada: 'L-7', numCapiroteAsignado: '150',
    numFaraonaAsignada: null, origenTunica: 'ROPERO' as const,
  };

  test('sin papeleta anterior, la túnica de la ficha va por delante de la propia', () => {
    const ropaDeLaFicha = { tunica: 'M-40', tocado: null };
    assert.deepEqual(propuestaDeRopa({ ...sinNada, ropaDeLaFicha }).tunica, { origen: 'ROPERO', numero: 'M-40' });
    assert.deepEqual(propuestaDeRopa({ ...sinNada, ropaDeLaFicha, tieneTunicaPropia: true }).tunica, { origen: 'ROPERO', numero: 'M-40' });
  });

  test('el tocado de la ficha va a faraona, a capirote o a ninguno según el puesto', () => {
    const ropaDeLaFicha = { tunica: null, tocado: '77' };
    const p = (tocadoDelPuesto?: 'CAPIROTE' | 'FARAONA' | null) => propuestaDeRopa({ ...sinNada, ropaDeLaFicha, tocadoDelPuesto });
    assert.deepEqual([p('FARAONA').faraona, p('FARAONA').capirote], ['77', null]);
    assert.deepEqual([p('CAPIROTE').faraona, p('CAPIROTE').capirote], [null, '77']);
    assert.deepEqual([p(undefined).faraona, p(undefined).capirote], [null, '77']);
    assert.deepEqual([p(null).faraona, p(null).capirote], [null, null]);
  });

  test('con papeleta anterior se ignora lo de la ficha', () => {
    const p = propuestaDeRopa({ ...sinNada, anterior, ropaDeLaFicha: { tunica: 'M-40', tocado: '77' }, tocadoDelPuesto: 'FARAONA' });
    assert.deepEqual(p.tunica, { origen: 'ROPERO', numero: 'L-7' });
    assert.equal(p.capirote, '150');
    assert.equal(p.faraona, null);
  });

  test('lo que tiene prestado en casa manda sobre lo de la ficha', () => {
    const p = propuestaDeRopa({
      ...sinNada, ropaDeLaFicha: { tunica: 'M-40', tocado: '77' }, tocadoDelPuesto: 'CAPIROTE',
      prestadas: [{ tipo: 'TUNICA', numero: 'M-31' }, { tipo: 'CAPIROTE', numero: '12' }],
    });
    assert.deepEqual(p.tunica, { origen: 'ROPERO', numero: 'M-31' });
    assert.equal(p.capirote, '12');
  });
});

describe('buscar una prenda por lo que se teclea', () => {
  test('un número completo se guarda igual: «M-23» no cambia', () => {
    assert.equal(normalizarNumeroPrenda('M-23'), 'M-23');
  });

  test('«M2» y «M-2» buscan lo que empieza por «M-2»', () => {
    assert.deepEqual(criteriosDeBusquedaDePrenda('m2').empiezaPor, ['M-2', 'M2']);
    assert.deepEqual(criteriosDeBusquedaDePrenda('M-2').empiezaPor, ['M-2']);
    assert.deepEqual(criteriosDeBusquedaDePrenda('3xl 4').empiezaPor, ['3XL-4', '3XL4']);
  });

  test('solo la talla busca las de esa talla', () => {
    assert.deepEqual(criteriosDeBusquedaDePrenda('M').empiezaPor, ['M']);
    assert.deepEqual(criteriosDeBusquedaDePrenda('M-').empiezaPor, ['M-']);
  });

  test('solo cifras: ese número en todas las tallas', () => {
    assert.deepEqual(criteriosDeBusquedaDePrenda('23'), { empiezaPor: ['23'], contiene: ['-23'] });
  });

  test('vacío no busca nada', () => {
    assert.deepEqual(criteriosDeBusquedaDePrenda('  '), { empiezaPor: [], contiene: [] });
  });

  test('orden natural: talla y número', () => {
    const ordenadas = ['XL-1', 'M-10', 'M-2', 'L-3', '150', 'S-9', '3XL-1', 'XXL-1'].sort(compararNumerosDePrenda);
    assert.deepEqual(ordenadas, ['150', 'S-9', 'M-2', 'M-10', 'L-3', 'XL-1', 'XXL-1', '3XL-1']);
  });
});
