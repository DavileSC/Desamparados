// El enlace de la ficha de Google Maps de la sede (`sede.mapa`): qué se acepta
// y cómo se sacan las coordenadas. Sin dependencias de Node: lo usan el
// validador del fichero de la instalación, la API (el PUT del CMS) y la web
// (el pie, que incrusta el mapa por coordenadas).
//
// Solo se acepta Google Maps y por https: el enlace se pone tal cual en un
// «cómo llegar» y de él sale la dirección de un iframe, así que un host ajeno
// (o uno que solo lo parezca, «www.google.com.evil.com») no puede pasar.

export const MAX_ENLACE_DE_MAPA = 2000

// Google tiene un dominio por país: google.es, google.com, google.co.uk…
const GOOGLE = /^(?:www\.)?google\.(?:com?\.)?[a-z]{2,3}$/
const MAPS_GOOGLE = /^maps\.google\.(?:com?\.)?[a-z]{2,3}$/

/**
 * ¿Es un enlace https de Google Maps? Admite `google.<tld>` y
 * `www.google.<tld>` con ruta `/maps…`, `maps.google.<tld>`, `maps.app.goo.gl`
 * y `goo.gl/maps`.
 */
export function esEnlaceDeGoogleMaps(url) {
  if (typeof url !== 'string' || url.length > MAX_ENLACE_DE_MAPA) return false
  let u
  try { u = new URL(url) } catch { return false }
  if (u.protocol !== 'https:' || u.username || u.password) return false
  const host = u.hostname.toLowerCase()
  if (GOOGLE.test(host)) return u.pathname === '/maps' || u.pathname.startsWith('/maps/')
  if (MAPS_GOOGLE.test(host)) return true
  if (host === 'maps.app.goo.gl') return true
  return host === 'goo.gl' && (u.pathname === '/maps' || u.pathname.startsWith('/maps/'))
}

const enRango = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

/**
 * Latitud y longitud del enlace, o null si no las trae o están fuera de
 * rango. Primero `!3d<lat>!4d<lng>`, el punto exacto del sitio; si no, el
 * `@<lat>,<lng>` del centro de la vista, que es más impreciso. Un enlace corto
 * (maps.app.goo.gl) no las lleva.
 */
export function coordenadasDeMapa(url) {
  if (typeof url !== 'string') return null
  const numero = '(-?\\d{1,3}(?:\\.\\d+)?)'
  const sitio = url.match(new RegExp(`!3d${numero}!4d${numero}`))
  const vista = url.match(new RegExp(`@${numero},${numero}`))
  const par = sitio ?? vista
  if (!par) return null
  const lat = Number(par[1])
  const lng = Number(par[2])
  return enRango(lat, lng) ? { lat, lng } : null
}
