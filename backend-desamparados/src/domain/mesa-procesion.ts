/**
 * Reglas de la mesa de la procesión que no necesitan base de datos: la altura
 * de hombro tal como la dicta quien talla, la talla que lleva escrita el
 * número de una túnica y qué ropa proponer a quien vuelve un año más.
 */

export type Origen = 'ROPERO' | 'PROPIA' | 'NINGUNA';

/** Lo que hace el tallaje al hombro razonable: ni un niño ni un error de tecleo. */
const ALTURA_MINIMA_CM = 100;
const ALTURA_MAXIMA_CM = 220;

/**
 * La altura de hombro en centímetros. Quien talla la dicta en metros («1,45»,
 * «1.5») y la ficha la guarda en centímetros (145); se aceptan las dos
 * formas. `null` si no se entiende o se sale de lo razonable.
 */
export function alturaHombroEnCm(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.').replace(/\s*(m|cm)$/i, '');
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(limpio)) return null;
  const valor = Number(limpio);
  const cm = valor < 3 ? Math.round(valor * 100) : Math.round(valor);
  return cm >= ALTURA_MINIMA_CM && cm <= ALTURA_MAXIMA_CM ? cm : null;
}

/**
 * La talla que lleva escrita un número de prenda («M-23», «3XL-4»): la parte
 * de antes del guion. `null` si el número no lleva guion.
 */
export function tallaDeTunica(numero: string): string | null {
  const partes = /^([A-Za-z0-9]+)\s*-\s*\S+$/.exec(numero.trim());
  return partes ? partes[1].toUpperCase() : null;
}

/** Un número de prenda tal como se guarda: sin espacios y en mayúsculas («m-23» → «M-23»). */
export function normalizarNumeroPrenda(numero: string): string {
  return numero.trim().replace(/\s+/g, '').toUpperCase();
}

/**
 * Lo que la mesa teclea para buscar una prenda, convertido en criterios sobre
 * el número guardado («M-23»): «M2» busca lo que empieza por «M-2»; «M» solo
 * las M (y «X», las XS, XL, XXL…); solo cifras («23»), el 23 de todas las
 * tallas, es decir, lo que va tras el guion empieza por esas cifras (o el
 * número sin talla de los capirotes). Distinto de `normalizarNumeroPrenda`,
 * que deja el número tal cual para guardarlo: aquí se adivina.
 */
export function criteriosDeBusquedaDePrenda(texto: string): { empiezaPor: string[]; contiene: string[] } {
  const limpio = normalizarNumeroPrenda(texto);
  if (!limpio) return { empiezaPor: [], contiene: [] };
  if (/^\d+$/.test(limpio)) return { empiezaPor: [limpio], contiene: [`-${limpio}`] };
  const partes = /^(\d?[A-Z]+)(-?)(\d*)$/.exec(limpio);
  if (!partes) return { empiezaPor: [limpio], contiene: [] };
  const [, talla, guion, cifras] = partes;
  // Sin guion ni cifras todavía se está escribiendo la talla («X» → XS, XL…).
  const completo = guion || cifras ? `${talla}-${cifras}` : talla;
  return { empiezaPor: [...new Set([completo, limpio])], contiene: [] };
}

const ORDEN_DE_TALLAS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL'];

/** Orden natural de los números de prenda: talla (de menor a mayor) y luego el número como número: «M-2» antes que «M-10». */
export function compararNumerosDePrenda(a: string, b: string): number {
  const trocear = (numero: string) => {
    const partes = /^(?:([A-Z0-9]*?)-)?(\d+)(.*)$/.exec(numero);
    if (!partes) return { talla: numero, cifras: Number.MAX_SAFE_INTEGER, resto: '' };
    return { talla: partes[1] ?? '', cifras: Number(partes[2]), resto: partes[3] };
  };
  const [x, y] = [trocear(a), trocear(b)];
  const [ix, iy] = [ORDEN_DE_TALLAS.indexOf(x.talla), ORDEN_DE_TALLAS.indexOf(y.talla)];
  // Sin talla, primero; una talla que no está en la lista, después de las conocidas y por orden alfabético.
  const rango = (talla: string, i: number) => (talla === '' ? -1 : i === -1 ? ORDEN_DE_TALLAS.length : i);
  return rango(x.talla, ix) - rango(y.talla, iy)
    || x.talla.localeCompare(y.talla)
    || x.cifras - y.cifras
    || x.resto.localeCompare(y.resto);
}

interface PapeletaAnterior {
  puesto: string;
  numTunicaAsignada: string | null;
  numCapiroteAsignado: string | null;
  numFaraonaAsignada: string | null;
  origenTunica: Origen | null;
}

/** Qué se propone con el cíngulo (la mesa lo cambia a «se le debe» si no quedan). */
type CinguloPropuesto = 'PRESTADO' | 'PROPIO' | 'NINGUNO';

interface Propuesta {
  puesto: string;
  tunica: { origen: Origen; numero: string | null };
  capirote: string | null;
  faraona: string | null;
  cingulo: CinguloPropuesto;
}

/** El cíngulo va con la túnica: del ropero, se presta; propia, lleva el suyo; sin túnica, ninguno. */
export const CINGULO_SEGUN_TUNICA: Record<Origen, CinguloPropuesto> = { ROPERO: 'PRESTADO', PROPIA: 'PROPIO', NINGUNA: 'NINGUNO' };

/**
 * Qué ropa proponer a quien llega a la mesa. Primero, lo que tenga sin
 * devolver del ropero (lo trae y se le vuelve a dar); si no, lo que llevó
 * la última vez, que ya estará lavado; si nunca salió, túnica propia si su
 * ficha lo dice. El cíngulo, según la túnica. La mesa lo ve rellenado y
 * cambia lo que haga falta.
 *
 * Quien nunca ha sacado papeleta y trae números de ropa en su ficha
 * (Secretaría o el censo importado los apuntan) los lleva ya puestos: el número escrito
 * es más concreto que la talla o que «tiene túnica propia». Con papeleta
 * anterior no se tocan: manda lo que llevó la última vez.
 */
export function propuestaDeRopa(entrada: {
  anterior: PapeletaAnterior | null;
  prestadas: { tipo: string; numero: string }[];
  tieneTunicaPropia: boolean;
  puestoDeLaFicha: string | null;
  /** Los números de la ficha para este año, sin papeleta anterior que los contradiga. */
  ropaDeLaFicha?: { tunica: string | null; tocado: string | null };
  /**
   * El tocado del puesto propuesto según el catálogo de la salida. `undefined`:
   * puesto desconocido (se supone capirote); `null`: el puesto no lleva tocado.
   */
  tocadoDelPuesto?: 'CAPIROTE' | 'FARAONA' | null;
}): Propuesta {
  const { anterior, prestadas, tieneTunicaPropia, puestoDeLaFicha, ropaDeLaFicha, tocadoDelPuesto } = entrada;
  const prestada = (tipo: string) => prestadas.find((p) => p.tipo === tipo)?.numero ?? null;

  let tunica: Propuesta['tunica'];
  const tunicaEnCasa = prestada('TUNICA');
  const tunicaDeLaFicha = anterior === null ? ropaDeLaFicha?.tunica || null : null;
  if (tunicaEnCasa) tunica = { origen: 'ROPERO', numero: tunicaEnCasa };
  else if (tunicaDeLaFicha) tunica = { origen: 'ROPERO', numero: tunicaDeLaFicha };
  else if (anterior?.origenTunica === 'PROPIA' || (!anterior?.numTunicaAsignada && tieneTunicaPropia)) tunica = { origen: 'PROPIA', numero: null };
  else if (anterior?.origenTunica === 'NINGUNA') tunica = { origen: 'NINGUNA', numero: null };
  else tunica = { origen: 'ROPERO', numero: anterior?.numTunicaAsignada ?? null };

  // El tocado de la ficha va a la faraona o al capirote según lo que lleve el puesto.
  const tocadoDeLaFicha = anterior === null && tocadoDelPuesto !== null ? ropaDeLaFicha?.tocado || null : null;
  const tipoTocado = tocadoDelPuesto === 'FARAONA' ? 'FARAONA' : 'CAPIROTE';
  const deLaFichaPara = (tipo: 'CAPIROTE' | 'FARAONA') => (tocadoDeLaFicha && tipoTocado === tipo ? tocadoDeLaFicha : null);

  return {
    puesto: anterior?.puesto ?? puestoDeLaFicha ?? '',
    tunica,
    capirote: prestada('CAPIROTE') ?? anterior?.numCapiroteAsignado ?? deLaFichaPara('CAPIROTE'),
    faraona: prestada('FARAONA') ?? anterior?.numFaraonaAsignada ?? deLaFichaPara('FARAONA'),
    cingulo: CINGULO_SEGUN_TUNICA[tunica.origen],
  };
}
