import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { manejar } from '../utils/manejar.js';
import { AuditoriaService, ACCIONES_AUDITORIA } from '../services/auditoria.service.js';
import { PlantillaNoticiaService } from '../services/plantilla-noticia.service.js';
import { actualizarPlantillaNoticiaSchema, idPlantillaSchema, plantillaNoticiaSchema } from '../schemas/plantilla-noticia.schema.js';

/**
 * Las plantillas de noticias: las lee la ficha de la noticia y las gestiona
 * Web → Plantillas de noticias. Los mismos roles que editan las noticias.
 */
const plantillaNoticiaRoutes = Router();

plantillaNoticiaRoutes.use(authenticateToken);
plantillaNoticiaRoutes.use(checkRole([Role.ADMIN, Role.REDES, Role.HERMANO_MAYOR], { secciones: ['noticias'] }));

plantillaNoticiaRoutes.get('/', manejar('Error leyendo las plantillas', async (_req, res) => {
  res.json(await PlantillaNoticiaService.listar());
}));

plantillaNoticiaRoutes.post('/', validate(plantillaNoticiaSchema), manejar('Error creando la plantilla', async (req, res) => {
  const plantilla = await PlantillaNoticiaService.crear(req.body);
  AuditoriaService.log(ACCIONES_AUDITORIA.PLANTILLA_NOTICIA_CREAR, AuditoriaService.metaFromReq(req), 'plantillaNoticia', plantilla.id);
  res.status(201).json(plantilla);
}));

plantillaNoticiaRoutes.put('/:id', validate(actualizarPlantillaNoticiaSchema), manejar('Error guardando la plantilla', async (req, res) => {
  const id = Number(req.params.id);
  const plantilla = await PlantillaNoticiaService.actualizar(id, req.body);
  AuditoriaService.log(ACCIONES_AUDITORIA.PLANTILLA_NOTICIA_ACTUALIZAR, AuditoriaService.metaFromReq(req), 'plantillaNoticia', id);
  res.json(plantilla);
}));

plantillaNoticiaRoutes.delete('/:id', validate(idPlantillaSchema), manejar('Error borrando la plantilla', async (req, res) => {
  const id = Number(req.params.id);
  await PlantillaNoticiaService.eliminar(id);
  AuditoriaService.log(ACCIONES_AUDITORIA.PLANTILLA_NOTICIA_ELIMINAR, AuditoriaService.metaFromReq(req), 'plantillaNoticia', id);
  res.status(204).end();
}));

export { plantillaNoticiaRoutes };
