import { handleHttp } from '../utils/error.handle';
import { manejar } from '../utils/manejar';
import { AuditoriaService } from '../services/auditoria.service';
import { SolicitudesService } from '../services/solicitudes.service.js';
import { AltasRetenidasService } from '../services/altas-retenidas.service.js';
import { MisFichasService } from '../services/mis-fichas.service.js';
import { CensoService } from '../services/censo.service.js';
import { ListasService } from '../services/listas.service.js';
import { DifuntosService, type NuevoSufragio } from '../services/difuntos.service.js';
import type { MotivoBaja } from '../dtos/hermano.dto.js';
import { borrarDocumentosPrivados } from '../utils/documentos-privados.js';
import { deLaCorporacion } from '../domain/articulos.js';
import { privateStorageDir } from '../middleware/upload.middleware.js';
import type { NextFunction, Request, Response } from 'express';
import path from 'node:path';

// Lo que se sirve de `storage/private` al hermano, por la extensión que puso el servidor.
const TIPOS_SERVIDOS: Record<string, string> = {
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.pdf': 'application/pdf',
};

/**
 * El censo, por sus dos puertas: la del hermano, que solo alcanza sus fichas,
 * y la de Secretaría, que las alcanza todas.
 *
 * El `id` de la ruta llega ya comprobado: todas las de este router pasan por
 * `validateId` (`hermano.routes`), que rechaza con 400 lo que no sean dígitos
 * antes de llegar aquí. Por eso los métodos hacen `Number(req.params.id)` sin
 * volver a mirarlo.
 */
export class HermanoController {
  // --- Los difuntos ---

  static difuntos = manejar('Error leyendo los difuntos', async (req, res) => {
    res.json(await DifuntosService.listar(req.query.q as string | undefined));
  });

  static aniversarios = manejar('Error leyendo los aniversarios', async (_req, res) => {
    res.json(await DifuntosService.aniversarios());
  });

  static difunto = manejar('Error leyendo la ficha del difunto', async (req, res) => {
    res.json(await DifuntosService.ficha(Number(req.params.id)));
  });

  static fijarDefuncion = manejar('Error guardando el día del fallecimiento', async (req, res) => {
    await DifuntosService.fijarDefuncion(Number(req.params.id), (req.body as { fecha: string }).fecha, AuditoriaService.metaFromReq(req));
    res.json({ message: 'Guardado' });
  });

  static crearSufragio = manejar('Error guardando el sufragio', async (req, res) => {
    res.json(await DifuntosService.crearSufragio(Number(req.params.id), req.body as NuevoSufragio, AuditoriaService.metaFromReq(req)));
  });

  static borrarSufragio = manejar('Error borrando el sufragio', async (req, res) => {
    await DifuntosService.borrarSufragio(Number(req.params.id), AuditoriaService.metaFromReq(req));
    res.json({ message: 'Sufragio borrado' });
  });

  static enviarPesame = manejar('Error enviando el pésame', async (req, res) => {
    await DifuntosService.enviarPesame(Number(req.params.id), (req.body as { email: string }).email, AuditoriaService.metaFromReq(req));
    res.json({ message: 'Pésame enviado' });
  });

  // --- Las búsquedas guardadas del censo ---

  static listas = manejar('Error leyendo las listas guardadas', async (_req, res) => {
    res.json(await ListasService.listar('censo'));
  });

  static guardarLista = manejar('Error guardando la lista', async (req, res) => {
    const { nombre, consulta } = req.body as { nombre: string; consulta: string };
    res.json(await ListasService.guardar('censo', nombre, consulta, req.user?.id));
  });

  static borrarLista = manejar('Error borrando la lista', async (req, res) => {
    await ListasService.borrar(Number(req.params.id));
    res.json({ message: 'Lista borrada' });
  });


  // ========================================================
  // --- RUTAS FAMILIARES (Prevención BOLA/IDOR Crítica) ---
  // ========================================================

  static getMyProfiles = manejar('Error obteniendo los perfiles familiares', async (req, res) => {
    const perfiles = await MisFichasService.getProfilesByUserId(req.user!.id, req.query);
    res.status(200).json(perfiles);
  });

  static crearFichaPropia = manejar('Error creando tu ficha', async (req, res) => {
    const creada = await MisFichasService.crearFichaPropia(req.user!.id, req.body, req.documentosDelAlta ?? {}, AuditoriaService.metaFromReq(req));
    // Ya están en su ficha: que no los borre la limpieza de alta-documentos.
    res.locals.conservarDocumentos = true;
    res.status(201).json(creada);
  });

  static datosParaFichaPropia = manejar('Error leyendo tu cuenta', async (req, res) => {
    res.status(200).json(await MisFichasService.datosParaFichaPropia(req.user!.id));
  });

  static updateProfile = manejar('Error actualizando el perfil', async (req, res) => {
    const updated = await MisFichasService.updateProfileIfOwned(Number(req.params.id), req.user!.id, req.body, AuditoriaService.metaFromReq(req));
    if (!updated) return handleHttp(res, 'IDOR_ATTEMPT', 'Perfil no encontrado o no autorizado', 403);

    res.status(200).json({ message: 'Perfil actualizado correctamente', data: updated });
  });

  /**
   * Va antes de recibir el fichero: quien no es de la cuenta no sube nada ni
   * hace trabajar al antivirus. Misma respuesta que `PUT mis-perfiles/:id`.
   */
  static async exigirFichaPropia(req: Request, res: Response, next: NextFunction) {
    try {
      const ficha = await MisFichasService.fichaDeLaCuenta(Number(req.params.id), req.user!.id);
      if (!ficha) return handleHttp(res, 'IDOR_ATTEMPT', 'Perfil no encontrado o no autorizado', 403);
      next();
    } catch (error) {
      next(error);
    }
  }

  static ponerDocumento = (campo: 'foto' | 'certificadoBautismo') =>
    manejar('Error guardando el documento', async (req, res) => {
      const nombre = req.documentoPropio!;
      const guardado = await MisFichasService.ponerDocumento(Number(req.params.id), req.user!.id, campo, nombre);
      if (!guardado) {
        // Se cambió de dueño entre la comprobación y el guardado: el fichero sobra.
        await borrarDocumentosPrivados([nombre]);
        return handleHttp(res, 'IDOR_ATTEMPT', 'Perfil no encontrado o no autorizado', 403);
      }
      res.status(200).json({ message: 'Documento guardado', data: guardado });
    });

  /** Como `exigirFichaPropia`, para Secretaría: sin ficha no se recibe el fichero. */
  static async exigirFichaDelCenso(req: Request, res: Response, next: NextFunction) {
    try {
      await CensoService.exigirFicha(Number(req.params.id));
      next();
    } catch (error) {
      handleHttp(res, error, 'Error leyendo la ficha');
    }
  }

  static ponerDocumentoDelCenso = (campo: 'foto' | 'certificadoBautismo') =>
    manejar('Error guardando el documento', async (req, res) => {
      const nombre = req.documentoPropio!;
      try {
        const guardado = await CensoService.ponerDocumento(Number(req.params.id), campo, nombre, AuditoriaService.metaFromReq(req));
        res.status(200).json({ message: 'Documento guardado', data: guardado });
      } catch (error) {
        // Ninguna ficha lo menciona (se borró mientras subía, falló la base): sobra.
        await borrarDocumentosPrivados([nombre]);
        throw error;
      }
    });

  /** Sirve el documento de la ficha. El nombre sale de la base, nunca del cliente. */
  static verDocumento = (campo: 'foto' | 'certificadoBautismo') =>
    manejar('Error leyendo el documento', async (req, res) => {
      const ficha = await MisFichasService.fichaDeLaCuenta(Number(req.params.id), req.user!.id);
      if (!ficha) return handleHttp(res, 'IDOR_ATTEMPT', 'Perfil no encontrado o no autorizado', 403);
      const nombre = ficha[campo];
      const tipo = nombre ? TIPOS_SERVIDOS[path.extname(nombre).toLowerCase()] : undefined;
      if (!nombre || !tipo) return res.status(404).json({ status: 'error', message: 'Esta ficha no tiene ese documento.' });
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', tipo);
      res.setHeader('Content-Disposition', 'inline');
      res.sendFile(nombre, { root: privateStorageDir, dotfiles: 'deny' }, (error) => {
        if (error && !res.headersSent) res.status(404).json({ status: 'error', message: 'Esta ficha no tiene ese documento.' });
      });
    });

  static deleteProfile = manejar('Error eliminando perfil', async (req, res) => {
    const deleted = await MisFichasService.deleteProfileIfOwned(Number(req.params.id), req.user!.id, AuditoriaService.metaFromReq(req));
    if (!deleted) return handleHttp(res, 'IDOR_ATTEMPT', 'No autorizado para dar de baja este perfil', 403);

    // El mensaje dice qué pasó de verdad: baja, o solicitud retirada y borrada.
    res.status(200).json({ message: deleted.message });
  });

  static emancipate = manejar('Error en el proceso de emancipación', async (req, res) => {
    const result = await MisFichasService.emancipateProfile(Number(req.params.id), req.user!.id, req.body, AuditoriaService.metaFromReq(req));
    res.status(200).json(result);
  });

  /** Secretaría emancipa a un hermano: al hermano le llega un enlace. */
  static emancipateByStaff = manejar('Error en el proceso de emancipación', async (req, res) => {
    const result = await CensoService.emancipateByStaff(Number(req.params.id), req.body, AuditoriaService.metaFromReq(req));
    res.status(200).json(result);
  });

  // ========================================================
  // --- RUTAS ADMIN (Secretaría) ---
  // ========================================================

  static search = manejar('Error en el buscador de hermanos', async (req, res) => {
    const result = await CensoService.searchHermanos(req.query);
    res.status(200).json(result);
  });

  static getAll = manejar(`Error obteniendo el censo ${deLaCorporacion()}`, async (req, res) => {
    // El saneamiento (defecto, tope) lo decide sanearPaginacion, no el controlador.
    const hermanos = await CensoService.getAllHermanos(req.query);
    res.status(200).json(hermanos);
  });

  static getById = manejar('Error obteniendo la ficha del hermano', async (req, res) => {
    const hermano = await CensoService.getHermanoById(Number(req.params.id));
    if (!hermano) return handleHttp(res, null, 'Hermano no encontrado', 404);

    res.status(200).json(hermano);
  });

  static updateAdmin = manejar('Error actualizando ficha desde Secretaría', async (req, res) => {
    const updated = await CensoService.updateAdminMode(Number(req.params.id), req.body, AuditoriaService.metaFromReq(req));
    res.status(200).json(updated);
  });

  static reordenarCenso = manejar('Error crítico al intentar reordenar el censo', async (req, res) => {
    const result = await SolicitudesService.reordenarCenso(AuditoriaService.metaFromReq(req));
    res.status(200).json(result);
  });

  static cerrarHuecosNumero = manejar('Error asignando los números de hermano', async (req, res) => {
    const { asignados } = await SolicitudesService.cerrarHuecosDeNumero(AuditoriaService.metaFromReq(req));
    res.status(200).json({
      message: asignados.length === 0
        ? 'No había ningún hermano activo sin número.'
        : `Se han asignado ${asignados.length} números de hermano.`,
      asignados
    });
  });

  static getSolicitudes = manejar('Error obteniendo las solicitudes pendientes', async (req, res) => {
    // La ruta no pasa por `validate`: sanearPaginacion() ya defiende los
    // parámetros crudos de req.query (defecto y tope incluidos).
    const solicitudes = await SolicitudesService.getSolicitudesPendientes(req.query);
    res.status(200).json(solicitudes);
  });

  static tramitarRetenida = manejar('Error tramitando la solicitud retenida', async (req, res) => {
    res.status(200).json(await AltasRetenidasService.tramitar(Number(req.params.id), req.body ?? {}, AuditoriaService.metaFromReq(req)));
  });

  static descartarRetenida = manejar('Error descartando la solicitud retenida', async (req, res) => {
    res.status(200).json(await AltasRetenidasService.descartar(Number(req.params.id), AuditoriaService.metaFromReq(req)));
  });

  static darDeBajaHermano = manejar('Error dando de baja al hermano', async (req, res) => {
    // La fecha es opcional (validada por bajaHermanoSchema): sin ella, la baja es de hoy.
    const fechaBaja = typeof req.body?.fechaBaja === 'string' ? req.body.fechaBaja : undefined;
    const motivo = req.body?.motivo as MotivoBaja | undefined;
    const fechaDefuncion = typeof req.body?.fechaDefuncion === 'string' ? req.body.fechaDefuncion : undefined;
    const result = await CensoService.darDeBajaHermano(Number(req.params.id), AuditoriaService.metaFromReq(req), fechaBaja, motivo, fechaDefuncion);
    res.status(200).json(result);
  });

  static quitarRebote = manejar('Error quitando la marca del correo', async (req, res) => {
    res.status(200).json(await CensoService.quitarRebote(Number(req.params.id), AuditoriaService.metaFromReq(req)));
  });

  static reactivarHermano = manejar('Error reactivando al hermano', async (req, res) => {
    const result = await CensoService.reactivarHermano(Number(req.params.id), AuditoriaService.metaFromReq(req));
    res.status(200).json(result);
  });

  /** Secretaría descarta una petición de volver: la ficha se queda de baja. */
  static descartarReactivacion = manejar('Error descartando la petición de reactivación', async (req, res) => {
    res.status(200).json(await SolicitudesService.descartarReactivacion(Number(req.params.id), AuditoriaService.metaFromReq(req)));
  });
}
