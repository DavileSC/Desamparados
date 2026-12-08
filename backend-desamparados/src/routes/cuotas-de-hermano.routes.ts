import { Router } from 'express';
import { CuotasDeHermanoController } from '../controllers/cuotas-de-hermano.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { cuotasDeHermanoSchema } from '../schemas/cuotas-de-hermano.schema.js';
import { ROLES_TESORERIA } from './roles.js';

/**
 * Los importes de la cuota de hermano por edad. Los lleva Tesorería; la
 * mesa no los lee de aquí: le llegan ya resueltos en la ficha de cada uno.
 */
const cuotasDeHermanoRouter = Router();
cuotasDeHermanoRouter.use(authenticateToken);
cuotasDeHermanoRouter.use(checkRole(ROLES_TESORERIA));
cuotasDeHermanoRouter.get('/', CuotasDeHermanoController.leer);
cuotasDeHermanoRouter.put('/', validate(cuotasDeHermanoSchema), CuotasDeHermanoController.guardar);

export { cuotasDeHermanoRouter as cuotasDeHermanoRoutes };
