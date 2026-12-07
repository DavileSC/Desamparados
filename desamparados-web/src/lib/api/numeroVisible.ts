import { llamarApi } from './cliente'

/** Si el hermano ve su número y su antigüedad. Sin sesión: no es el número de nadie. */
export const numeroVisible = () => llamarApi<{ visible: boolean }>('/numero-visible', { auth: false })

/** CMS → Hermanos: lo cambia quien lleva el censo. */
export const guardarNumeroVisible = (visible: boolean) =>
  llamarApi<{ visible: boolean }>('/cms/numero-visible', { method: 'PUT', json: { visible } })
