import { Router } from 'express';
import { Role } from '@prisma/client';
import { EstadisticasDeVisitasController } from '../controllers/estadisticas-de-visitas.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { resumenDeVisitasSchema } from '../schemas/estadisticas-de-visitas.schema.js';

/** Web → «Estadísticas de visitas»: el resumen, Administración y el Hermano Mayor; el informe técnico, solo Administración. */
const estadisticasDeVisitasRouter = Router();
estadisticasDeVisitasRouter.use(authenticateToken);
estadisticasDeVisitasRouter.use(checkRole([Role.ADMIN, Role.HERMANO_MAYOR], { secciones: ['estadisticas'] }));
estadisticasDeVisitasRouter.get('/', EstadisticasDeVisitasController.estado);
estadisticasDeVisitasRouter.get('/resumen', validate(resumenDeVisitasSchema), EstadisticasDeVisitasController.resumen);
// El informe de GoAccess es técnico: solo Administración, sin `secciones` (un rol creado no lo abre).
estadisticasDeVisitasRouter.get('/informe', checkRole([Role.ADMIN]), EstadisticasDeVisitasController.informe);

export default estadisticasDeVisitasRouter;
