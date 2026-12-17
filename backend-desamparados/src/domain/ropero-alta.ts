/**
 * Lo que pide la orden `npm run ropero:alta` (scripts/alta-ropero.ts): qué
 * prendas dar de alta en el ropero, tipo a tipo y talla a talla. Vive aquí, sin
 * base de datos, para poder probarlo; el script solo lee y escribe.
 */
import type { TipoPrenda } from '@prisma/client';
import { compararTallas } from './prendas.js';

export const USO_ALTA_ROPERO = `Uso: npm run ropero:alta -- [--confirmar] tipo TALLA=n [TALLA=n ...] [tipo TALLA=n ...]

  tipo   tunica, capirote o faraona (da igual mayúsculas o minúsculas)
  TALLA  la talla de las prendas (XS, S, M, L, XL, 3XL...)
  n      cuántas hay de esa talla: se crean TALLA-1 ... TALLA-n

Ejemplo:
  npm run ropero:alta -- tunica S=56 M=95 capirote L=79 faraona M=28

Sin --confirmar solo cuenta lo que haría; con él, crea las que falten.`;

const TIPOS: Record<string, TipoPrenda> = { tunica: 'TUNICA', capirote: 'CAPIROTE', faraona: 'FARAONA' };

/** Tope por talla: un cero de más no llena el ropero de miles de prendas. */
const MAXIMO_POR_TALLA = 5000;

/** Lo mismo para el alta desde la web: una ventana pide menos que una orden en la consola. */
export const MAXIMO_POR_TALLA_WEB = 500;
export const MAXIMO_TALLAS_WEB = 20;

/** Una talla como la valida la orden: mayúsculas, letras y cifras, hasta 10. */
export const TALLA_VALIDA = /^[A-Z0-9]{1,10}$/;

/**
 * Parte «M-40» en talla y número: el número es lo que va tras el último guion.
 * Un número sin ese formato (prendas de antes de la numeración única) no tiene
 * talla ni número que seguir y devuelve null.
 */
export function partirNumeroDePrenda(numero: string): { talla: string; n: number } | null {
  const m = /^(.+)-(\d+)$/.exec(numero);
  return m ? { talla: m[1], n: Number(m[2]) } : null;
}

/**
 * Para cada talla, el número más alto que existe y cuántas prendas hay. El
 * siguiente se numera desde el más alto, no desde el recuento: si se borró la
 * M-12 quedan 39 pero la más alta sigue siendo la M-40.
 */
export function ultimasPorTalla(numeros: string[]): { talla: string; ultimo: number; total: number }[] {
  const porTalla = new Map<string, { ultimo: number; total: number }>();
  for (const numero of numeros) {
    const partido = partirNumeroDePrenda(numero);
    if (!partido) continue;
    const actual = porTalla.get(partido.talla) ?? { ultimo: 0, total: 0 };
    actual.ultimo = Math.max(actual.ultimo, partido.n);
    actual.total += 1;
    porTalla.set(partido.talla, actual);
  }
  // De XS a 4XL: el desplegable de la web las enseña en este orden.
  return [...porTalla].map(([talla, v]) => ({ talla, ...v })).sort((a, b) => compararTallas(a.talla, b.talla));
}

export interface LoteDeRopero {
  tipo: TipoPrenda;
  /** En el orden en que se pidieron. */
  tallas: { talla: string; cantidad: number }[];
}

/** El mismo nombre sin tildes y en minúsculas: «Túnica» vale como «tunica». */
function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Lee los argumentos tal como llegan de la línea de órdenes. Devuelve los
 * lotes o, si algo está mal, un mensaje en español que dice qué.
 */
export function leerLotesDeRopero(argumentos: string[]): { lotes: LoteDeRopero[] } | { error: string } {
  const lotes: LoteDeRopero[] = [];
  let actual: LoteDeRopero | null = null;

  for (const argumento of argumentos) {
    const par = /^([^=\s]+)=(.*)$/.exec(argumento);
    if (!par) {
      const tipo = TIPOS[sinTildes(argumento)];
      if (!tipo) return { error: `«${argumento}» no es un tipo de prenda: usa tunica, capirote o faraona.` };
      actual = lotes.find((l) => l.tipo === tipo) ?? null;
      if (!actual) {
        actual = { tipo, tallas: [] };
        lotes.push(actual);
      }
      continue;
    }

    if (!actual) return { error: `«${argumento}» va antes de decir de qué tipo de prenda es: empieza con tunica, capirote o faraona.` };
    const talla = par[1].toUpperCase();
    if (!TALLA_VALIDA.test(talla)) return { error: `«${par[1]}» no vale como talla: letras y números, sin guiones ni espacios.` };
    if (!/^\d+$/.test(par[2])) return { error: `«${argumento}»: la cantidad tiene que ser un número entero.` };
    const cantidad = Number(par[2]);
    if (cantidad < 1) return { error: `«${argumento}»: la cantidad tiene que ser 1 o más.` };
    if (cantidad > MAXIMO_POR_TALLA) return { error: `«${argumento}»: son demasiadas de una talla (el máximo es ${MAXIMO_POR_TALLA}).` };
    if (actual.tallas.some((t) => t.talla === talla)) return { error: `La talla ${talla} está repetida en el mismo tipo.` };
    actual.tallas.push({ talla, cantidad });
  }

  if (lotes.length === 0 || lotes.every((l) => l.tallas.length === 0)) return { error: 'No hay nada que dar de alta.' };
  const sinTallas = lotes.find((l) => l.tallas.length === 0);
  if (sinTallas) return { error: `Al tipo ${sinTallas.tipo.toLowerCase()} le faltan tallas (por ejemplo M=10).` };
  return { lotes };
}

/** Las prendas que salen de los lotes: `TALLA-1` ... `TALLA-n` de cada talla y tipo. */
export function prendasDeLosLotes(lotes: LoteDeRopero[]): { tipo: TipoPrenda; numero: string; talla: string }[] {
  return lotes.flatMap((lote) =>
    lote.tallas.flatMap(({ talla, cantidad }) =>
      Array.from({ length: cantidad }, (_, i) => ({ tipo: lote.tipo, numero: `${talla}-${i + 1}`, talla })),
    ),
  );
}
