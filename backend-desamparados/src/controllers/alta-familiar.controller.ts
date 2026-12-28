import { manejar } from '../utils/manejar';
import { AltaFamiliarService } from '../services/alta-familiar.service';
import { SolicitudesService } from '../services/solicitudes.service';
import { AuditoriaService } from '../services/auditoria.service';

/**
 * El alta familiar: el adulto invitado con su enlace, el hermano que apunta a
 * los suyos desde su cuenta y lo que hace Secretaría con cada familia.
 */
export class AltaFamiliarController {
  static datosDeLaInvitacion = manejar('Error leyendo la invitación', async (req, res) => {
    res.status(200).json(await AltaFamiliarService.datosDeLaInvitacion(req.body.token));
  });

  static completar = manejar('Error completando el alta', async (req, res) => {
    const respuesta = await AltaFamiliarService.completar(req.body, req.documentosDelAlta ?? {}, AuditoriaService.metaFromReq(req));
    // Ya están en su ficha: que no los borre la limpieza de alta-documentos.
    res.locals.conservarDocumentos = true;
    res.status(200).json(respuesta);
  });

  static renunciar = manejar('Error borrando la solicitud', async (req, res) => {
    res.status(200).json(await AltaFamiliarService.renunciar(req.body.token, AuditoriaService.metaFromReq(req)));
  });

  static altaDesdeLaCuenta = manejar('Error enviando la solicitud', async (req, res) => {
    const respuesta = await AltaFamiliarService.altaDesdeLaCuenta(req.user!.id, req.body, req.documentosDelAlta ?? {}, AuditoriaService.metaFromReq(req));
    // Ya están en las fichas: que no los borre la limpieza de alta-documentos.
    res.locals.conservarDocumentos = true;
    res.status(201).json(respuesta);
  });

  static aprobarFamilia = manejar('Error aprobando la solicitud', async (req, res) => {
    res.status(200).json(await SolicitudesService.aprobarFamilia(Number(req.params.id), req.body ?? {}, AuditoriaService.metaFromReq(req)));
  });

  static apartarEnSecretaria = manejar('Error apartando la solicitud', async (req, res) => {
    res.status(200).json(await SolicitudesService.finalizarEnSecretaria(Number(req.params.id), true, AuditoriaService.metaFromReq(req)));
  });

  static volverAPorAtender = manejar('Error devolviendo la solicitud', async (req, res) => {
    res.status(200).json(await SolicitudesService.finalizarEnSecretaria(Number(req.params.id), false, AuditoriaService.metaFromReq(req)));
  });

  static rechazarPersona = manejar('Error rechazando a la persona', async (req, res) => {
    res.status(200).json(await SolicitudesService.rechazarPersona(Number(req.params.id), AuditoriaService.metaFromReq(req)));
  });

  static reenviar = manejar('Error reenviando la invitación', async (req, res) => {
    res.status(200).json(await AltaFamiliarService.reenviar(Number(req.params.id), AuditoriaService.metaFromReq(req)));
  });
}
