import { type } from 'arktype';

/**
 * `GET /resumen`: sin periodo, la semana. El año solo cuenta con `periodo=anio`
 * (en los otros dos se ignora) y es de cuatro cifras: ni 0 ni 99999.
 */
export const resumenDeVisitasSchema = type({
  query: {
    'periodo?': "'semana' | 'mes' | 'anio'",
    'anio?': type('string').matching(/^20\d{2}$/),
  },
});
