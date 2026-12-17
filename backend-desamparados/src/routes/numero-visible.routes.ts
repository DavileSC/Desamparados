import { Router } from 'express';
import { NumeroVisibleController } from '../controllers/numero-visible.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { numeroVisibleSchema } from '../schemas/numero-visible.schema.js';
import { ROLES_CENSO } from './roles.js';

/**
 * Sin sesión, como «web abierta»: dice si la web enseña números, no el número
 * de nadie, y así lo lee igual el área de hermanos que el CMS.
 */
const numeroVisibleRouter = Router();
numeroVisibleRouter.get('/', NumeroVisibleController.leer);

/** Lo cambia quien gestiona el censo (los mismos que asignan números). */
const numeroVisibleCmsRouter = Router();
numeroVisibleCmsRouter.use(authenticateToken);
numeroVisibleCmsRouter.use(checkRole(ROLES_CENSO, { secciones: ['hermanos'] }));
numeroVisibleCmsRouter.put('/', validate(numeroVisibleSchema), NumeroVisibleController.guardar);

export { numeroVisibleRouter as numeroVisibleRoutes, numeroVisibleCmsRouter as numeroVisibleCmsRoutes };
