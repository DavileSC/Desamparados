import db from '../config/db.js';
import { ACCIONES_AUDITORIA, AuditoriaService, type MetaDeAuditoria } from './auditoria.service.js';

/** La fila de `Configuracion`: «si» o «no». */
export const CLAVE_NUMERO_VISIBLE = 'numero_y_antiguedad_visibles';
const DESCRIPCION = 'Si el hermano ve su número y su antigüedad, y si aprobar un alta da número (CMS → Hermanos)';

/**
 * Apagado de partida, y también sin fila: los números que trae el censo de
 * la procesión no son los de Secretaría, y hasta que los ponga a mano el
 * hermano no debe ver uno que luego cambia.
 *
 * Se lee de la base en cada uso, sin copia en memoria: lo piden el perfil y
 * las aprobaciones, no cada visita a la web, y así las pruebas no arrastran
 * el valor de una a otra.
 */
export class NumeroVisibleService {
  static async leer(): Promise<boolean> {
    const fila = await db.configuracion.findUnique({ where: { key: CLAVE_NUMERO_VISIBLE }, select: { value: true } });
    return fila?.value === 'si';
  }

  static async guardar(visible: boolean, meta: MetaDeAuditoria): Promise<boolean> {
    const antes = await NumeroVisibleService.leer();
    const value = visible ? 'si' : 'no';
    await db.configuracion.upsert({
      where: { key: CLAVE_NUMERO_VISIBLE },
      update: { value },
      create: { key: CLAVE_NUMERO_VISIBLE, value, descripcion: DESCRIPCION },
    });
    if (antes !== visible) {
      await AuditoriaService.log(ACCIONES_AUDITORIA.CONFIG_UPDATE, meta, 'config', CLAVE_NUMERO_VISIBLE, { antes: { visible: antes }, despues: { visible } });
    }
    return visible;
  }
}

/**
 * Lo que el hermano recibe de una ficha suya: sin número ni puesto mientras
 * esté apagado. El puesto habitual es un dato del escalafón de Secretaría y,
 * como el número, hasta que ella lo da por bueno no debe verlo. La antigüedad
 * (`fechaAlta`) no se quita: la web la tiene tipada como siempre presente, y la
 * esconde la pantalla leyendo el mismo ajuste.
 */
export function sinNumeroNiPuestoSiOculto<T extends { numeroHermano: number | null }>(ficha: T, visible: boolean): T {
  if (visible) return ficha;
  // `puesto` solo se anula si la ficha lo trae: la de la procesión ya lo aparta.
  return { ...ficha, numeroHermano: null, ...('puesto' in ficha ? { puesto: null } : {}) };
}

/**
 * Lo mismo para los perfiles que acompañan a la sesión (login, 2FA, `/me`):
 * llevan el puesto pero no el número, por eso no pasan por la función de
 * arriba, que lo exige. Sin perfiles no se gasta la lectura del ajuste.
 */
export async function perfilesDeSesionSegunInterruptor<T extends { puesto: string | null }>(perfiles: T[]): Promise<T[]> {
  if (perfiles.length === 0 || (await NumeroVisibleService.leer())) return perfiles;
  return perfiles.map((p) => ({ ...p, puesto: null }));
}
