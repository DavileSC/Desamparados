// Tipos de x.mjs.

export declare const LARGO_MAXIMO_X: number
export declare const LARGO_DE_UN_ENLACE: number
/** Lo que mide el texto contado como lo cuenta X. */
export declare function largoEnX(texto: string): number
/** Lo que X rechazaría del texto; null si vale. */
export declare function problemaDelTextoX(texto: string): string | null
/** El post que se manda: texto, hashtags en una línea y la dirección de la noticia. */
export declare function textoDeX(post: { texto: string; hashtags: readonly string[]; direccion: string }): string
