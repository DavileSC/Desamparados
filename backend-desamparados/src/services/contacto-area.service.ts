import db from '../config/db.js';
import { esCuentaDeCustodia } from '../domain/cuenta-de-custodia.js';
import { esEmailSeguroParaResponder } from '../schemas/contacto.schema.js';
import { HttpError } from '../utils/error.handle.js';
import { EmailService } from './email.service.js';

export class ContactoAreaService {
  /**
   * Un hermano con sesión escribe a Secretaría. Nombre y correo salen de la
   * cuenta en la base y no de lo que mande la web: lo que acaba en el Reply-To
   * no lo puede poner quien escribe.
   */
  static async escribirASecretaria(userId: number, { asunto, mensaje }: { asunto: string; mensaje: string }): Promise<void> {
    const cuenta = await db.user.findUnique({
      where: { id: userId },
      select: { email: true, nombre: true, apellidos: true, hermanos: { where: { esTitular: true }, select: { numeroHermano: true }, take: 1 } },
    });
    if (!cuenta) throw new HttpError('No se ha podido enviar el mensaje. Inténtalo de nuevo más tarde.', 503);

    // La regla estricta del formulario público: una dirección que nodemailer
    // leería como otra o como dos no puede ir de Reply-To. Sin ella (o con la
    // cuenta de custodia, cuyo correo es relleno) el correo sale sin
    // Reply-To y lo dice.
    const responderA = !esCuentaDeCustodia(cuenta) && esEmailSeguroParaResponder(cuenta.email) ? cuenta.email : null;

    const enviado = await EmailService.enviarContactoDelArea({
      asunto, mensaje,
      nombre: `${cuenta.nombre} ${cuenta.apellidos}`.trim(),
      correo: cuenta.email,
      numeroHermano: cuenta.hermanos[0]?.numeroHermano ?? null,
      responderA,
    });
    if (!enviado) throw new HttpError('No se ha podido enviar el mensaje. Inténtalo de nuevo más tarde.', 503);
  }
}
