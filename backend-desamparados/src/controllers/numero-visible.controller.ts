import { NumeroVisibleService } from '../services/numero-visible.service.js';
import { AuditoriaService } from '../services/auditoria.service.js';
import { manejar } from '../utils/manejar.js';

export class NumeroVisibleController {
  static leer = manejar('Error leyendo si se enseña el número de hermano', async (_req, res) => {
    res.status(200).json({ visible: await NumeroVisibleService.leer() });
  });

  static guardar = manejar('Error cambiando si se enseña el número de hermano', async (req, res) => {
    res.status(200).json({ visible: await NumeroVisibleService.guardar(req.body.visible, AuditoriaService.metaFromReq(req)) });
  });
}
