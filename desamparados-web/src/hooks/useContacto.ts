import { useQuery } from '@tanstack/react-query'
import { coordenadasDeMapa } from '../../../shared/mapa-de-google.mjs'
import { CLAVE_CORPORACION, datosDeContacto, type DatosDeContacto } from '../lib/api/corporacion'

/**
 * Secretaría, la sede, las redes y el correo de los derechos, pedidos una vez
 * y compartidos por toda la web. Mientras llegan es `null`: quien los pinta
 * deja su hueco vacío antes que inventar un dato. Se piden al arrancar
 * (`App.tsx`), así que casi siempre están ya cuando se abre el pie o un texto
 * legal. Las pruebas los siembran en el QueryClient (`test/queryClient.ts`).
 */
export function useContacto(): DatosDeContacto | null {
  const { data } = useQuery({ queryKey: CLAVE_CORPORACION, queryFn: datosDeContacto, staleTime: 10 * 60_000 })
  return data ?? null
}

/** Lo que se busca en Google Maps para llegar: la sede con su calle y su localidad. */
const busquedaDe = ({ sede }: DatosDeContacto) => [sede.nombre, sede.calle, sede.localidad].filter(Boolean).join(', ')

/**
 * Abre Google Maps en otra pestaña: la ficha de la sede si el CMS tiene su
 * enlace (`sede.mapa`, ya validado como de Google Maps), y si no, la sede buscada.
 */
export const comoLlegar = (c: DatosDeContacto) =>
  c.sede.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(busquedaDe(c))}`

/**
 * El mapa del pie, incrustado (sin clave de la API de Google): centrado en las
 * coordenadas del enlace de la ficha si las trae, que es el punto exacto y no
 * depende de que Google adivine la búsqueda; si no, la sede buscada. El host
 * sigue siendo www.google.com, el de `frame-src` en nginx.
 */
export function mapaDeLaSede(c: DatosDeContacto) {
  const punto = coordenadasDeMapa(c.sede.mapa)
  const consulta = punto ? `${punto.lat},${punto.lng}&z=18` : encodeURIComponent(busquedaDe(c))
  return `https://www.google.com/maps?q=${consulta}&output=embed`
}

/** Canal para ejercer los derechos del RGPD: el suyo, o el de Secretaría. */
/**
 * El enlace para escribir por WhatsApp a ese teléfono, o null si no puede
 * tener WhatsApp: en España solo los móviles (empiezan por 6 o 7). Sin
 * prefijo se da por español.
 */
export function enlaceDeWhatsapp(telefono: string | null): string | null {
  const cifras = (telefono ?? '').replace(/^\+/, '00').replace(/\D/g, '').replace(/^00/, '')
  const nacional = cifras.length === 11 && cifras.startsWith('34') ? cifras.slice(2) : cifras
  return /^[67]\d{8}$/.test(nacional) ? `https://wa.me/34${nacional}` : null
}

export const emailDerechos = (c: DatosDeContacto) => c.privacidad.emailDerechos ?? c.secretaria.email ?? ''
