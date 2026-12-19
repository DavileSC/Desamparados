import { llamarApi } from './cliente'

export interface MensajeASecretaria {
  asunto: string
  mensaje: string
}

/** Quién escribe lo pone la sesión del servidor: aquí solo van el asunto y el mensaje. */
export function escribirASecretaria(datos: MensajeASecretaria) {
  return llamarApi<{ message: string }>('/hermanos/escribir-a-secretaria', { method: 'POST', json: datos })
}
