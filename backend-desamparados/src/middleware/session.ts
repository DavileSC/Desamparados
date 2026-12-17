import { Request, Response, NextFunction } from "express";
import { verifyToken, AuthTokenPayload } from "../utils/jwt.handle.js";
import { AreaSesion, nombreCookie } from "../utils/cookies.js";
import db from "../config/db.js";
import { ModulosService } from "../services/modulos.service.js";
import { conModulo } from "./modulos.js";
import { rolDeSesion } from "../domain/permisos.js";

// 1. DECLARATION MERGING: Extiende el Request global de Express de forma automática
declare global {
  namespace Express {
    interface Request {
      /**
       * Identidad de esta petición. Por defecto la del área de hermanos, que es
       * la que usan sus rutas sin tocarlas; `checkRole` la cambia por la del CMS
       * en las rutas de staff, para que la auditoría apunte a quien corresponde.
       */
      user?: AuthTokenPayload;
      /**
       * Las dos sesiones que trae el navegador, cada una ya validada.
       */
      sesiones: { cms: AuthTokenPayload | null; hermano: AuthTokenPayload | null };
    }
  }
}

/**
 * Valida un token ya firmado contra la base de datos:
 * - El usuario existe y está activo (baja/cuenta bloqueada = sesión muerta)
 * - El token nació en ESTA área (el claim `origen`). Un token del área de
 *   hermanos presentado como sesión del CMS es un token que no ha pasado el
 *   segundo factor, que solo se pide en /cms/acceso.
 * - Se emitió DESPUÉS del corte global (`tokenValidAfter`: contraseña, rol,
 *   RGPD) Y del corte de su área (`cmsValidoDesde` / `hermanoValidoDesde`:
 *   cerrar sesión en una no puede echar de la otra).
 * - Refresca el rol: si degradan a alguien, su token viejo pierde permisos al
 *   instante.
 */
export async function validateSessionAgainstDb(
  payload: AuthTokenPayload,
  area: AreaSesion
): Promise<AuthTokenPayload | null> {
  if (payload.origen !== area) return null;

  const dbUser = await db.user.findUnique({
    where: { id: payload.id },
    select: {
      role: true, active: true, twoFactorEnabled: true,
      tokenValidAfter: true, cmsValidoDesde: true, hermanoValidoDesde: true,
      rolPersonalizado: { select: { id: true, nombre: true, secciones: true } },
    }
  });

  if (!dbUser || !dbUser.active) return null;

  // Con milisegundos cuando el token los trae: `iat` va en segundos enteros y,
  // tras un cierre de sesión (que mueve la marca al instante actual), el login
  // que se hiciera en ese mismo segundo nacería ya revocado.
  const issuedAtMs = typeof payload.emitidoMs === 'number' ? payload.emitidoMs : (payload.iat ?? 0) * 1000;
  const marcaDelArea = area === 'cms' ? dbUser.cmsValidoDesde : dbUser.hermanoValidoDesde;
  const corte = Math.max(dbUser.tokenValidAfter.getTime(), marcaDelArea.getTime());
  if (issuedAtMs < corte) return null;

  // Devolvemos el payload con el rol REAL de la BD (no el que viajaba en el JWT)
  // Con el rol creado también sus secciones, de la base y no del token: quitarle
  // una sección vale en la siguiente petición, sin cerrar sesiones. Si role es
  // PERSONALIZADO y no hay rol (no debería pasar: lo impide la clave foránea y
  // el servicio de Accesos), se queda sin secciones, es decir, sin nada.
  const rol = dbUser.role === 'PERSONALIZADO' ? rolDeSesion(dbUser.rolPersonalizado) : null;
  return {
    ...payload,
    role: dbUser.role,
    dobleFactor: dbUser.twoFactorEnabled,
    rolPersonalizado: rol,
    secciones: dbUser.role === 'PERSONALIZADO' ? (rol?.secciones ?? []) : undefined,
  };
}

/** Lee una cookie de sesión y la valida; `null` si no está, no vale o no es de su área. */
async function leerSesion(req: Request, area: AreaSesion): Promise<AuthTokenPayload | null> {
  // Con el área de hermanos apagada, una sesión de hermano que ya existiera
  // no vale: la pantalla desaparece y la API responde como si no hubiera sesión.
  if (area === 'hermanos' && !(await ModulosService.activo('area-hermanos'))) return null;
  const token = req.cookies?.[nombreCookie(area)];
  if (!token) return null;
  // El tipo esperado es obligatorio: un testigo de 2FA colado en esta cookie
  // no puede valer como sesión.
  const payload = verifyToken(token, 'session');
  if (!payload) return null;
  return await validateSessionAgainstDb(payload, area);
}

/**
 * Deja las dos sesiones en `req.sesiones`. No bloquea nunca: quien decide si
 * hace falta una, y cuál, es `authenticateToken` o `checkRole`.
 */
export const resolverSesiones = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const [cms, hermano] = await Promise.all([leerSesion(req, 'cms'), leerSesion(req, 'hermanos')]);
    req.sesiones = { cms, hermano };
    req.user = hermano ?? cms ?? undefined;
  } catch {
    req.sesiones = { cms: null, hermano: null };
    req.user = undefined;
  }
  next();
};

/** Estricto: sin ninguna de las dos sesiones, bloquea. */
export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
  await resolverSesiones(req, res, () => {});
  if (!req.sesiones.cms && !req.sesiones.hermano) {
    return res.status(401).json({ error: 'NO_TOKEN_PROVIDED', message: 'Se requiere una sesión iniciada' });
  }
  next();
};

const guardaDelArea = conModulo('area-hermanos');

/**
 * La guarda de las rutas propias del área de hermanos (mis fichas, mi procesión, mis recibos y certificados), detrás de `authenticateToken`; nunca en las `/admin`.
 *
 * Solo vale la sesión del área: `authenticateToken` deja pasar con cualquiera
 * de las dos, y caer a la del CMS hacía dos daños. Uno, un cargo pedía
 * papeletas o daba de alta a un menor por la API con el área apagada. Otro, en un ordenador con el CMS abierto, la sesión
 * del área caducaba sin 401: la web no se enteraba, y sus pantallas pasaban
 * a ser las de la cuenta del CMS, que puede ser otra persona. Con las dos cookies, `req.user` queda en la del área.
 */
export const exigirAreaHermanos = (req: Request, res: Response, next: NextFunction) =>
  guardaDelArea(req, res, (error?: unknown) => {
    if (error) return next(error);
    const hermano = req.sesiones?.hermano;
    if (!hermano) {
      return res.status(401).json({ error: 'NO_TOKEN_PROVIDED', message: 'Se requiere una sesión del área de hermanos' });
    }
    req.user = hermano;
    next();
  });
