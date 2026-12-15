import type { NextFunction, Request, Response } from 'express';
import { avisar, type TemaCms } from '../services/avisos-cms.js';

const SOLO_LEEN = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Avisa al canal del CMS cuando una escritura de este router termina bien.
 * Se engancha a `finish`, así que el aviso sale cuando la respuesta ya está
 * enviada (la transacción, cerrada) y nunca si la petición acabó en error.
 * Puesto a nivel de router cubre también las rutas que se añadan después.
 * `salvo` deja fuera las escrituras que no cambian nada (p. ej. una previa).
 */
export const avisaAlEscribir = (tema: TemaCms, salvo?: (req: Request) => boolean) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (SOLO_LEEN.has(req.method) || salvo?.(req)) return next();
    res.once('finish', () => {
      if (res.statusCode < 400) avisar(tema);
    });
    next();
  };
