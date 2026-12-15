import { Router } from 'express';
import { ProcesionController } from '../controllers/procesion.controller.js';
import { MesaController } from '../controllers/mesa.controller.js';
import { CortejoController } from '../controllers/cortejo.controller.js';
import { PuertaController } from '../controllers/puerta.controller.js';
import { authenticateToken, exigirAreaHermanos } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { avisaAlEscribir } from '../middleware/avisa-cms.js';
import { conFormaDeCobro, conModulo } from '../middleware/modulos.js';
import { Role } from '@prisma/client';
import { validate } from '../config/validate.js';
import { type } from 'arktype';
import { idParam } from '../config/common.js';
import { ROLES_MESA_REPARTO } from './roles.js';
import { ROLES_CENSO_EN_MESA } from '../services/procesion/mesa.service.js';
import {
  avisarAsistenciaSchema,
  cambiarDiaSchema,
  cortejoQuerySchema,
  cortejoConfiguracionSchema,
  cortejoAplicarSchema,
  yearParamSchema,
  salidaQuerySchema,
  mesaEsperadosSchema,
  mesaInscribirSchema,
  mesaCobrarSchema,
  mesaPerdonarSchema,
  mesaEntregarSchema,
  mesaEditarSolicitudSchema,
  mesaFichaSchema,
  mesaListaQuerySchema,
  mesaListaCuerpoSchema,
  crearTurnoSchema,
  procesarAusenciasSchema,
  misPapeletasQuerySchema,
  plazoPapeletasSchema,
  mesaBuscarSchema,
  mesaPrendasSchema,
  mesaListadoSchema,
  mesaAltaSchema,
  mesaCorregirSchema,
  mesaEditarPapeletaSchema,
  mesaDevolverSchema,
  puertaEscanearSchema,
  puertaEntradaSchema
} from '../schemas/procesion.schema.js';

const procesionRouter = Router();

procesionRouter.use(authenticateToken);

const validateId = validate(type({ params: { id: idParam } }));
const rolesMesaReparto = ROLES_MESA_REPARTO;
const rolesJunta = [Role.ADMIN, Role.TESORERIA, Role.SECRETARIA, Role.ALBACERIA, Role.HERMANO_MAYOR];
// Reactivar y aprobar altas es de Secretaría, también en la mesa. Dar de alta
// y ver el censo es más ancho (`rolesMesaReparto`, ver `MesaService`).
const rolesCensoMesa = [...ROLES_CENSO_EN_MESA];

// ==========================================
//  ZONA HERMANO (APP)
// ==========================================
// Del área de hermanos y solo con su sesión, nunca con la del CMS (ver `exigirAreaHermanos`).
procesionRouter.use(['/dias', '/mi-estado', '/avisar', '/mis-papeletas'], exigirAreaHermanos);
procesionRouter.get('/dias', validate(salidaQuerySchema), ProcesionController.getDias);
procesionRouter.get('/mi-estado', ProcesionController.getMiEstado);
procesionRouter.post('/avisar', validate(avisarAsistenciaSchema), ProcesionController.avisarAsistencia);
procesionRouter.delete('/avisar/:id', validateId, ProcesionController.cancelarAsistencia);
procesionRouter.patch('/avisar/:id', validate(cambiarDiaSchema), ProcesionController.cambiarDia);
procesionRouter.get('/mis-papeletas', validate(misPapeletasQuerySchema), ProcesionController.getMisPapeletas);

// ==========================================
//  ZONA ADMIN (MESA DE REPARTO)
// ==========================================
procesionRouter.get('/admin/hoy', checkRole(rolesMesaReparto), ProcesionController.getListadoHoy);
procesionRouter.delete('/admin/papeletas/:id/anular', checkRole(rolesMesaReparto), validateId, ProcesionController.anularPapeleta);

// ==========================================
//  ZONA ADMIN (LA MESA DE LA PROCESIÓN)
// ==========================================
// Buscar a la persona, darla de alta si no está, corregir sus datos o su
// papeleta, y las tres zonas: inscribir, cobrar (o perdonar) y dar la ropa.
const validateIdMesa = validate(type({ params: { id: idParam } }));
procesionRouter.get('/admin/mesa/apuntados', checkRole(rolesMesaReparto), validate(mesaListadoSchema), MesaController.listado);
procesionRouter.get('/admin/mesa/personas', checkRole(rolesMesaReparto), validate(mesaBuscarSchema), MesaController.buscar);
procesionRouter.get('/admin/mesa/esperados', checkRole(rolesMesaReparto), validate(mesaEsperadosSchema), MesaController.esperados);
procesionRouter.get('/admin/mesa/prendas', checkRole(rolesMesaReparto), validate(mesaPrendasSchema), MesaController.prendas);
// Una ficha nace activa (sin número: lo pone Secretaría), o cuelga a un menor
// de una cuenta: es un alta en el censo, no algo que Tesorería o Albacería
// decidan en la mesa. Sí quien apunta, que es quien tiene delante a la persona.
procesionRouter.post('/admin/mesa/personas', checkRole(rolesMesaReparto), avisaAlEscribir('hermanos'), validate(mesaAltaSchema), MesaController.alta);
procesionRouter.get('/admin/mesa/personas/:id', checkRole(rolesMesaReparto), validate(mesaFichaSchema), MesaController.ficha);
procesionRouter.get('/admin/mesa/colas', checkRole(rolesMesaReparto), validate(salidaQuerySchema), MesaController.colas);
// Las listas compartidas de la mesa («En Inscripción», «En el probador»): las
// ven todos los puestos, así que las toca quien trabaja la mesa.
procesionRouter.get('/admin/mesa/lista', checkRole(rolesMesaReparto), validate(mesaListaQuerySchema), MesaController.lista);
procesionRouter.post('/admin/mesa/lista', checkRole(rolesMesaReparto), validate(mesaListaCuerpoSchema), MesaController.listaAnadir);
procesionRouter.post('/admin/mesa/lista/atender', checkRole(rolesMesaReparto), validate(mesaListaCuerpoSchema), MesaController.listaAtender);
procesionRouter.post('/admin/mesa/lista/quitar', checkRole(rolesMesaReparto), validate(mesaListaCuerpoSchema), MesaController.listaQuitar);
procesionRouter.post('/admin/mesa/inscribir', checkRole(rolesMesaReparto), validate(mesaInscribirSchema), MesaController.inscribir);
procesionRouter.post('/admin/mesa/cobrar', checkRole(rolesMesaReparto), validate(mesaCobrarSchema), conFormaDeCobro('metodoPago'), MesaController.cobrar);
// Perdonar lo decide el Hermano Mayor y lo marca Tesorería.
procesionRouter.post('/admin/mesa/perdonar', checkRole([Role.ADMIN, Role.TESORERIA, Role.HERMANO_MAYOR]), validate(mesaPerdonarSchema), MesaController.perdonar);
procesionRouter.post('/admin/mesa/entregar', checkRole(rolesMesaReparto), validate(mesaEntregarSchema), MesaController.entregar);
procesionRouter.post('/admin/mesa/devolver', checkRole(rolesMesaReparto), validate(mesaDevolverSchema), MesaController.devolver);
procesionRouter.get('/admin/mesa/sin-devolver', checkRole(rolesMesaReparto), MesaController.sinDevolver);
procesionRouter.get('/admin/mesa/cingulos', checkRole(rolesMesaReparto), MesaController.cingulos);
// Una solicitud sin recoger: se corrige o se cancela desde el listado.
procesionRouter.patch('/admin/solicitudes/:id', checkRole(rolesMesaReparto), validate(type({ params: { id: idParam } }).and(mesaEditarSolicitudSchema)), MesaController.editarSolicitud);
procesionRouter.delete('/admin/solicitudes/:id', checkRole(rolesMesaReparto), validateId, MesaController.cancelarSolicitud);
procesionRouter.patch('/admin/mesa/personas/:id', checkRole(rolesMesaReparto), avisaAlEscribir('hermanos'), validate(type({ params: { id: idParam } }).and(mesaCorregirSchema)), MesaController.corregir);
// Reactivar una baja o aprobar una solicitud es cosa del censo: Secretaría.
procesionRouter.post('/admin/mesa/personas/:id/activar', checkRole(rolesCensoMesa), avisaAlEscribir('hermanos'), validateIdMesa, MesaController.activar);
procesionRouter.patch('/admin/papeletas/:id', checkRole(rolesMesaReparto), validate(type({ params: { id: idParam } }).and(mesaEditarPapeletaSchema)), MesaController.editarPapeleta);
// La papeleta en A4 para imprimirla en la mesa al dar la ropa (o reimprimirla).
procesionRouter.get('/admin/papeletas/:id/pdf', checkRole(rolesMesaReparto), validateIdMesa, MesaController.papeletaPdf);

// ==========================================
//  ZONA ADMIN (LISTADOS Y MANTENIMIENTO)
// ==========================================
procesionRouter.get('/admin/listado/:year', checkRole(rolesJunta), validate(yearParamSchema.and(salidaQuerySchema)), ProcesionController.getListadoProcesion);

// El cortejo por antigüedad: lo ve la Junta; los tramos y el reparto los deciden
// Secretaría y la administración, como los días de reparto.
procesionRouter.get('/admin/cortejo', checkRole(rolesJunta), validate(cortejoQuerySchema), CortejoController.estado);
procesionRouter.put('/admin/cortejo/configuracion', checkRole([Role.ADMIN, Role.SECRETARIA]), validate(cortejoConfiguracionSchema), CortejoController.guardarConfiguracion);
procesionRouter.post('/admin/cortejo/aplicar', checkRole([Role.ADMIN, Role.SECRETARIA]), validate(cortejoAplicarSchema), CortejoController.aplicar);
// La puerta del templo: los diputados leen el QR de las papeletas al entrar.
// La Junta entera, que es quien está en la puerta (y el Hermano Mayor la sigue en vivo).
// Es un módulo aparte dentro de Procesión: su guarda va en cada ruta.
procesionRouter.get('/admin/puerta', checkRole(rolesJunta), conModulo('puerta'), validate(salidaQuerySchema), PuertaController.estado);
procesionRouter.post('/admin/puerta/escanear', checkRole(rolesJunta), conModulo('puerta'), validate(puertaEscanearSchema), PuertaController.escanear);
procesionRouter.post('/admin/puerta/papeletas/:id', checkRole(rolesJunta), conModulo('puerta'), validate(type({ params: { id: idParam } }).and(puertaEntradaSchema)), PuertaController.entrar);
procesionRouter.delete('/admin/puerta/papeletas/:id', checkRole(rolesJunta), conModulo('puerta'), validateId, PuertaController.deshacer);
procesionRouter.post('/admin/procesar-ausencias', checkRole([Role.ADMIN, Role.SECRETARIA]), validate(procesarAusenciasSchema), ProcesionController.procesarAusencias);

// ==========================================
//  ZONA ADMIN (GESTIÓN DE TURNOS DE REPARTO)
// ==========================================
procesionRouter.get('/admin/turnos', checkRole(rolesJunta), validate(salidaQuerySchema), ProcesionController.getTodosTurnos);
procesionRouter.post('/admin/turnos', checkRole([Role.ADMIN, Role.SECRETARIA]), validate(crearTurnoSchema), ProcesionController.crearTurno);
procesionRouter.delete('/admin/turnos/:id', checkRole([Role.ADMIN, Role.SECRETARIA]), validateId, ProcesionController.deleteTurno);

// El plazo de la solicitud en el área de hermanos: lo ve la Junta, lo cambia Secretaría.
procesionRouter.get('/admin/plazo', checkRole(rolesJunta), validate(salidaQuerySchema), ProcesionController.getPlazo);
procesionRouter.post('/admin/plazo', checkRole([Role.ADMIN, Role.SECRETARIA]), validate(plazoPapeletasSchema), ProcesionController.cambiarPlazo);
// Antes de abrir: a cuántos les llegaría el aviso al móvil y cuántos correos, con el tope del día.
procesionRouter.get('/admin/plazo/aviso-previsto', checkRole([Role.ADMIN, Role.SECRETARIA]), ProcesionController.avisoPrevisto);

procesionRouter.get('/admin/cuadrante', checkRole(rolesJunta), ProcesionController.getCuadrante);
procesionRouter.post('/admin/turnos/:id/apuntarme', checkRole(rolesJunta), validateId, ProcesionController.apuntarmeTurno);
procesionRouter.delete('/admin/turnos/:id/desapuntarme', checkRole(rolesJunta), validateId, ProcesionController.desapuntarmeTurno);

export { procesionRouter as procesionRoutes };