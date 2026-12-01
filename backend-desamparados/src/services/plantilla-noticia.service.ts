/**
 * Las plantillas de noticias que se eligen en cada pestaña de la ficha
 * (Web → Plantillas de noticias). Las tres de partida las siembra la
 * migración `plantillas_de_noticias`.
 */
import db from '../config/db.js';
import { NotFoundError } from '../utils/error.handle.js';
import { extractoPlano, sanearContenidoCms } from '../utils/sanear-html.js';
import { hashtagsGuardados } from '../domain/redes.js';
import type { DatosDePlantillaNoticia } from '../schemas/plantilla-noticia.schema.js';

type Fila = Awaited<ReturnType<typeof db.plantillaNoticia.findFirstOrThrow>>;

/** Como la lee el CMS: los hashtags ya como lista. */
function aPlantilla(fila: Fila) {
  return { ...fila, igHashtags: hashtagsGuardados(fila.igHashtags), xHashtags: hashtagsGuardados(fila.xHashtags) };
}

function aGuardar(datos: DatosDePlantillaNoticia) {
  return {
    ...datos,
    nombre: datos.nombre.trim(),
    etiqueta: datos.etiqueta.trim(),
    uso: datos.uso.trim(),
    webTitulo: datos.webTitulo.trim(),
    webExtracto: extractoPlano(datos.webExtracto),
    webContenido: sanearContenidoCms(datos.webContenido),
  };
}

export class PlantillaNoticiaService {
  static async listar() {
    const filas = await db.plantillaNoticia.findMany({ orderBy: [{ orden: 'asc' }, { id: 'asc' }] });
    return filas.map(aPlantilla);
  }

  /** Una nueva va al final del desplegable. */
  static async crear(datos: DatosDePlantillaNoticia) {
    const ultima = await db.plantillaNoticia.aggregate({ _max: { orden: true } });
    const fila = await db.plantillaNoticia.create({ data: { ...aGuardar(datos), orden: (ultima._max.orden ?? 0) + 1 } });
    return aPlantilla(fila);
  }

  static async actualizar(id: number, datos: DatosDePlantillaNoticia) {
    const existe = await db.plantillaNoticia.findUnique({ where: { id }, select: { id: true } });
    if (!existe) throw new NotFoundError('Plantilla no encontrada');
    return aPlantilla(await db.plantillaNoticia.update({ where: { id }, data: aGuardar(datos) }));
  }

  /** Las noticias escritas con ella no la nombran: borrarla no les toca nada. */
  static async eliminar(id: number) {
    const existe = await db.plantillaNoticia.findUnique({ where: { id }, select: { id: true } });
    if (!existe) throw new NotFoundError('Plantilla no encontrada');
    await db.plantillaNoticia.delete({ where: { id } });
  }
}
