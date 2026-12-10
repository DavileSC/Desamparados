// Tipos de mapa-de-google.mjs.

export declare const MAX_ENLACE_DE_MAPA: number
/** ¿Es un enlace https de Google Maps (host de Google, no uno que lo imite)? */
export declare function esEnlaceDeGoogleMaps(url: string): boolean
/** Latitud y longitud del enlace (el sitio exacto, o si no el centro de la vista); null si no hay o no valen. */
export declare function coordenadasDeMapa(url: string | null | undefined): { lat: number; lng: number } | null
