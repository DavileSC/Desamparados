import { useCallback, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAlCambiar, useCanalConectado } from '../../../app/canalCms'
import { ErrorDeApi } from '../../../lib/api/cliente'

/** Todo lo que la mesa lee cuelga de esta clave: un aviso de otro puesto la refresca entera. */
export const CLAVE_MESA = ['mesa'] as const

/**
 * Una clave nueva para una operación de la mesa. Con `getRandomValues` y no
 * `randomUUID`: la mesa puede abrirse por la red del salón (http y una IP),
 * donde el navegador no ofrece `randomUUID`.
 */
function nuevaClave(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * La clave de la operación que se está preparando. Se repite en cada
 * reintento (si la WiFi se corta después de cobrar, volver a pulsar no cobra
 * dos veces) y se renueva cuando la operación sale bien.
 */
export function useClaveDeOperacion() {
  const [clave, setClave] = useState(nuevaClave)
  const renovar = useCallback(() => setClave(nuevaClave()), [])
  return { clave, renovar }
}

/**
 * Si el fallo es de la red y no una respuesta del servidor: sin respuesta
 * (el cliente lo da como estado 0) o la de una pasarela que no llegó a él.
 */
const esFalloDeRed = (e: unknown) =>
  !(e instanceof ErrorDeApi) || e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504

/** El aviso de un fallo: si fue la red, se dice que no se perdió nada y que se puede repetir sin miedo. */
export function mensajeDeFallo(e: unknown, porDefecto: string) {
  if (esFalloDeRed(e)) return 'No hay conexión y no se ha guardado. Lo apuntado sigue aquí: vuelve a pulsar cuando vuelva la red (no se cobrará dos veces).'
  return e instanceof Error && e.message ? e.message : porDefecto
}

/**
 * El canal en vivo de la mesa: cada vez que otro puesto apunta, cobra, da la
 * ropa o toca una lista, se vuelve a leer lo que hay en pantalla. Usa el canal
 * común del CMS (una conexión por pestaña); las ráfagas y la recarga al
 * reconectar las resuelve él. Dice también si hay conexión: sin ella, la mesa
 * lo avisa para que nadie crea que ha guardado.
 */
export function useMesaEnVivo() {
  const queryClient = useQueryClient()
  const canalConectado = useCanalConectado()
  const [enLinea, setEnLinea] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))

  useAlCambiar('mesa', () => { void queryClient.invalidateQueries({ queryKey: CLAVE_MESA }) })

  useEffect(() => {
    const conRed = () => setEnLinea(true)
    const sinRed = () => setEnLinea(false)
    window.addEventListener('online', conRed)
    window.addEventListener('offline', sinRed)
    return () => {
      window.removeEventListener('online', conRed)
      window.removeEventListener('offline', sinRed)
    }
  }, [])

  return { conectado: canalConectado && enLinea }
}
