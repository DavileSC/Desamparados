/**
 * La cuota de hermano depende de la edad: una para los mayores de 11 años y
 * otra para los de 11 o menos. Cuenta la edad cumplida el 1 de enero del año
 * de la cuota, no la del día en que se paga: así dos hermanos nacidos el
 * mismo año pagan lo mismo aunque uno venga a la mesa antes de su cumpleaños.
 *
 * Los importes los pone Tesorería en el CMS y empiezan vacíos: hasta que
 * los diga el Grupo, la mesa pide escribirlos a mano.
 */

/** La edad hasta la que se paga la cuota pequeña, incluida. */
export const EDAD_CUOTA_MENOR = 11;

export interface ImportesCuotaHermano {
  /** Más de 11 años el 1 de enero. */
  mayorDe11: number | null;
  /** 11 años o menos el 1 de enero. */
  hasta11: number | null;
}

export const SIN_IMPORTES: ImportesCuotaHermano = { mayorDe11: null, hasta11: null };

export type TramoCuota = 'MAYOR_DE_11' | 'HASTA_11';

/** Los años cumplidos el 1 de enero de `year`: quien nace el 1 de enero ya los cumple ese día. */
export function edadElUnoDeEnero(fechaNacimiento: Date, year: number): number {
  // La fecha de nacimiento se guarda como día, a medianoche UTC: se leen sus partes en UTC.
  const edad = year - fechaNacimiento.getUTCFullYear();
  const nacioElUnoDeEnero = fechaNacimiento.getUTCMonth() === 0 && fechaNacimiento.getUTCDate() === 1;
  return nacioElUnoDeEnero ? edad : edad - 1;
}

/** Qué cuota le toca a una persona en `year`, y cuánto es si ya está puesto el importe. */
export function cuotaDeHermanoPara(fechaNacimiento: Date, year: number, importes: ImportesCuotaHermano) {
  const edad = Math.max(0, edadElUnoDeEnero(fechaNacimiento, year));
  const tramo: TramoCuota = edad <= EDAD_CUOTA_MENOR ? 'HASTA_11' : 'MAYOR_DE_11';
  return { year, edad, tramo, importe: tramo === 'HASTA_11' ? importes.hasta11 : importes.mayorDe11 };
}

/**
 * El concepto del recibo de la cuota que emite la mesa. Si ya tiene un
 * recibo con ese nombre ese año (uno anulado, por ejemplo), se numera: el
 * concepto es parte de la clave única del recibo.
 */
export function conceptoCuotaDeHermano(year: number, ocupados: readonly string[]): string {
  const base = `Cuota de hermano ${year}`;
  if (!ocupados.includes(base)) return base;
  for (let n = 2; ; n++) {
    const otro = `${base} (${n})`;
    if (!ocupados.includes(otro)) return otro;
  }
}
