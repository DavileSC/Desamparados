import db from '../config/db.js';
import { borrarSubidasHuerfanas, subidasEnTexto } from '../utils/ficheros-publicos.js';

interface Punto { x: number; y: number }

/** Una pantalla sin punto se ve como siempre: por eso todas son opcionales. */
export interface EncuadresPortada { pc?: Punto; tableta?: Punto; movil?: Punto }

interface ImagenPortadaEntrada {
  url: string;
  descripcion?: string;
  encuadres?: EncuadresPortada;
}

type FilaEncuadres = Record<`encuadre${'Pc' | 'Tableta' | 'Movil'}${'X' | 'Y'}`, number | null>;

const PANTALLAS = [['pc', 'Pc'], ['tableta', 'Tableta'], ['movil', 'Movil']] as const;

/** De las seis columnas a `{ pc?, tableta?, movil? }`: solo las pantallas ajustadas. */
function encuadresDeFila(fila: FilaEncuadres): EncuadresPortada {
  const encuadres: EncuadresPortada = {};
  for (const [clave, columna] of PANTALLAS) {
    const x = fila[`encuadre${columna}X`], y = fila[`encuadre${columna}Y`];
    if (x !== null && y !== null) encuadres[clave] = { x, y };
  }
  return encuadres;
}

function filaDeEncuadres(encuadres: EncuadresPortada = {}): FilaEncuadres {
  const fila = {} as FilaEncuadres;
  for (const [clave, columna] of PANTALLAS) {
    fila[`encuadre${columna}X`] = encuadres[clave]?.x ?? null;
    fila[`encuadre${columna}Y`] = encuadres[clave]?.y ?? null;
  }
  return fila;
}

export class PortadaService {
  /** Las fotos de la cabecera, en el orden en que rotan. */
  static async listarImagenes() {
    const filas = await db.imagenPortada.findMany({
      orderBy: { orden: 'asc' },
      select: {
        id: true, url: true, descripcion: true, orden: true,
        encuadrePcX: true, encuadrePcY: true, encuadreTabletaX: true, encuadreTabletaY: true, encuadreMovilX: true, encuadreMovilY: true,
      },
    });
    return filas.map(({ id, url, descripcion, orden, ...columnas }) => ({ id, url, descripcion, orden, encuadres: encuadresDeFila(columnas) }));
  }

  /**
   * Sustituye la lista entera: la posición en el array es el orden en la
   * portada. Va en una transacción para que un fallo a mitad no deje la
   * cabecera sin fotos.
   */
  static async guardarImagenes(imagenes: ImagenPortadaEntrada[]) {
    const anteriores = await db.imagenPortada.findMany({ select: { url: true } });
    await db.$transaction([
      db.imagenPortada.deleteMany(),
      db.imagenPortada.createMany({
        data: imagenes.map((imagen, orden) => ({
          url: imagen.url,
          descripcion: imagen.descripcion?.trim() || null,
          ...filaDeEncuadres(imagen.encuadres),
          orden,
        })),
      }),
    ]);
    // Las fotos que salen de la lista se borran del disco si ninguna noticia,
    // publicación o página las usa. Solo las subidas del CMS: las del seed
    // (`/storage/public/portada/…`) y las estáticas (`/images/…`) no casan con
    // el filtro de utils/ficheros-publicos.ts y se quedan.
    await borrarSubidasHuerfanas(subidasEnTexto(...anteriores.map((i) => i.url)), {
      conservar: subidasEnTexto(...imagenes.map((i) => i.url)),
    });
    return this.listarImagenes();
  }
}
