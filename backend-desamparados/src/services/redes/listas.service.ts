/**
 * Los hashtags y los emojis del Grupo que la ficha de la noticia ofrece en
 * fichas. Viven en `Configuracion` como listas JSON, igual que otras del CMS.
 *
 * Empiezan vacías: los de cada corporación no van en el código. Se llenan con
 * «Guardarlo para otras veces» al añadir un hashtag en la ficha, o en
 * Web → Plantillas de noticias, que deja también quitarlos y ordenarlos.
 */
import db from '../../config/db.js';
import { HASHTAG_VALIDO } from '../../domain/redes.js';

export const CLAVE_HASHTAGS = 'redes_hashtags';
export const CLAVE_EMOJIS = 'redes_emojis';

/** Más no caben en la fila de fichas sin que se convierta en una pared. */
export const HASHTAGS_DEL_GRUPO_MAXIMOS = 60;
/** La fila rápida del selector: con más, deja de ser rápida. */
export const EMOJIS_FRECUENTES_MAXIMOS = 40;

export interface ListasDeRedes {
  hashtags: string[]
  emojis: string[]
}

/** Una lista guardada; lo que no sea una lista de cadenas que valgan se descarta. */
async function leerLista(clave: string, vale: (valor: string) => boolean): Promise<string[]> {
  const fila = await db.configuracion.findUnique({ where: { key: clave }, select: { value: true } });
  if (!fila) return [];
  try {
    const lista: unknown = JSON.parse(fila.value);
    return Array.isArray(lista) ? lista.filter((v): v is string => typeof v === 'string' && vale(v)) : [];
  } catch {
    return [];
  }
}

// Un emoji es un grafema corto; esto solo aparta lo que claramente no lo es.
export const esEmoji = (valor: string) => valor.length > 0 && valor.length <= 16 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(valor);

export class ListasDeRedesService {
  static async listas(): Promise<ListasDeRedes> {
    const [hashtags, emojis] = await Promise.all([
      leerLista(CLAVE_HASHTAGS, (h) => HASHTAG_VALIDO.test(h)),
      leerLista(CLAVE_EMOJIS, esEmoji),
    ]);
    return { hashtags, emojis };
  }

  /**
   * Las dos listas enteras, como quedan en la pantalla de gestión. Los
   * repetidos (los hashtags sin mirar mayúsculas) se quedan en el primero.
   */
  static async guardarListas({ hashtags, emojis }: ListasDeRedes): Promise<ListasDeRedes> {
    const sinRepetir = (lista: string[], clave: (v: string) => string) =>
      lista.filter((v, i) => lista.findIndex((o) => clave(o) === clave(v)) === i);
    const filas = [
      { key: CLAVE_HASHTAGS, value: JSON.stringify(sinRepetir(hashtags, (h) => h.toLowerCase())), descripcion: 'Los hashtags que ofrece la ficha de la noticia' },
      { key: CLAVE_EMOJIS, value: JSON.stringify(sinRepetir(emojis, (e) => e)), descripcion: 'Los emojis de la fila rápida de la ficha de la noticia' },
    ];
    await db.$transaction(filas.map(({ key, value, descripcion }) =>
      db.configuracion.upsert({ where: { key }, create: { key, value, descripcion }, update: { value } })));
    return ListasDeRedesService.listas();
  }

  /**
   * Añade un hashtag a los del Grupo, al final. Uno que ya está (sin mirar
   * mayúsculas: en Instagram #SemanaSanta y #semanasanta son el mismo) no se
   * repite.
   */
  static async guardarHashtag(hashtag: string): Promise<ListasDeRedes> {
    const actuales = await leerLista(CLAVE_HASHTAGS, (h) => HASHTAG_VALIDO.test(h));
    const ya = actuales.some((h) => h.toLowerCase() === hashtag.toLowerCase());
    if (!ya && actuales.length < HASHTAGS_DEL_GRUPO_MAXIMOS) {
      const value = JSON.stringify([...actuales, hashtag]);
      await db.configuracion.upsert({
        where: { key: CLAVE_HASHTAGS },
        create: { key: CLAVE_HASHTAGS, value, descripcion: 'Los hashtags que ofrece la ficha de la noticia' },
        update: { value },
      });
    }
    return ListasDeRedesService.listas();
  }
}
