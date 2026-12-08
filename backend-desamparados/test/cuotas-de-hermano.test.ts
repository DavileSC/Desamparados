// La cuota de hermano por edad: cuenta la cumplida el 1 de enero del año.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conceptoCuotaDeHermano, cuotaDeHermanoPara, edadElUnoDeEnero } from '../src/domain/cuotas-de-hermano.js';

const dia = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

test('la edad del 1 de enero: quien nace ese día ya los cumple; quien nace el 2, todavía no', () => {
  assert.equal(edadElUnoDeEnero(dia(2016, 1, 1), 2027), 11);
  assert.equal(edadElUnoDeEnero(dia(2015, 1, 1), 2027), 12);
  assert.equal(edadElUnoDeEnero(dia(2015, 1, 2), 2027), 11);
  assert.equal(edadElUnoDeEnero(dia(2015, 12, 31), 2027), 11);
});

test('11 o menos paga la pequeña; más de 11, la grande; sin importe puesto, null', () => {
  const importes = { mayorDe11: 30, hasta11: 15 };
  assert.deepEqual(cuotaDeHermanoPara(dia(2016, 1, 1), 2027, importes), { year: 2027, edad: 11, tramo: 'HASTA_11', importe: 15 });
  assert.deepEqual(cuotaDeHermanoPara(dia(1978, 5, 12), 2027, importes), { year: 2027, edad: 48, tramo: 'MAYOR_DE_11', importe: 30 });
  assert.equal(cuotaDeHermanoPara(dia(1978, 5, 12), 2027, { mayorDe11: null, hasta11: 15 }).importe, null);
  // Nacido después del 1 de enero del año: no tiene edad negativa.
  assert.equal(cuotaDeHermanoPara(dia(2027, 2, 1), 2027, importes).edad, 0);
});

test('el concepto se numera si ya hay uno igual ese año', () => {
  assert.equal(conceptoCuotaDeHermano(2027, []), 'Cuota de hermano 2027');
  assert.equal(conceptoCuotaDeHermano(2027, ['Cuota de hermano 2027']), 'Cuota de hermano 2027 (2)');
  assert.equal(conceptoCuotaDeHermano(2027, ['Cuota de hermano 2027', 'Cuota de hermano 2027 (2)']), 'Cuota de hermano 2027 (3)');
});
