import type { RequestHandler } from 'express';
import { ModulosService } from '../services/modulos.service.js';
import { MODULO_DE_LA_FORMA_DE_COBRO, nombreDeModulo, type ClaveEncendible } from '../domain/modulos.js';

/**
 * La guarda de un router (o de una ruta suelta) de un módulo: apagado,
 * responde 404 con un mensaje claro y la clave, para que la web distinga
 * «no existe» de «no está activado». Va en `app.ts` delante de cada router
 * (`app.use('/api/tienda', conModulo('tienda'), tiendaRoutes)`) y, dentro de
 * un router que mezcla módulos, delante de las rutas del otro.
 */
export const conModulo = (clave: ClaveEncendible): RequestHandler => async (_req, res, next) => {
  try {
    if (await ModulosService.activo(clave)) return next();
    res.status(404).json({
      status: 'error',
      error: 'MODULO_NO_ACTIVADO',
      modulo: clave,
      message: `El módulo «${nombreDeModulo(clave)}» no está activado en esta instalación.`,
    });
  } catch (e) {
    next(e);
  }
};

const COMO_SE_COBRA: Record<keyof typeof MODULO_DE_LA_FORMA_DE_COBRO, string> = {
  TARJETA: 'con tarjeta', TRANSFERENCIA: 'por transferencia', BIZUM: 'por Bizum', DOMICILIACION: 'por domiciliación',
};

/**
 * La forma de cobro que trae el cuerpo (`campo`), solo si su módulo está
 * encendido: la web ya no la ofrece, pero la API no se fía de la web. Va
 * después de `validate`, que ya ha dejado un valor conocido o ninguno.
 */
export const conFormaDeCobro = (campo: string): RequestHandler => async (req, res, next) => {
  try {
    const forma = (req.body as Record<string, unknown> | undefined)?.[campo];
    if (typeof forma !== 'string' || !(forma in MODULO_DE_LA_FORMA_DE_COBRO)) return next();
    const clave = MODULO_DE_LA_FORMA_DE_COBRO[forma as keyof typeof MODULO_DE_LA_FORMA_DE_COBRO];
    if (await ModulosService.activo(clave)) return next();
    res.status(400).json({
      status: 'error',
      error: 'FORMA_DE_COBRO_APAGADA',
      message: `Aquí no se cobra ${COMO_SE_COBRA[forma as keyof typeof COMO_SE_COBRA]}. Elige otra forma de pago.`,
    });
  } catch (e) {
    next(e);
  }
};

/**
 * La marca de un router del núcleo: no hace nada. Existe para que
 * `test/modulos-cobertura.test.ts` pueda exigir que TODO montaje de `app.ts`
 * diga de qué módulo es, y un router nuevo sin decidirlo no pase.
 */
export const nucleo: RequestHandler = (_req, _res, next) => next();
