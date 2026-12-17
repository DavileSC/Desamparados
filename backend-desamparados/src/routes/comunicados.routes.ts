import { Router } from 'express';
import { type } from 'arktype';
import { Role } from '@prisma/client';
import { ComunicadosController } from '../controllers/comunicados.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { idParam } from '../config/common.js';
import { limitadorPruebaComunicado } from '../config/limiter.js';
import { comunicadoSchema, destinatariosSchema, programarSchema, pruebaSchema, reintentarEnvioSchema } from '../schemas/comunicados.schema.js';

const comunicadosRoutes = Router();

// La baja del boletín no está aquí: va en `boletin.routes.ts`, del núcleo,
// para que el enlace del correo siga valiendo con el módulo apagado.

comunicadosRoutes.use(authenticateToken);

// El boletín lo escriben quienes llevan la comunicación; los avisos a los
// hermanos (cuotas, cabildos), también Secretaría.
const rolesComunicacion = [Role.ADMIN, Role.SECRETARIA, Role.HERMANO_MAYOR, Role.REDES];
const validateId = validate(type({ params: { id: idParam } }));

comunicadosRoutes.get('/', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), ComunicadosController.listar);
// Los envíos a muchos (comunicados y aperturas de papeletas) y el tope del día. Antes que '/:id'.
comunicadosRoutes.get('/envios', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), ComunicadosController.envios);
comunicadosRoutes.post('/envios/reintentar', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validate(reintentarEnvioSchema), ComunicadosController.reintentarEnvio);
comunicadosRoutes.post('/destinatarios', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validate(destinatariosSchema), ComunicadosController.destinatarios);
comunicadosRoutes.post('/', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validate(comunicadoSchema), ComunicadosController.crear);
comunicadosRoutes.get('/:id', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validateId, ComunicadosController.obtener);
comunicadosRoutes.put('/:id', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validateId, validate(comunicadoSchema), ComunicadosController.actualizar);
comunicadosRoutes.delete('/:id', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validateId, ComunicadosController.borrar);
comunicadosRoutes.post('/:id/prueba', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), limitadorPruebaComunicado, validateId, validate(pruebaSchema), ComunicadosController.prueba);
comunicadosRoutes.post('/:id/enviar', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validateId, ComunicadosController.enviar);
comunicadosRoutes.post('/:id/programar', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validateId, validate(programarSchema), ComunicadosController.programar);
comunicadosRoutes.post('/:id/borrador', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validateId, ComunicadosController.devolverABorrador);
comunicadosRoutes.post('/:id/reintentar', checkRole(rolesComunicacion, { secciones: ['comunicados'] }), validateId, ComunicadosController.reintentar);

export { comunicadosRoutes };
