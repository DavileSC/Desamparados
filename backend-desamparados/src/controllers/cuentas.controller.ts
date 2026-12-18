import { manejar } from '../utils/manejar.js';
import { AuditoriaService } from '../services/auditoria.service.js';
import { CuentasService } from '../services/cuentas.service.js';

export class CuentasController {
  static resumen = manejar('Error obteniendo las cuentas', async (_req, res) => { res.json(await CuentasService.resumen()); });

  static traspasar = manejar('Error apuntando el traspaso', async (req, res) => {
    res.status(201).json(await CuentasService.traspasar(req.body, AuditoriaService.metaFromReq(req)));
  });

  static borrarTraspaso = manejar('Error deshaciendo el traspaso', async (req, res) => {
    res.json(await CuentasService.borrarTraspaso(Number(req.params.id), AuditoriaService.metaFromReq(req)));
  });

  static deshacerApunte = manejar('Error deshaciendo el apunte', async (req, res) => {
    res.json(await CuentasService.deshacerApunte(Number(req.params.id), AuditoriaService.metaFromReq(req)));
  });
}
