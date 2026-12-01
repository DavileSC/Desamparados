// Tipos de redes.mjs.

export declare const HASHTAG_VALIDO: RegExp
export declare const HASHTAGS_MAXIMOS: number
export declare const HASHTAGS_RECOMENDADOS_X: number
/** El hashtag limpio, con su #; '' si no queda nada. */
export declare function limpiarHashtag(texto: string): string
/** Los huecos de plantilla («[lugar]») que quedan en el texto. */
export declare function huecosEn(texto: string): string[]
/** «Quedan 2 huecos por rellenar: [qué] y [lugar].»; null si no queda ninguno. */
export declare function avisoDeHuecos(huecos: readonly string[]): string | null
