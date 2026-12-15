/**
 * Las llamadas a la API de Instagram, por cualquiera de sus dos puertas:
 *
 * - `graph.instagram.com`, con el token `IG…` del «inicio de sesión de
 *   Instagram». Dura 60 días y se renueva. Es lo que daba Meta hasta 2026.
 * - `graph.facebook.com`, con el token `EA…` de un usuario del sistema, que es
 *   lo único que da ya Meta («API setup with Unified login», con porfolio
 *   empresarial). No caduca, y no deja averiguar la cuenta: `me/accounts` sale
 *   vacío sin página de Facebook y el porfolio pide otro permiso. Por eso su
 *   número se pega en el CMS junto al token.
 *
 * Publicar es igual en las dos (contenedor, esperar y publicar). La puerta la
 * dice el propio token, así que no hay que guardar de qué tipo es.
 *
 * Sin versión en la URL a propósito: una fija caduca a los dos años y dejaría
 * de publicar sin que nadie tocara nada. Estos puntos no han cambiado de forma
 * entre versiones.
 *
 * El token viaja en el cuerpo o en la consulta, nunca en un registro: los
 * errores que se escriben llevan el mensaje de Instagram, no la URL.
 *
 * Dentro de `node --test` no se sale a la red: lo que se haga va al cliente
 * que ponga la prueba con `fijarClienteDePrueba`, y sin él, falla.
 */

import { esTokenDeFacebook } from '../../domain/instagram.js';

const BASE_INSTAGRAM = 'https://graph.instagram.com';
const BASE_FACEBOOK = 'https://graph.facebook.com';
const baseDe = (token: string) => (esTokenDeFacebook(token) ? BASE_FACEBOOK : BASE_INSTAGRAM);
/** Lo que se espera a que Instagram descargue la foto antes de darla por fallida. */
const ESPERAS_AL_PREPARAR = 10;
const PAUSA_AL_PREPARAR = 2000;

/**
 * Un error que dice Instagram, con su código para distinguir el token caducado.
 * El subcódigo y la traza solo van al registro: el mensaje de Meta no basta
 * para saber la causa («API access blocked» puede ser verificación del negocio,
 * app restringida o un permiso), y con la traza lo puede buscar su soporte.
 */
export class ErrorDeInstagram extends Error {
  constructor(mensaje: string, readonly codigo?: number, readonly subcodigo?: number, readonly traza?: string) {
    super(mensaje);
    this.name = 'ErrorDeInstagram';
  }
  /** 190: el token ya no vale (caducado, revocado o la contraseña cambiada). */
  get tokenCaducado() { return this.codigo === 190; }
}

export interface ClienteInstagram {
  /**
   * Para quién es el token: comprueba que vale y que es una cuenta profesional.
   * Con un token de Facebook hace falta `cuentaId`, y lo que se comprueba es
   * que con ese token se llega a esa cuenta.
   */
  quienSoy(token: string, cuentaId?: string): Promise<{ cuentaId: string; usuario: string; tipo: string }>;
  /** Un token nuevo de 60 días a partir del actual (solo los `IG…`). */
  renovar(token: string): Promise<{ token: string; caducaEn: number }>;
  /** Publica una foto con su pie. `imagen` es una URL pública. */
  publicarFoto(token: string, cuentaId: string, imagen: string, pie: string): Promise<{ id: string; enlace: string | null }>;
}

async function llamar(metodo: 'GET' | 'POST', ruta: string, parametros: Record<string, string> & { access_token: string }): Promise<any> {
  const base = baseDe(parametros.access_token);
  const datos = new URLSearchParams(parametros);
  const respuesta = metodo === 'GET'
    ? await fetch(`${base}${ruta}?${datos}`, { signal: AbortSignal.timeout(30_000) })
    : await fetch(`${base}${ruta}`, { method: 'POST', body: datos, signal: AbortSignal.timeout(30_000) });
  const cuerpo: any = await respuesta.json().catch(() => null);
  if (!respuesta.ok || cuerpo?.error) {
    const error = cuerpo?.error;
    // `error_user_msg` es el que Meta escribe para personas; el otro, para programadores.
    throw new ErrorDeInstagram(error?.error_user_msg || error?.message || `Instagram respondió ${respuesta.status}.`, error?.code, error?.error_subcode, error?.fbtrace_id);
  }
  return cuerpo;
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

const clienteDeVerdad: ClienteInstagram = {
  async quienSoy(token, cuentaId) {
    if (esTokenDeFacebook(token)) {
      if (!cuentaId) throw new ErrorDeInstagram('Falta el número de la cuenta de Instagram.');
      // Por esta puerta solo llegan cuentas profesionales: una personal no tiene número aquí.
      const cuenta = await llamar('GET', `/${cuentaId}`, { fields: 'id,username', access_token: token });
      return { cuentaId: String(cuenta.id), usuario: String(cuenta.username), tipo: 'BUSINESS' };
    }
    const yo = await llamar('GET', '/me', { fields: 'user_id,username,account_type', access_token: token });
    return { cuentaId: String(yo.user_id), usuario: String(yo.username), tipo: String(yo.account_type ?? '') };
  },

  async renovar(token) {
    const nuevo = await llamar('GET', '/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: token });
    return { token: String(nuevo.access_token), caducaEn: Number(nuevo.expires_in) };
  },

  async publicarFoto(token, cuentaId, imagen, pie) {
    // Tres pasos: el contenedor (Instagram se descarga la foto), esperar a que
    // esté listo y publicarlo. Publicar antes de FINISHED da error.
    const contenedor = await llamar('POST', `/${cuentaId}/media`, { image_url: imagen, caption: pie, access_token: token });
    for (let intento = 0; ; intento++) {
      const { status_code: estado } = await llamar('GET', `/${contenedor.id}`, { fields: 'status_code', access_token: token });
      if (estado === 'FINISHED') break;
      if (estado === 'ERROR' || estado === 'EXPIRED') throw new ErrorDeInstagram('Instagram no ha podido preparar la foto.');
      if (intento >= ESPERAS_AL_PREPARAR) throw new ErrorDeInstagram('Instagram tarda demasiado en preparar la foto. Prueba otra vez en un rato.');
      await pausa(PAUSA_AL_PREPARAR);
    }
    const publicada = await llamar('POST', `/${cuentaId}/media_publish`, { creation_id: contenedor.id, access_token: token });
    // El enlace es un lujo: si no llega, la publicación ya está hecha.
    const enlace = await llamar('GET', `/${publicada.id}`, { fields: 'permalink', access_token: token })
      .then((m) => (typeof m.permalink === 'string' ? m.permalink : null))
      .catch(() => null);
    return { id: String(publicada.id), enlace };
  },
};

const sinRedEnPruebas: ClienteInstagram = {
  quienSoy: () => Promise.reject(new Error('En las pruebas no se llama a Instagram: fija un cliente con fijarClienteDePrueba.')),
  renovar: () => Promise.reject(new Error('En las pruebas no se llama a Instagram: fija un cliente con fijarClienteDePrueba.')),
  publicarFoto: () => Promise.reject(new Error('En las pruebas no se llama a Instagram: fija un cliente con fijarClienteDePrueba.')),
};

let clienteDePrueba: ClienteInstagram | null = null;

/** Para las pruebas: el Instagram de mentira que contesta. Sin argumento, ninguno. */
export function fijarClienteDePrueba(cliente: ClienteInstagram | null = null): void {
  clienteDePrueba = cliente;
}

export function instagram(): ClienteInstagram {
  if (process.env.NODE_TEST_CONTEXT !== undefined) return clienteDePrueba ?? sinRedEnPruebas;
  return clienteDeVerdad;
}
