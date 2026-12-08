import { AltaEnSecretariaService } from '../services/hermanos/alta-en-secretaria.service';
import type { AltaEnSecretariaDto } from '../dtos/hermano.dto';
import { AuditoriaService } from '../services/auditoria.service';
import { manejar } from '../utils/manejar';

export class AltaEnSecretariaController {
  static alta = manejar('Error dando de alta en Secretaría', async (req, res) => {
    res.status(201).json(await AltaEnSecretariaService.alta(req.body as AltaEnSecretariaDto, AuditoriaService.metaFromReq(req)));
  });
}
