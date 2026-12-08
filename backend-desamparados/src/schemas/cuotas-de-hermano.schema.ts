import { type } from 'arktype';

// Euros con dos decimales como mucho; null, sin importe (la mesa lo pide a mano).
const importe = type('number > 0')
  .narrow((n) => n <= 9999 && Math.round(n * 100) === n * 100)
  .describe('un importe mayor que 0 y de 9999 € como mucho, con dos decimales como mucho')
  .or('null');

/** CMS → Tesorería: los importes de la cuota de hermano por edad. */
export const cuotasDeHermanoSchema = type({ body: { mayorDe11: importe, hasta11: importe } });
