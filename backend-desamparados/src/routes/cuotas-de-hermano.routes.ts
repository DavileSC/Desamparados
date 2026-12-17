import { Router } from 'express';
import { Role } from '@prisma/client';
import { CuotasDeHermanoController } from '../controllers/cuotas-de-hermano.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { cuotasDeHermanoSchema } from '../schemas/cuotas-de-hermano.schema.js';
import { ROLES_TESORERIA } from './roles.js';

/**
 * Los importes de la cuota de hermano por edad. Los pone Tesorería. Los leen
 * también Secretaría y Albacería: en la mesa dan de alta a quien no está en
 * el censo y la cuota se cobra en el mismo paso, sin ficha de la que sacarla.
 */
const ROLES_QUE_LEEN = [...ROLES_TESORERIA, Role.SECRETARIA, Role.ALBACERIA];
const cuotasDeHermanoRouter = Router();
cuotasDeHermanoRouter.use(authenticateToken);
cuotasDeHermanoRouter.get('/', checkRole(ROLES_QUE_LEEN, { secciones: ['tesoreria', 'mesa'] }), CuotasDeHermanoController.leer);
cuotasDeHermanoRouter.put('/', checkRole(ROLES_TESORERIA, { secciones: ['tesoreria'] }), validate(cuotasDeHermanoSchema), CuotasDeHermanoController.guardar);

export { cuotasDeHermanoRouter as cuotasDeHermanoRoutes };
