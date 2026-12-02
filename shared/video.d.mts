// Tipos de video.mjs.

/** La dirección de incrustación ya normalizada (youtube-nocookie o player.vimeo). */
export declare const VIDEO_INCRUSTADO: RegExp
/** La dirección de incrustación sin cookies, o null si no es de YouTube ni de Vimeo. */
export declare function normalizarVideo(url: string): string | null
/** «YouTube» o «Vimeo»; null si no es de ninguno. */
export declare function sitioDelVideo(url: string): 'YouTube' | 'Vimeo' | null
