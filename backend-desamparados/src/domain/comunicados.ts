import { createHmac, timingSafeEqual } from 'node:crypto';
import { aArticulo, deArticulo, type Articulo } from './articulos.js';
import { esDireccionDeNadie } from './cuenta-de-custodia.js';

/**
 * El boletín y los avisos masivos: a quién van, cómo se pasa el HTML del
 * editor del CMS a un correo y el enlace para darse de baja del boletín.
 *
 * Todo puro. Las consultas (quién está en el segmento) las hace el servicio.
 */

type TipoComunicado = 'BOLETIN' | 'AVISO';

/** El nombre de una salida con su artículo, para componer `del Sábado de Pasión` / `de la Procesión Magna`. */
export interface SalidaDelSegmento { nombre: string; articulo: Articulo }

/** Los filtros del segmento. Vacíos, no filtran: todos los activos (o los suscritos, en el boletín). */
export interface Segmento {
  /** Solo quien tiene papeleta de esa salida (su id) este año. */
  conPapeleta?: number | null;
  /**
   * Solo quien está apuntado a esa salida (su id) este año: con la solicitud
   * pendiente o con la papeleta ya recogida. Es a quien hay que avisar si la
   * salida cambia de fecha: unos la pidieron con la de antes y los otros la
   * tienen impresa.
   */
  apuntadosA?: number | null;
  /** Solo quien debe cuotas (pendientes o devueltas). */
  conDeuda?: boolean;
  edad?: 'MAYORES' | 'MENORES' | null;
  /** Solo quien vive en esa población. */
  poblacion?: string | null;
}

/**
 * «Suscritos al boletín · con papeleta del Sábado de Pasión · de Málaga», para
 * enseñar a quién va. `nombres` traduce el id de la salida a su nombre: las
 * salidas son filas del CMS y aquí no hay base de datos.
 */
export function describirSegmento(tipo: TipoComunicado, s: Segmento, salidas: ReadonlyMap<number, SalidaDelSegmento> = new Map()): string {
  const partes = [tipo === 'BOLETIN' ? 'Hermanos activos suscritos al boletín' : 'Hermanos activos'];
  if (s.conPapeleta) {
    const salida = salidas.get(s.conPapeleta);
    partes.push(salida ? `con papeleta ${deArticulo(salida.articulo, salida.nombre)}` : 'con papeleta de la salida');
  }
  if (s.apuntadosA) {
    const salida = salidas.get(s.apuntadosA);
    partes.push(salida ? `apuntados ${aArticulo(salida.articulo, salida.nombre)}` : 'apuntados a la salida');
  }
  if (s.conDeuda) partes.push('con cuotas pendientes');
  if (s.edad) partes.push(s.edad === 'MAYORES' ? 'mayores de edad' : 'menores de edad');
  if (s.poblacion?.trim()) partes.push(`de ${s.poblacion.trim()}`);
  return partes.join(' · ');
}

// --- Los destinatarios ---------------------------------------------------

interface FichaDestinataria {
  nombre: string;
  apellidos: string;
  sexo: 'HOMBRE' | 'MUJER' | null;
  /** El correo de la ficha, si lo tiene. */
  email: string | null;
  /** El de la cuenta de la que cuelga (el tutor, en los menores). */
  emailCuenta: string;
  /** Esa cuenta: la de «Avisos» en el área y la del aviso al móvil. */
  userId?: number;
}

export interface Destinatario {
  email: string;
  /** Solo si la dirección es de una ficha: con varias (una familia), saludo general. */
  nombre: string | null;
  sexo: 'HOMBRE' | 'MUJER' | null;
  /** La línea del saludo («Estimados Pablo y Ana:»), sin escapar: la maqueta lo hace. */
  saludo: string;
  /** La cuenta, si todas las fichas de esa dirección cuelgan de la misma. */
  userId?: number;
}

/** Las direcciones que no son de nadie: la cuenta de custodia y las de la demo. */
const esDireccionReal = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !esDireccionDeNadie(email);

const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los']);

/** «de la Torre Pérez» → «de la Torre»: las partículas van con la palabra que las sigue. */
function primerApellido(apellidos: string): string {
  const palabras = apellidos.trim().split(/\s+/).filter(Boolean);
  const i = palabras.findIndex((p) => !PARTICULAS.has(p.toLowerCase()));
  return i === -1 ? palabras.join(' ') : palabras.slice(0, i + 1).join(' ');
}

/** «Pablo», «Pablo y Ana», «Pablo, Ana y Luis». */
function unirNombres(nombres: string[]): string {
  return nombres.length <= 1 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/**
 * La línea de saludo de un correo a una dirección, sin escapar (la maqueta lo
 * hace). Una ficha: por su nombre y sexo. De dos a cuatro: todos por el
 * nombre, en el orden en que llegan. De cinco en adelante los nombres
 * alargarían el saludo: «familia García» si al menos la mitad lo comparte y,
 * si no, el saludo general.
 */
export function lineaDeSaludo(fichas: Pick<FichaDestinataria, 'nombre' | 'apellidos' | 'sexo'>[]): string {
  if (fichas.length === 0) return 'Queridos hermanos:';
  if (fichas.length === 1) {
    const [{ nombre, sexo }] = fichas;
    return `${sexo === 'HOMBRE' ? 'Estimado' : sexo === 'MUJER' ? 'Estimada' : 'Estimado/a'} ${nombre}:`;
  }
  if (fichas.length <= 4) {
    const todasMujeres = fichas.every((f) => f.sexo === 'MUJER');
    return `${todasMujeres ? 'Estimadas' : 'Estimados'} ${unirNombres(fichas.map((f) => f.nombre))}:`;
  }
  const cuentas = new Map<string, { escrito: string; veces: number }>();
  for (const f of fichas) {
    const escrito = primerApellido(f.apellidos);
    if (!escrito) continue;
    const clave = escrito.toLowerCase();
    const previo = cuentas.get(clave);
    cuentas.set(clave, { escrito: previo?.escrito ?? escrito, veces: (previo?.veces ?? 0) + 1 });
  }
  // En un empate gana el que llegó antes: el Map conserva el orden de inserción.
  const mas = [...cuentas.values()].reduce<{ escrito: string; veces: number } | null>((a, c) => (!a || c.veces > a.veces ? c : a), null);
  return mas && mas.veces * 2 >= fichas.length ? `Estimada familia ${mas.escrito}:` : 'Queridos hermanos:';
}

/**
 * Un correo por dirección: una familia con tres fichas recibe uno. El de la
 * ficha si lo tiene, el de la cuenta si no (los menores, el de su tutor).
 */
export function destinatariosDe(fichas: FichaDestinataria[]): { destinatarios: Destinatario[]; sinCorreo: number } {
  const porCorreo = new Map<string, FichaDestinataria[]>();
  let sinCorreo = 0;
  for (const f of fichas) {
    const email = (f.email?.trim() || f.emailCuenta.trim()).toLowerCase();
    if (!esDireccionReal(email)) { sinCorreo += 1; continue; }
    porCorreo.set(email, [...(porCorreo.get(email) ?? []), f]);
  }
  const destinatarios = [...porCorreo.entries()].map(([email, lista]) => {
    // Una dirección compartida por dos cuentas no es de ninguna: va por correo.
    const cuentas = new Set(lista.map((f) => f.userId));
    const [userId] = cuentas;
    const deLaCuenta = cuentas.size === 1 && userId !== undefined ? { userId } : {};
    return lista.length === 1
      ? { email, nombre: lista[0].nombre, sexo: lista[0].sexo, saludo: lineaDeSaludo(lista), ...deLaCuenta }
      : { email, nombre: null, sexo: null, saludo: lineaDeSaludo(lista), ...deLaCuenta };
  });
  return { destinatarios, sinCorreo };
}

// --- El cuerpo, del editor al correo --------------------------------------

/**
 * El HTML del editor, ya saneado, con los estilos en línea que los programas
 * de correo respetan (casi ninguno lee una hoja de estilos) y las direcciones
 * relativas hechas absolutas: en el correo no hay «la web» a la que referirse.
 */
export function adaptarAlCorreo(html: string, web: string, api: string): string {
  const absoluta = (url: string) => {
    if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
    // Las subidas se sirven desde la API (API_URL/storage/public/…).
    if (url.startsWith('/storage/') || url.startsWith('/api/')) return `${api.replace(/\/+$/, '')}${url}`;
    return url.startsWith('/') ? `${web.replace(/\/+$/, '')}${url}` : url;
  };
  const estilos: Record<string, string> = {
    p: 'margin: 0 0 16px 0;',
    h2: 'margin: 26px 0 12px 0; font-size: 21px; line-height: 1.3;',
    h3: 'margin: 22px 0 10px 0; font-size: 18px; line-height: 1.3;',
    ul: 'margin: 0 0 16px 0; padding-left: 22px;',
    ol: 'margin: 0 0 16px 0; padding-left: 22px;',
    li: 'margin: 0 0 6px 0;',
    blockquote: 'margin: 0 0 16px 0; padding: 4px 0 4px 16px; border-left: 3px solid #d9cdb8; font-style: italic;',
    img: 'display: block; max-width: 100%; height: auto; margin: 8px 0 16px 0; border: 0;',
    a: 'color: #6d1a24; text-decoration: underline;',
  };
  return html
    .replace(/<(p|h2|h3|ul|ol|li|blockquote|img|a)(\s[^>]*)?>/gi, (_todo, etiqueta: string, atributos = '') => {
      const sinEstilo = atributos.replace(/\sstyle="[^"]*"/gi, '');
      return `<${etiqueta}${sinEstilo} style="${estilos[etiqueta.toLowerCase()]}">`;
    })
    .replace(/\s(src|href)="([^"]*)"/gi, (_todo, atributo: string, url: string) => ` ${atributo}="${absoluta(url)}"`);
}

// --- La baja del boletín ---------------------------------------------------

const base64url = (texto: string) => Buffer.from(texto, 'utf8').toString('base64url');
const firmaDe = (email: string, secreto: string) => createHmac('sha256', secreto).update(`baja-boletin:${email}`).digest('base64url').slice(0, 32);

/**
 * El enlace de baja lleva la dirección y su firma: quien lo pulsa se da de
 * baja sin entrar, y nadie puede dar de baja a otro cambiando la dirección.
 */
export function tokenDeBaja(email: string, secreto: string): string {
  const limpio = email.trim().toLowerCase();
  return `${base64url(limpio)}.${firmaDe(limpio, secreto)}`;
}

/** La dirección de un enlace de baja, si su firma es buena. */
export function emailDeToken(token: string, secreto: string): string | null {
  const [cuerpo, firma] = token.split('.');
  if (!cuerpo || !firma) return null;
  let email: string;
  try { email = Buffer.from(cuerpo, 'base64url').toString('utf8'); } catch { return null; }
  const esperada = firmaDe(email, secreto);
  if (firma.length !== esperada.length || !timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null;
  return email;
}

/**
 * Las cabeceras de la baja en un clic (RFC 8058): con ellas Gmail, Outlook o
 * Yahoo ponen su propio «Cancelar suscripción» junto al remitente y, al
 * pulsarlo, el servidor del correo hace un POST a esta dirección sin abrir
 * nada. Sin ellas, quien no encuentra el enlace del pie marca el boletín como
 * no deseado, y eso es lo que hunde la entrega de todos los demás correos.
 * La dirección es de la API (no de la web) porque la llamada no la hace un
 * navegador; con un GET, en cambio, lleva a la página de la web que confirma.
 */
export function cabecerasDeBaja(email: string, secreto: string, api: string): Record<string, string> {
  const url = `${api.replace(/\/+$/, '')}/api/boletin/baja-directa?t=${encodeURIComponent(tokenDeBaja(email, secreto))}`;
  return {
    'List-Unsubscribe': `<${url}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}
