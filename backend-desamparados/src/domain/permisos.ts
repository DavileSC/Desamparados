import { Role } from '@prisma/client';
import catalogo from '../../../shared/secciones-del-cms.json' with { type: 'json' };

/**
 * Qué puede hacer cada persona del equipo en cada sección del CMS.
 *
 * Un cargo fijo entra por su lista de cargos, como siempre. Un rol creado desde
 * Accesos (role = PERSONALIZADO) lleva una lista de secciones y, dentro de
 * cada una, hace lo que haría su cargo titular: así lo que hoy es solo de
 * Administración o del Hermano Mayor sigue siéndolo, sin que cada ruta tenga
 * que saber nada de los roles creados más allá de la sección a la que pertenece.
 */

/** Clave de una entrada marcable del menú (shared/secciones-del-cms.json). */
export type SeccionCms = string;

interface EntradaCatalogo {
  clave: string;
  nombre: string;
  grupo: string;
  rutasWeb: string[];
  titulares: string[];
}

export const SECCIONES_CMS: readonly EntradaCatalogo[] = catalogo.secciones;

const porClave = new Map<string, EntradaCatalogo>(SECCIONES_CMS.map(s => [s.clave, s]));

export const esSeccionCms = (clave: unknown): clave is SeccionCms =>
  typeof clave === 'string' && porClave.has(clave);

/** Los cargos que, con una sección marcada, dan permiso: vacío si la clave no existe. */
export const titularesDe = (seccion: SeccionCms): Role[] =>
  (porClave.get(seccion)?.titulares ?? []) as Role[];

/** Lo que `puede` necesita saber de quien pregunta: la sesión del CMS ya lo lleva. */
export interface SujetoDePermiso {
  role: string;
  secciones?: readonly string[] | null;
}

/**
 * ¿Puede esta persona hacer lo que hacen los `cargos`, en esta o estas secciones?
 *
 * - Cargo fijo: está en la lista (las secciones no cuentan).
 * - Rol creado: tiene alguna de las secciones pedidas y uno de los titulares
 *   de esa sección está en `cargos`. Con varias secciones basta una (las
 *   lecturas que usan dos pantallas), pero cada una se mira con sus propios titulares.
 * - Una clave que no está en el catálogo no da nada (un rol que conservara una
 *   clave retirada no gana permisos por eso).
 */
export function puede(
  sujeto: SujetoDePermiso | string | null | undefined,
  cargos: readonly Role[],
  seccion: SeccionCms | readonly SeccionCms[]
): boolean {
  if (!sujeto) return false;
  // Un cargo suelto (sin sesión) solo puede ser un cargo fijo: un rol creado
  // sin sus secciones no tiene de dónde sacar permisos.
  if (typeof sujeto === 'string') return sujeto !== Role.PERSONALIZADO && cargos.includes(sujeto as Role);
  if (sujeto.role !== Role.PERSONALIZADO) return cargos.includes(sujeto.role as Role);
  const tiene = sujeto.secciones ?? [];
  const pedidas = typeof seccion === 'string' ? [seccion] : seccion;
  return pedidas.some(
    s => tiene.includes(s) && titularesDe(s).some(t => cargos.includes(t))
  );
}

/** El rol creado tal como viaja en la sesión: solo claves que el catálogo conoce. */
export function rolDeSesion(
  rol: { id: number; nombre: string; secciones: unknown } | null | undefined
): { id: number; nombre: string; secciones: string[] } | null {
  if (!rol) return null;
  const guardadas = Array.isArray(rol.secciones) ? rol.secciones : [];
  return { id: rol.id, nombre: rol.nombre, secciones: guardadas.filter(esSeccionCms) };
}
