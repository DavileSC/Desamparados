import { manejar } from '../utils/manejar.js';
import { ContactoAreaService } from '../services/contacto-area.service.js';

export class ContactoAreaController {
  static escribir = manejar('No se ha podido enviar el mensaje. Inténtalo de nuevo más tarde.', async (req, res) => {
    await ContactoAreaService.escribirASecretaria(req.user!.id, req.body as { asunto: string; mensaje: string });
    res.status(200).json({ message: 'Mensaje enviado.' });
  });
}
