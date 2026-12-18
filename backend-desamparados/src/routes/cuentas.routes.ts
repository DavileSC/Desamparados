import { Router } from 'express';
import { Role } from '@prisma/client';
import { CuentasController } from '../controllers/cuentas.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { idCuentasSchema, traspasoSchema } from '../schemas/cuentas.schema.js';

const cuentasRoutes = Router();

// La misma guarda que Contabilidad (sección incluida: un rol creado desde
// Accesos entra por ella): las cuentas son su portada para la tesorera.
cuentasRoutes.use(authenticateToken);
cuentasRoutes.use(checkRole([Role.ADMIN, Role.TESORERIA, Role.HERMANO_MAYOR], { secciones: ['contabilidad'] }));

cuentasRoutes.get('/resumen', CuentasController.resumen);
cuentasRoutes.post('/traspasos', validate(traspasoSchema), CuentasController.traspasar);
cuentasRoutes.delete('/traspasos/:id', validate(idCuentasSchema), CuentasController.borrarTraspaso);
cuentasRoutes.post('/apuntes/:id/deshacer', validate(idCuentasSchema), CuentasController.deshacerApunte);

export { cuentasRoutes };
