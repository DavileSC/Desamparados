import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import db from '../config/db.js';
import { publicStorageDir } from '../middleware/upload.middleware.js';
import { ACCIONES_AUDITORIA, AuditoriaService, type MetaDeAuditoria } from './auditoria.service.js';
import { depurarEstado, WEB_ABIERTA, type EstadoDeLaWeb } from '../domain/web-abierta.js';

/** La fila de `Configuracion` donde se guarda, en JSON. */
const CLAVE = 'estado_de_la_web';
const DESCRIPCION = 'Si la web pública está abierta o enseña «Próximamente» (CMS → Sistema → Abrir la web)';

/**
 * La señal para nginx (docker/nginx/ubicaciones.conf): mientras exista, la web
 * se sirve con un 503 de «vuelve luego». Lo que se pinta lo sigue decidiendo
 * la web; el código es para los buscadores, que con un 503 conservan las
 * páginas que ya tenían y con «Próximamente» en un 200 las irían quitando.
 * En la carpeta que ya lee nginx (la de /instalacion.js), sin montar otra.
 */
export const marcaDeWebCerrada = () => path.join(publicStorageDir, 'instalacion', 'web-cerrada');

/**
 * Sin poder escribirla, la web sigue cerrada para las personas (lo decide la
 * web con la API) y solo los buscadores verían un 200: se avisa y se sigue.
 */
function marcarEnDisco(estado: EstadoDeLaWeb): void {
  const marca = marcaDeWebCerrada();
  try {
    if (estado.abierta) rmSync(marca, { force: true });
    else {
      mkdirSync(path.dirname(marca), { recursive: true });
      writeFileSync(marca, 'cerrada desde el CMS (Sistema → Abrir la web)\n');
    }
  } catch (error) {
    console.error(`[Web abierta] No se pudo ${estado.abierta ? 'quitar' : 'poner'} la señal de web cerrada para nginx: ${(error as Error).message}`);
  }
}

let enMemoria: EstadoDeLaWeb | null = null;
let cargando: Promise<EstadoDeLaWeb> | null = null;

/**
 * En memoria, como los nombres del menú: la web lo pregunta en cada visita y
 * cambia dos o tres veces en la vida de la instalación. Sin fila no se siembra
 * nada: abierta.
 */
export class WebAbiertaService {
  static async cargar(): Promise<EstadoDeLaWeb> {
    const fila = await db.configuracion.findUnique({ where: { key: CLAVE } });
    let estado = WEB_ABIERTA;
    if (fila) {
      try { estado = depurarEstado(JSON.parse(fila.value)); }
      catch {
        console.error(`[Web abierta] La fila ${CLAVE} no es un JSON válido: la web se da por abierta.`);
      }
    }
    enMemoria = estado;
    // Al arrancar se rehace: tras restaurar una copia o un volumen nuevo, la
    // señal tiene que decir lo mismo que la base.
    marcarEnDisco(estado);
    return estado;
  }

  static async leer(): Promise<EstadoDeLaWeb> {
    if (enMemoria) return enMemoria;
    cargando ??= WebAbiertaService.cargar().finally(() => { cargando = null; });
    return cargando;
  }

  /**
   * Se guarda entero, sin mezclar: la pantalla manda siempre los tres campos,
   * así que no hace falta la cola del menú.
   */
  static async guardar(estado: EstadoDeLaWeb, meta: MetaDeAuditoria): Promise<EstadoDeLaWeb> {
    const antes = await WebAbiertaService.leer();
    const value = JSON.stringify(estado);
    await db.configuracion.upsert({
      where: { key: CLAVE },
      update: { value },
      create: { key: CLAVE, value, descripcion: DESCRIPCION },
    });
    enMemoria = estado;
    marcarEnDisco(estado);
    // Abrir y cerrar son acciones distintas en la auditoría: es lo que se busca
    // después («¿quién la cerró?»); cambiar solo el texto cuenta como lo que ya estaba.
    const accion = estado.abierta ? ACCIONES_AUDITORIA.WEB_ABRIR : ACCIONES_AUDITORIA.WEB_CERRAR;
    await AuditoriaService.log(accion, meta, 'config', CLAVE, { antes, despues: estado });
    return estado;
  }

  /** Para las pruebas: que la próxima lectura vuelva a la base. */
  static olvidar(): void {
    enMemoria = null;
  }
}
