import type { Request, Response } from 'express';
import { escucharCms, puedeVerElTema } from '../services/avisos-cms.js';
import { validateSessionAgainstDb } from '../middleware/session.js';
import type { AuthTokenPayload } from '../utils/jwt.handle.js';

/** Cada cuánto se manda un latido por el canal: los proxies cortan las conexiones calladas. */
const LATIDO_MS = 25_000;

const clave = (s: AuthTokenPayload) => `${s.rolPersonalizado?.id ?? ''}:${[...(s.secciones ?? [])].sort().join(',')}`;

/**
 * Si la sesión con que se abrió el canal sigue valiendo: sin caducar, sin
 * revocar (`validateSessionAgainstDb`) con el mismo cargo y, si es un rol creado, las mismas secciones.
 */
export async function canalSigueValiendo(sesion: AuthTokenPayload, ahora: number = Date.now()): Promise<boolean> {
  if ((sesion.exp ?? Infinity) * 1000 <= ahora) return false;
  const vigente = await validateSessionAgainstDb(sesion, 'cms').catch(() => null);
  if (vigente === null || vigente.role !== sesion.role) return false;
  // Un rol creado que cambia de secciones (o de rol) también cierra el canal:
  // el que sigue abierto filtraba los temas con las secciones de antes.
  return clave(vigente) === clave(sesion);
}

/** El canal común del CMS (ver `services/avisos-cms.ts`). */
export class CmsEventosController {
  /**
   * Eventos del servidor: cada pestaña del CMS abre uno y se entera de lo que
   * cambian los demás. El navegador reconecta solo si se corta; al reconectar,
   * cada pantalla vuelve a leer lo que tiene delante.
   */
  static eventos = (req: Request, res: Response) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Que un nginx por delante no lo retenga en su búfer.
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    // Solo los temas de las secciones que el cargo puede abrir. El cargo no
    // cambia mientras dura el canal: si cambia, el latido lo cierra.
    const sesion = req.sesiones.cms!;
    const dejar = escucharCms((aviso) => {
      if (puedeVerElTema(sesion, aviso.tema)) res.write(`data: ${JSON.stringify(aviso)}\n\n`);
    });
    // La sesión se comprobó al abrir el canal, que puede seguir abierto toda
    // la tarde: con cada latido se vuelve a mirar en la base (cerrar sesión,
    // un cargo quitado, la cuenta bloqueada, la sesión caducada). Si ya no
    // vale o cambió de cargo, se cierra; el navegador reconecta solo y
    // `checkRole` decide de nuevo (auditoría del 22-10-2026, AUD-011).
    const latido = setInterval(() => {
      void canalSigueValiendo(sesion).then((vale) => (vale ? res.write(': latido\n\n') : res.end()));
    }, LATIDO_MS);
    req.on('close', () => { clearInterval(latido); dejar(); });
  };
}
