import { Router } from 'express';
import { type } from 'arktype';
import { InventarioController } from '../controllers/inventario.controller.js';
import { RoperoController } from '../controllers/ropero.controller.js';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { avisaAlEscribir } from '../middleware/avisa-cms.js';
import { ROLES_PATRIMONIO } from './roles.js';
import { validate } from '../config/validate.js';
import { idParam } from '../config/common.js';
import {
  createPrendaSchema, updatePrendaSchema, queryPrendaSchema,
  asignarPrendaSchema, devolverPrendaSchema, totalCingulosSchema, buscarHermanosRoperoSchema,
  ultimasPrendasSchema, loteDePrendasSchema,
} from '../schemas/inventario.schema.js';

/**
 * El ropero (túnicas, prendas y cíngulos) es parte de Procesión, no del
 * Inventario: toda corporación tiene túnica y la mesa escribe en `Prenda`.
 * Vivía en /api/inventario; con los módulos se monta en /api/ropero con la
 * guarda de `procesion`, para que apagar el Inventario (los enseres) no se
 * lleve el ropero. Los controladores siguen siendo los del inventario.
 */
const roperoRoutes = Router();
// El ropero es del tema `inventario` del canal: lo ve quien gestiona el patrimonio.
roperoRoutes.use(avisaAlEscribir('inventario'));
roperoRoutes.use(authenticateToken);
const validateId = validate(type({ params: { id: idParam } }));

// Cuántas hay de cada tipo en cada estado: las cabeceras de los grupos.
roperoRoutes.get('/recuento', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), RoperoController.recuento);

// LECTURA (solo gestores): cada prenda prestada lleva el nombre, los apellidos
// y el número de hermano de quien la tiene. Sin el checkRole, cualquier hermano
// raso con sesión veía quién tiene cada túnica.
roperoRoutes.get('/prendas', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validate(queryPrendaSchema), InventarioController.listPrendas);
// ':id' se traga cualquier segmento suelto: un GET literal nuevo ('/prendas/disponibles'…) va por encima de esta línea.
// Alta por tallas. '/ultimas' va antes de '/:id', que se lo tragaría.
roperoRoutes.get('/prendas/ultimas', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validate(ultimasPrendasSchema), InventarioController.ultimasPrendas);
roperoRoutes.post('/prendas/lote', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validate(loteDePrendasSchema), InventarioController.crearLoteDePrendas);
roperoRoutes.get('/prendas/:id', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validateId, InventarioController.getOnePrenda);
roperoRoutes.post('/prendas', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validate(createPrendaSchema), InventarioController.createPrenda);
roperoRoutes.put('/prendas/:id', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validateId, validate(updatePrendaSchema), InventarioController.updatePrenda);
roperoRoutes.delete('/prendas/:id', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validateId, InventarioController.deletePrenda);
// Antes de prestar se busca al hermano por su nombre. Cuelga de '/hermanos' para que ningún '/prendas/:id' se lo trague.
roperoRoutes.get('/hermanos', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validate(buscarHermanosRoperoSchema), RoperoController.buscarHermanos);
roperoRoutes.post('/prendas/:id/asignar', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validateId, validate(asignarPrendaSchema), InventarioController.asignarPrenda);
roperoRoutes.post('/prendas/:id/devolver', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validateId, validate(devolverPrendaSchema), InventarioController.devolverPrenda);
// Los cíngulos no van numerados: se cuentan.
roperoRoutes.get('/cingulos', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), InventarioController.cingulos);
roperoRoutes.put('/cingulos', checkRole(ROLES_PATRIMONIO, { secciones: ['inventario'] }), validate(totalCingulosSchema), InventarioController.cambiarCingulos);

export { roperoRoutes };
