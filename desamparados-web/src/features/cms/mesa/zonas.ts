export type Zona = 'inscripcion' | 'tunicas' | 'listado' | 'devolucion'

/** Quién ve la mesa entera: los que cobran. */
const MESA_COMPLETA = ['ADMIN', 'SECRETARIA', 'TESORERIA', 'ALBACERIA']

/**
 * Cada zona con su color (20-10-2026): de un vistazo se sabe en cuál está el
 * ordenador. Todos llevan letra blanca encima con contraste de sobra.
 * El orden es el del reparto: Inscripción (apuntar y cobrar) y Túnicas;
 * después, el listado y la devolución.
 */
export const ZONAS: { valor: Zona; etiqueta: string; color: string; roles: readonly string[]; soloConRopa?: boolean }[] = [
  { valor: 'inscripcion', etiqueta: 'Inscripción', color: '#1d6f6a', roles: MESA_COMPLETA },
  { valor: 'tunicas', etiqueta: 'Túnicas', color: '#8c2433', roles: MESA_COMPLETA },
  { valor: 'listado', etiqueta: 'Listado', color: '#5d5862', roles: MESA_COMPLETA },
  { valor: 'devolucion', etiqueta: 'Devolución', color: '#6b4fa8', roles: MESA_COMPLETA, soloConRopa: true },
]

/** Las pestañas que ve este cargo en esta salida, en orden: el Alt+número cuenta sobre ellas. */
export const zonasVisibles = (role: string, conRopa: boolean) =>
  ZONAS.filter((z) => z.roles.includes(role) && (conRopa || !z.soloConRopa))
