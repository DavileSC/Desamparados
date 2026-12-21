import rutasPublicas from '../../../shared/rutas-publicas.json' with { type: 'json' };
import { diaMadrid } from './fecha-salida.js';

/**
 * Del registro de visitas de nginx al resumen de un día. Todo puro: la lectura
 * de ficheros y la base están en services/estadisticas-de-visitas.service.ts.
 *
 * Una línea es (docker/nginx/comun.conf, `log_format visitas`):
 *   200.10.20.0 - - [21/Dec/2026:10:00:00 +0100] "GET /ruta HTTP/1.1" 200 0 "https://www.google.com/" "Mozilla/5.0 …"
 */

const LINEA = /^(\S+) - - \[(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})\] "GET (\S+) HTTP\/[\d.]+" \d+ \d+ "([^"]*)" "([^"]*)"$/;
const MESES_INGLES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Sin navegador, o con alguna de las palabras con que se anuncian los robots y las vistas previas. */
const ROBOT = /bot|crawl|spider|slurp|preview|headless/i;
const MOVIL = /Mobi|Android|iPhone/;

export const ORIGEN_DIRECTO = 'Directamente';
/**
 * Cualquiera puede llamar a /visita con la ruta que quiera: lo que no es una
 * página de la web pública se junta aquí, para que inventar rutas no llene la
 * base de filas ni ponga textos ajenos en la pantalla de la Junta.
 */
export const RUTA_DE_OTRAS = '(otras)';
/** Y aun así, un día no guarda más rutas que estas: las de más gente; el resto, a «otras». */
export const TOPE_DE_RUTAS_POR_DIA = 200;
const TOPE_DE_RUTA = 500;

/** Las rutas con un trozo variable que no hay que enseñar ni repartir en mil filas (token, id). */
const PATRONES_OPACOS: { patron: RegExp; ruta: string }[] = rutasPublicas.rutas
  .filter(({ ruta }) => /:(token|id)\b/.test(ruta))
  .map(({ ruta }) => ({ patron: new RegExp(`^${ruta.replace(/:(token|id)\b/g, '[^/]+')}$`), ruta }));
/** Las páginas de la web pública; `/noticias/:slug` se guarda con su slug para poner el título de la noticia. */
const PATRONES_PUBLICOS: RegExp[] = rutasPublicas.rutas
  .map(({ ruta }) => new RegExp(`^${ruta.replace(/:[a-z]+\b/gi, '[^/]+')}$`));

export interface LineaDeVisita {
  dia: string;
  /** IP recortada y navegador: solo vive en memoria, para saber quién es la misma persona. */
  persona: string;
  ruta: string;
  procedencia: string | null;
  movil: boolean;
  robot: boolean;
}

/** `null` si la línea no encaja: se salta, no rompe la vuelta. */
export function leerLinea(linea: string): LineaDeVisita | null {
  const m = LINEA.exec(linea);
  if (!m) return null;
  const [, ip, dd, mmm, aaaa, hh, mi, ss, signo, zh, zm, rutaBruta, procedencia, navegador] = m;
  const mes = MESES_INGLES.indexOf(mmm);
  if (mes < 0) return null;
  const desfase = (Number(zh) * 60 + Number(zm)) * (signo === '-' ? -1 : 1);
  const instante = new Date(Date.UTC(Number(aaaa), mes, Number(dd), Number(hh), Number(mi), Number(ss)) - desfase * 60_000);
  if (Number.isNaN(instante.getTime())) return null;
  return {
    dia: diaMadrid(instante),
    persona: `${ip}|${navegador}`,
    ruta: normalizarRuta(rutaBruta),
    procedencia: procedencia === '-' || procedencia === '' ? null : procedencia,
    movil: MOVIL.test(navegador),
    robot: navegador === '' || navegador === '-' || ROBOT.test(navegador),
  };
}

/** Sin consulta, decodificada, sin la `/` final (salvo `/`) y con lo variable de las rutas con token junto. */
export function normalizarRuta(bruta: string): string {
  let ruta = bruta.split(/[?#]/)[0];
  try { ruta = decodeURIComponent(ruta); } catch { /* un escape roto se deja como llegó */ }
  if (!ruta.startsWith('/')) ruta = `/${ruta}`;
  if (ruta.length > 1) ruta = ruta.replace(/\/+$/, '') || '/';
  const opaca = PATRONES_OPACOS.find(({ patron }) => patron.test(ruta));
  if (opaca) return opaca.ruta;
  if (ruta.length > TOPE_DE_RUTA || !PATRONES_PUBLICOS.some((patron) => patron.test(ruta))) return RUTA_DE_OTRAS;
  return ruta;
}

/** De qué sitio viene una persona, por el host de la procedencia. */
export function origenDe(procedencia: string | null): string {
  if (!procedencia) return ORIGEN_DIRECTO;
  let host: string;
  try { host = new URL(procedencia).hostname.toLowerCase(); } catch { return 'Otras webs'; }
  if (host.includes('instagram')) return 'Instagram';
  if (host.includes('google.')) return 'Google';
  if (host.includes('facebook') || /(^|\.)fb\./.test(host)) return 'Facebook';
  if (host.includes('whatsapp') || host === 'wa.me') return 'WhatsApp';
  if (host === 't.co' || host.includes('x.com') || host.includes('twitter')) return 'X';
  if (host.includes('tiktok')) return 'TikTok';
  if (/bing|duckduckgo|ecosia|yahoo/.test(host)) return 'Otros buscadores';
  return 'Otras webs';
}

export interface ResumenDeUnDia {
  dia: string;
  personas: number;
  paginas: number;
  personasMovil: number;
  rutas: { ruta: string; personas: number; paginas: number }[];
  origenes: { origen: string; personas: number }[];
}

/**
 * Cuenta los días que salen en las líneas, de cada uno desde cero. Una
 * persona de un día es la misma IP recortada con el mismo navegador; su origen
 * es la procedencia de la primera línea que trae una.
 */
export function resumirLineas(lineas: Iterable<string>): ResumenDeUnDia[] {
  interface Persona { movil: boolean; procedencia: string | null }
  interface Dia { paginas: number; personas: Map<string, Persona>; rutas: Map<string, { paginas: number; personas: Set<string> }> }
  const dias = new Map<string, Dia>();

  for (const texto of lineas) {
    const linea = leerLinea(texto);
    if (!linea || linea.robot) continue;
    let dia = dias.get(linea.dia);
    if (!dia) dias.set(linea.dia, dia = { paginas: 0, personas: new Map(), rutas: new Map() });
    dia.paginas++;
    const persona = dia.personas.get(linea.persona);
    if (!persona) dia.personas.set(linea.persona, { movil: linea.movil, procedencia: linea.procedencia });
    else if (!persona.procedencia) persona.procedencia = linea.procedencia;
    const ruta = dia.rutas.get(linea.ruta) ?? { paginas: 0, personas: new Set<string>() };
    ruta.paginas++;
    ruta.personas.add(linea.persona);
    dia.rutas.set(linea.ruta, ruta);
  }

  return [...dias.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, d]) => {
    const origenes = new Map<string, number>();
    let movil = 0;
    for (const persona of d.personas.values()) {
      if (persona.movil) movil++;
      const origen = origenDe(persona.procedencia);
      origenes.set(origen, (origenes.get(origen) ?? 0) + 1);
    }
    return {
      dia,
      personas: d.personas.size,
      paginas: d.paginas,
      personasMovil: movil,
      rutas: topeDeRutas([...d.rutas.entries()].map(([ruta, r]) => ({ ruta, personas: r.personas.size, paginas: r.paginas, gente: r.personas }))),
      origenes: [...origenes.entries()].map(([origen, personas]) => ({ origen, personas })),
    };
  });
}

/**
 * Las rutas de más gente hasta el tope; el resto, sumado a «otras». Las
 * personas de «otras» se cuentan sin repetir, como las de cualquier ruta.
 */
function topeDeRutas(rutas: { ruta: string; personas: number; paginas: number; gente: Set<string> }[]): { ruta: string; personas: number; paginas: number }[] {
  const ordenadas = [...rutas].sort((a, b) => b.personas - a.personas || a.ruta.localeCompare(b.ruta));
  const otras = { paginas: 0, gente: new Set<string>() };
  const quedan: { ruta: string; personas: number; paginas: number }[] = [];
  for (const r of ordenadas) {
    if (r.ruta === RUTA_DE_OTRAS || quedan.length >= TOPE_DE_RUTAS_POR_DIA - 1) {
      otras.paginas += r.paginas;
      for (const persona of r.gente) otras.gente.add(persona);
    } else {
      quedan.push({ ruta: r.ruta, personas: r.personas, paginas: r.paginas });
    }
  }
  if (otras.paginas) quedan.push({ ruta: RUTA_DE_OTRAS, personas: otras.gente.size, paginas: otras.paginas });
  return quedan;
}
