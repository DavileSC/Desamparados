import { type } from 'arktype';
import { textoRequerido } from '../config/common';
import { boundedText, message } from './contacto.schema';

// Solo asunto y mensaje: quién escribe lo dice la sesión, no el cuerpo. Un
// `email` o un `nombre` que se cuele en el cuerpo se descarta (`validate`
// borra las claves no declaradas), así que no puede acabar en el Reply-To.
export const contactoAreaSchema = type({
  body: {
    asunto: boundedText.and(textoRequerido),
    mensaje: message,
  },
});
