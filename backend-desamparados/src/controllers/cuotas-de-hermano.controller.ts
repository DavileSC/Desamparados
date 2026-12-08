import { CuotasDeHermanoService } from '../services/cuotas-de-hermano.service.js';
import { AuditoriaService } from '../services/auditoria.service.js';
import { manejar } from '../utils/manejar.js';

export class CuotasDeHermanoController {
  static leer = manejar('Error leyendo los importes de la cuota de hermano', async (_req, res) => {
    res.status(200).json(await CuotasDeHermanoService.leer());
  });

  static guardar = manejar('Error guardando los importes de la cuota de hermano', async (req, res) => {
    res.status(200).json(await CuotasDeHermanoService.guardar(req.body, AuditoriaService.metaFromReq(req)));
  });
}
