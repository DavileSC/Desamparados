import { Router } from 'express';
import { Role } from '@prisma/client';
import { ROLES_STAFF } from './roles.js';
import { PanelController } from '../controllers/panel.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { type } from 'arktype';
import { validate } from '../config/validate.js';
import { idParam } from '../config/common.js';
import { crearAvisoSchema, retabloSchema } from '../schemas/aviso.schema.js';

const panelRoutes = Router();

panelRoutes.use(authenticateToken);
panelRoutes.use(checkRole(ROLES_STAFF, { todoElEquipo: true }));

panelRoutes.get('/', PanelController.get);

// Los avisos de la junta: cualquiera de la junta los crea; darlos por hecho lo
// decide el servicio (quien lo recibe, quien lo creó, el Hermano Mayor o Administración).
panelRoutes.post('/avisos', validate(crearAvisoSchema), PanelController.crearAviso);
panelRoutes.post('/avisos/:id/hecho', validate(type({ params: { id: idParam } })), PanelController.avisoHecho);

// El retablo (sus fotos y su cuenta atrás): lo ve toda la junta en el Inicio, lo ajustan el Hermano Mayor y Administración.
const ROLES_RETABLO = [Role.ADMIN, Role.HERMANO_MAYOR];
panelRoutes.get('/retablo', checkRole(ROLES_RETABLO), PanelController.leerRetablo);
panelRoutes.put('/retablo', checkRole(ROLES_RETABLO), validate(retabloSchema), PanelController.guardarRetablo);

export { panelRoutes };
