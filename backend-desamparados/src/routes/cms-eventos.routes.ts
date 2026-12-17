import { Router } from 'express';
import { CmsEventosController } from '../controllers/cms-eventos.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { ROLES_STAFF } from './roles.js';

const cmsEventosRoutes = Router();

// Cualquier cargo del CMS abre el canal; qué temas le llegan lo decide
// `CARGOS_DEL_TEMA` (services/avisos-cms.ts).
cmsEventosRoutes.use(authenticateToken);
cmsEventosRoutes.get('/', checkRole(ROLES_STAFF, { todoElEquipo: true }), CmsEventosController.eventos);

export { cmsEventosRoutes };
