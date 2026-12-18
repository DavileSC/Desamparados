import { type } from 'arktype';
import { idParam } from '../config/common';
import { esDiaValido, motivoImporteInvalido } from '../domain/contabilidad.js';

const dia = type('string').narrow((valor) => esDiaValido(valor)).describe('una fecha AAAA-MM-DD que exista');

const importe = type('number').narrow((n, ctx) => {
  const motivo = motivoImporteInvalido(n);
  return motivo === null || ctx.reject({ problem: `el importe ${motivo}` });
});

// El VARCHAR(300) de la nota: más largo, la base respondía 500.
const nota = type('string').narrow((s) => s.length <= 300 && !/[<>]/.test(s)).describe('una nota de hasta 300 caracteres, sin < ni >');

export const traspasoSchema = type({
  body: { sentido: "'A_BANCO' | 'A_CAJA'", importe, "fecha?": dia, "nota?": nota },
});

export const idCuentasSchema = type({ params: { id: idParam } });
