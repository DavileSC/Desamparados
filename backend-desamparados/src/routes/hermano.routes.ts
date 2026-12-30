import { Router } from 'express';
import { type } from 'arktype';
import { HermanoController } from '../controllers/hermano.controller';
import { CensoHojaController } from '../controllers/censo-hoja.controller';
import { AltaFamiliarController } from '../controllers/alta-familiar.controller';
import { AltaEnSecretariaController } from '../controllers/alta-en-secretaria.controller';
import { MesaController } from '../controllers/mesa.controller.js';
import { altaEnSecretariaSchema } from '../schemas/alta-en-secretaria.schema';
import { altaDesdeLaCuentaSchema, aprobarFamiliaSchema } from '../schemas/alta-familiar.schema';
import { AvisosHermanosController } from '../controllers/avisos-hermanos.controller.js';
import { conIdSchema } from '../schemas/avisos-hermanos.schema.js';
import { ContactoAreaController } from '../controllers/contacto-area.controller.js';
import { contactoAreaSchema } from '../schemas/contacto-area.schema.js';
import { limitadorContactoArea } from '../config/limiter.js';
import { ficheroDeDatosMiddleware } from '../middleware/upload.middleware';
import { authenticateToken, exigirAreaHermanos } from '../middleware/session';
import { checkRole } from '../middleware/checkRole';
import { conModulo } from '../middleware/modulos';
import { avisaAlEscribir } from '../middleware/avisa-cms.js';
import { comprobarDocumentosDelAlta, recibirAlta, recibirDocumentoPropio } from '../middleware/alta-documentos.middleware';

import { validate } from '../config/validate';
import { ROLES_CENSO } from './roles';
import { idParam } from '../config/common'; 

import { 
    fichaPropiaSchema, 
    updateProfileSchema, 
    updateAdminHermanoSchema,
    searchHermanoSchema,
    emancipateSchema,
    emancipateByStaffSchema,
    bajaHermanoSchema,
    tramitarRetenidaSchema,
    exportarCensoSchema,
    guardarListaSchema,
    difuntosQuerySchema,
    fijarDefuncionSchema,
    nuevoSufragioSchema,
    pesameSchema
} from '../schemas/hermano.schema';

/**
 * Quién gestiona el censo. El Hermano Mayor entra en todo lo de esta sección
 * igual que secretaría: leer, buscar, editar la ficha, admitir altas, dar de
 * baja, reactivar y emancipar. Lo único que tiene vedado es la administración
 * del sistema, que vive en admin.routes.ts.
 *
 * Redes y los hermanos rasos se quedan fuera de todo esto, con test negativo
 * en test/permisos-hermano-mayor.test.ts.
 */
const rolesGestionCenso = ROLES_CENSO;

const hermanoRouter = Router();

// Cualquier escritura de hermanos o solicitudes que acabe bien avisa a los CMS
// abiertos (también las altas y cambios del área de hermanos). La previa de la
// importación no escribe nada.
hermanoRouter.use(avisaAlEscribir('hermanos', (req) => req.path === '/admin/censo/importar/previa' || req.path === '/escribir-a-secretaria'));

hermanoRouter.use(authenticateToken); 

const validateId = validate(type({ params: { id: idParam } }));

// ==========================================
// --- RUTAS ADMIN (GESTIÓN DEL CENSO) ---
// ==========================================

// 1. Buscador Total 
hermanoRouter.get('/admin/search', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validate(searchHermanoSchema), HermanoController.search);

// 2. Leer todo el censo (Paginado) y reordenar Censo (Debe ir antes de cualquier /admin/:id)
hermanoRouter.get('/admin/all', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), HermanoController.getAll);
hermanoRouter.post('/admin/reordenar-censo', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), HermanoController.reordenarCenso);
hermanoRouter.post('/admin/cerrar-huecos-numero', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), HermanoController.cerrarHuecosNumero);

// El censo en Excel o CSV: sacarlo y traer el de otra parte. Antes de /admin/:id.
hermanoRouter.get('/admin/censo/exportar', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validate(exportarCensoSchema), CensoHojaController.exportar);
hermanoRouter.post('/admin/censo/importar/previa', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), ficheroDeDatosMiddleware.single('fichero'), CensoHojaController.previa);
hermanoRouter.post('/admin/censo/importar', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), ficheroDeDatosMiddleware.single('fichero'), CensoHojaController.importar);

// 3. Gestión de Solicitudes
hermanoRouter.get('/admin/solicitudes', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), HermanoController.getSolicitudes);
// Aprobar es por familia: lo pendiente de la cuenta y sus adultos invitados
// (`soloListas` para no esperar a quien aún no ha completado lo suyo).
hermanoRouter.post('/admin/solicitudes/:id/aprobar', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validate(aprobarFamiliaSchema), AltaFamiliarController.aprobarFamilia);
// Apartarla mientras la persona viene a terminar el alta, y devolverla.
hermanoRouter.post('/admin/solicitudes/:id/secretaria', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, AltaFamiliarController.apartarEnSecretaria);
hermanoRouter.delete('/admin/solicitudes/:id/secretaria', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, AltaFamiliarController.volverAPorAtender);
hermanoRouter.post('/admin/solicitudes/:id/reenviar', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, AltaFamiliarController.reenviar);
hermanoRouter.delete('/admin/solicitudes/fichas/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, AltaFamiliarController.rechazarPersona);
// Las peticiones de volver salen en la misma pantalla que las solicitudes, pero
// se atienden con «reactivar» (más abajo) o descartándolas: nunca con aprobar,
// que es para quien nunca estuvo en el censo.
hermanoRouter.delete('/admin/reactivaciones/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.descartarReactivacion);
// Las altas con un DNI ya registrado esperan en la misma pantalla: se tramitan
// con el DNI corregido (pasan a ser una solicitud normal) o se descartan.
hermanoRouter.post('/admin/solicitudes/retenidas/:id/tramitar', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validate(tramitarRetenidaSchema), HermanoController.tramitarRetenida);
hermanoRouter.delete('/admin/solicitudes/retenidas/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.descartarRetenida);

// 4. Operaciones sobre un Hermano Específico
// Las búsquedas guardadas del censo. Antes de `/admin/:id`: si no, «listas» se
// leería como un id y validateId respondería 400.
hermanoRouter.get('/admin/listas', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), HermanoController.listas);
hermanoRouter.post('/admin/listas', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validate(guardarListaSchema), HermanoController.guardarLista);
hermanoRouter.delete('/admin/listas/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.borrarLista);

// Los difuntos y sus sufragios son un módulo: todo lo que cuelga de /admin/difuntos, y el borrado de un sufragio.
hermanoRouter.use('/admin/difuntos', conModulo('difuntos'));

// Los difuntos y sus sufragios. También antes de `/admin/:id`.
hermanoRouter.get('/admin/difuntos', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validate(difuntosQuerySchema), HermanoController.difuntos);
hermanoRouter.get('/admin/difuntos/aniversarios', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), HermanoController.aniversarios);
hermanoRouter.get('/admin/difuntos/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.difunto);
hermanoRouter.put('/admin/difuntos/:id/defuncion', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, validate(fijarDefuncionSchema), HermanoController.fijarDefuncion);
hermanoRouter.post('/admin/difuntos/:id/sufragios', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, validate(nuevoSufragioSchema), HermanoController.crearSufragio);
hermanoRouter.post('/admin/difuntos/:id/pesame', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, validate(pesameSchema), HermanoController.enviarPesame);
hermanoRouter.delete('/admin/sufragios/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), conModulo('difuntos'), validateId, HermanoController.borrarSufragio);

// El alta en persona de Secretaría: un adulto, o menores con su tutor. Antes de /admin/:id.
hermanoRouter.post('/admin/alta', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validate(altaEnSecretariaSchema), AltaEnSecretariaController.alta);

// Las altas hechas en la mesa de reparto, para que Secretaría les ponga el número
// y las dé por revisadas. Antes de /admin/:id, que se tragaría «altas-en-mesa».
hermanoRouter.get('/admin/altas-en-mesa', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), MesaController.altasEnMesa);
hermanoRouter.post('/admin/altas-en-mesa/:id/revisada', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, MesaController.altaRevisada);

hermanoRouter.get('/admin/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.getById);
hermanoRouter.put('/admin/:id', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, validate(updateAdminHermanoSchema), HermanoController.updateAdmin);
// La foto y la partida de bautismo que trae el hermano a Secretaría. El permiso y
// que la ficha exista se miran antes de recibir el fichero.
hermanoRouter.put('/admin/:id/foto', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.exigirFichaDelCenso, recibirDocumentoPropio('foto'), HermanoController.ponerDocumentoDelCenso('foto'));
hermanoRouter.put('/admin/:id/certificado-bautismo', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.exigirFichaDelCenso, recibirDocumentoPropio('certificadoBautismo'), HermanoController.ponerDocumentoDelCenso('certificadoBautismo'));
// La baja admite un cuerpo opcional con la fecha ({ fechaBaja: 'AAAA-MM-DD' }).
hermanoRouter.delete('/admin/:id/baja', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, validate(bajaHermanoSchema), HermanoController.darDeBajaHermano);
hermanoRouter.post('/admin/:id/reactivar', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.reactivarHermano);
// El correo de la ficha rebotaba y ya no (ver correos/rebotes.service).
hermanoRouter.delete('/admin/:id/correo-rebota', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, HermanoController.quitarRebote);
hermanoRouter.post('/admin/:id/emancipar', checkRole(rolesGestionCenso, { secciones: ['hermanos'] }), validateId, validate(emancipateByStaffSchema), HermanoController.emancipateByStaff);

// ==========================================
// --- RUTAS FAMILIARES (Usuario normal) ---
// ==========================================

// Del área de hermanos y solo con su sesión: con el área apagada o solo la sesión del CMS, no se abren (ver `exigirAreaHermanos`).
hermanoRouter.use(['/mis-perfiles', '/mi-familia', '/mis-avisos', '/escribir-a-secretaria'], exigirAreaHermanos);

// Apuntar a familiares desde la cuenta: la misma solicitud que «Hazte
// hermano» sin los datos propios, que ya están. Va a Solicitudes.
hermanoRouter.post('/mi-familia/alta', conModulo('alta-web'), recibirAlta, validate(altaDesdeLaCuentaSchema), comprobarDocumentosDelAlta, AltaFamiliarController.altaDesdeLaCuenta);

hermanoRouter.get('/mis-perfiles', HermanoController.getMyProfiles);
// Solo la ficha propia del titular; los familiares, por /mi-familia/alta.
hermanoRouter.get('/mi-familia/datos-de-la-cuenta', HermanoController.datosParaFichaPropia);
// Con el certificado y la foto, como el alta pública (multipart).
hermanoRouter.post('/mis-perfiles', recibirAlta, validate(fichaPropiaSchema), comprobarDocumentosDelAlta, HermanoController.crearFichaPropia);
hermanoRouter.put('/mis-perfiles/:id', validateId, validate(updateProfileSchema), HermanoController.updateProfile);
// La foto y el certificado de bautismo de una ficha propia o a cargo: verlos y
// cambiarlos. La propiedad se comprueba antes de recibir el fichero.
hermanoRouter.get('/mis-perfiles/:id/foto', validateId, HermanoController.verDocumento('foto'));
hermanoRouter.put('/mis-perfiles/:id/foto', validateId, HermanoController.exigirFichaPropia, recibirDocumentoPropio('foto'), HermanoController.ponerDocumento('foto'));
hermanoRouter.get('/mis-perfiles/:id/certificado-bautismo', validateId, HermanoController.verDocumento('certificadoBautismo'));
hermanoRouter.put('/mis-perfiles/:id/certificado-bautismo', validateId, HermanoController.exigirFichaPropia, recibirDocumentoPropio('certificadoBautismo'), HermanoController.ponerDocumento('certificadoBautismo'));
hermanoRouter.delete('/mis-perfiles/:id', validateId, HermanoController.deleteProfile);
hermanoRouter.post('/mis-perfiles/:id/emancipar', validateId, validate(emancipateSchema), HermanoController.emancipate);

// La página Avisos: lo de la papeleta pendiente (sin recoger, la cita), para
// leerlo entero aunque se haya borrado el correo.
hermanoRouter.get('/mis-avisos', AvisosHermanosController.listarAvisos);
hermanoRouter.get('/mis-avisos/personales/:id', validate(conIdSchema), AvisosHermanosController.obtenerAvisoPersonal);

// «Contacto» del área: un correo a Secretaría desde la web. El limitador va tras
// la sesión para contar por cuenta (`req.user`), y antes de validar para que un
// goteo de cuerpos malos también gaste el cupo.
hermanoRouter.post('/escribir-a-secretaria', limitadorContactoArea, validate(contactoAreaSchema), ContactoAreaController.escribir);

export { hermanoRouter as hermanoRoutes };
