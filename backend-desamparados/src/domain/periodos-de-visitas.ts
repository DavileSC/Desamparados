import { sumarDias } from './fecha-salida.js';

/**
 * Los periodos de «Estadísticas de visitas» y los nombres legibles de las
 * páginas. Días como `2026-12-21` (el de Madrid), sin horas.
 */

export type PeriodoDeVisitas = 'semana' | 'mes' | 'anio';

export interface RangoDeVisitas {
  desde: string;
  hasta: string;
  /** El periodo anterior hasta el mismo día, para comparar en justicia. `null` en el año. */
  antes: { desde: string; hasta: string } | null;
}

const diasDelMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes, 0)).getUTCDate();
const dosCifras = (n: number) => String(n).padStart(2, '0');

/**
 * Semana: del lunes a hoy, contra la pasada del lunes al mismo día de la semana.
 * Mes: del 1 a hoy, contra el mes anterior hasta el mismo día (acortado si ese
 * mes es más corto). Año: el año entero y sin comparación.
 */
export function rangoDelPeriodo(periodo: PeriodoDeVisitas, hoy: string, anio: number): RangoDeVisitas {
  if (periodo === 'anio') return { desde: `${anio}-01-01`, hasta: `${anio}-12-31`, antes: null };
  if (periodo === 'semana') {
    const diaSemana = (new Date(`${hoy}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
    const lunes = sumarDias(hoy, -diaSemana);
    return { desde: lunes, hasta: hoy, antes: { desde: sumarDias(lunes, -7), hasta: sumarDias(hoy, -7) } };
  }
  const a = Number(hoy.slice(0, 4));
  const m = Number(hoy.slice(5, 7));
  const d = Number(hoy.slice(8, 10));
  const [aAntes, mAntes] = m === 1 ? [a - 1, 12] : [a, m - 1];
  return {
    desde: `${a}-${dosCifras(m)}-01`,
    hasta: hoy,
    antes: { desde: `${aAntes}-${dosCifras(mAntes)}-01`, hasta: `${aAntes}-${dosCifras(mAntes)}-${dosCifras(Math.min(d, diasDelMes(aAntes, mAntes)))}` },
  };
}

/** Todos los días de un rango, también los que no tuvieron visitas. */
export function diasDelRango(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) dias.push(dia);
  return dias;
}

/** El nombre de un acto en el hueco de una barra: unos 18 caracteres. */
export function acortarHito(titulo: string, tope = 18): string {
  const limpio = titulo.trim().replace(/\s+/g, ' ');
  if (limpio.length <= tope) return limpio;
  return `${limpio.slice(0, tope - 1).trimEnd()}…`;
}

/**
 * Los meses con más personas que la media del año (de los que tuvieron
 * visitas) llevan el acto de la Agenda más cercano antes de su día fuerte,
 * dentro del mismo mes. Sin acto, sin hito.
 */
export function hitosDelAnio(
  meses: { mes: number; personas: number }[],
  diaFuerteDelMes: (mes: number) => string | null,
  actos: { dia: string; titulo: string }[],
): Map<number, string> {
  const hitos = new Map<number, string>();
  const conGente = meses.filter((m) => m.personas > 0);
  if (!conGente.length) return hitos;
  const media = conGente.reduce((suma, m) => suma + m.personas, 0) / conGente.length;
  for (const { mes, personas } of meses) {
    if (personas <= media) continue;
    const fuerte = diaFuerteDelMes(mes);
    if (!fuerte) continue;
    const delMes = actos.filter((a) => Number(a.dia.slice(5, 7)) === mes && a.dia <= fuerte);
    // El más cercano al día fuerte; a igual día, el primero de la lista (la Agenda ya los trae por hora).
    const cercano = delMes.reduce<{ dia: string; titulo: string } | null>((mejor, a) => (!mejor || a.dia > mejor.dia ? a : mejor), null);
    if (cercano) hitos.set(mes, acortarHito(cercano.titulo));
  }
  return hitos;
}

/** Las páginas con nombre propio que no son de bloques (las de bloques tienen el suyo en el CMS). */
export const NOMBRES_DE_RUTAS_FIJAS: Record<string, string> = {
  '/': 'Inicio',
  '(otras)': 'Otras direcciones',
  '/apadrina': 'Apadrina',
  '/apadrina/gracias/:token': 'Gracias por apadrinar',
  '/aviso-legal': 'Aviso legal',
  '/condiciones-de-compra': 'Condiciones de compra',
  '/hazte-hermano': 'Hazte hermano',
  '/politica-cookies': 'Política de cookies',
  '/politica-privacidad': 'Política de privacidad',
  '/tienda': 'Tienda',
  '/tienda/pedido/:token': 'Seguimiento de un pedido',
  '/tienda/producto/:id': 'Un producto de la tienda',
};
