import db from '../config/db.js';
import { SIN_IMPORTES, type ImportesCuotaHermano } from '../domain/cuotas-de-hermano.js';
import { ACCIONES_AUDITORIA, AuditoriaService, type MetaDeAuditoria } from './auditoria.service.js';

/** La fila de `Configuracion`, en JSON: `{"mayorDe11": 30, "hasta11": 15}`. */
export const CLAVE_CUOTAS_DE_HERMANO = 'cuotas_de_hermano';
const DESCRIPCION = 'Importes de la cuota de hermano por edad el 1 de enero: mayor de 11 y 11 o menos (CMS → Tesorería)';

const importeValido = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/**
 * Sin fila, o con un valor que no se entiende, los dos vacíos: la mesa pide
 * escribir el importe antes que cobrar uno inventado. Se lee de la base en
 * cada uso, como el número visible: lo piden la ficha y las colas de la mesa.
 */
export class CuotasDeHermanoService {
  static async leer(): Promise<ImportesCuotaHermano> {
    const fila = await db.configuracion.findUnique({ where: { key: CLAVE_CUOTAS_DE_HERMANO }, select: { value: true } });
    if (!fila) return SIN_IMPORTES;
    try {
      const v = JSON.parse(fila.value) as Partial<Record<keyof ImportesCuotaHermano, unknown>>;
      return { mayorDe11: importeValido(v.mayorDe11) ? v.mayorDe11 : null, hasta11: importeValido(v.hasta11) ? v.hasta11 : null };
    } catch {
      return SIN_IMPORTES;
    }
  }

  static async guardar(importes: ImportesCuotaHermano, meta: MetaDeAuditoria): Promise<ImportesCuotaHermano> {
    const antes = await CuotasDeHermanoService.leer();
    const value = JSON.stringify(importes);
    await db.configuracion.upsert({
      where: { key: CLAVE_CUOTAS_DE_HERMANO },
      update: { value },
      create: { key: CLAVE_CUOTAS_DE_HERMANO, value, descripcion: DESCRIPCION },
    });
    if (antes.mayorDe11 !== importes.mayorDe11 || antes.hasta11 !== importes.hasta11) {
      await AuditoriaService.log(ACCIONES_AUDITORIA.CONFIG_UPDATE, meta, 'config', CLAVE_CUOTAS_DE_HERMANO, { antes: { ...antes }, despues: { ...importes } });
    }
    return importes;
  }
}
