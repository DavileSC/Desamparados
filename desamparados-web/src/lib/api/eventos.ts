/** El canal en vivo del CMS (SSE): uno por pestaña, lo abre el marco del CMS. */
export const URL_EVENTOS_CMS = `${(import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '')}/cms/eventos`
