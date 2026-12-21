import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import paginasPublicas from '../../../shared/paginas-publicas.json' with { type: 'json' };
import db from '../config/db.js';
import { diaMadrid } from '../domain/fecha-salida.js';
import {
  NOMBRES_DE_RUTAS_FIJAS,
  diasDelRango,
  hitosDelAnio,
  rangoDelPeriodo,
  type PeriodoDeVisitas,
} from '../domain/periodos-de-visitas.js';
import { RUTA_DE_OTRAS, resumirLineas, type ResumenDeUnDia } from '../domain/resumen-de-visitas.js';
import { transactionWithRetry } from '../utils/transaction-retry.js';
import { ModulosService } from './modulos.service.js';

/**
 * Las visitas de la web pública, de dos maneras:
 *
 * - El informe de GoAccess: lo escribe cada hora un timer del servidor
 *   (docker/servidor/estadisticas.sh) en `estadisticas/`, y la API solo lo
 *   enseña, con sesión de Administración. Es el informe técnico.
 * - El resumen para la Junta: la API lee ella misma el registro de nginx
 *   (montado en solo lectura) cada hora y guarda en la base cuentas por día.
 *   GoAccess suma todo el histórico y no se deja filtrar por semana.
 */
export const RUTA_DEL_INFORME = path.resolve(process.cwd(), 'estadisticas', 'informe.html');
/** Donde nginx deja `visitas.log` (y el `.1` de la semana anterior, sin comprimir por `delaycompress`). */
export const CARPETA_DEL_REGISTRO = path.resolve(process.cwd(), 'registros', 'visitas');

export interface EstadoDelInforme {
  hay: boolean;
  /** Cuándo lo escribió GoAccess por última vez. */
  actualizado: string | null;
}

export interface ResumenDeVisitas {
  actualizado: string | null;
  periodo: PeriodoDeVisitas;
  anio: number;
  aniosConDatos: number[];
  personas: number;
  personasAntes: number | null;
  paginas: number;
  diaConMas: { fecha: string; personas: number } | null;
  movil: number;
  origenes: { nombre: string; personas: number }[];
  loMasVisto: { nombre: string; ruta: string; personas: number }[];
  dias: { fecha: string; personas: number }[];
  meses: { mes: number; personas: number; paginas: number; hito: string | null }[];
}

const COMO_FECHA = (dia: string) => new Date(`${dia}T00:00:00Z`);
const COMO_DIA = (fecha: Date) => fecha.toISOString().slice(0, 10);
const LO_MAS_VISTO = 7;

export class EstadisticasDeVisitasService {
  /** Si hay informe y de cuándo: sin él, la pantalla explica qué falta en el servidor. */
  static async estado(): Promise<EstadoDelInforme> {
    try {
      const datos = await stat(RUTA_DEL_INFORME);
      return { hay: datos.isFile(), actualizado: datos.isFile() ? datos.mtime.toISOString() : null };
    } catch {
      return { hay: false, actualizado: null };
    }
  }

  // --- Lectura del registro ---

  /** Las líneas de `visitas.log.1` y `visitas.log`, de la más antigua a la más nueva. */
  private static async lineasDelRegistro(carpeta: string): Promise<string[]> {
    const lineas: string[] = [];
    for (const fichero of ['visitas.log.1', 'visitas.log']) {
      try {
        lineas.push(...(await readFile(path.join(carpeta, fichero), 'utf8')).split('\n'));
      } catch { /* sin fichero (primer día, o aún sin rotar): no hay nada que leer */ }
    }
    return lineas;
  }

  /**
   * Rehace desde cero las filas de cada día que aparece en el registro, así
   * releer no cuenta dos veces. Un día que ya tiene más páginas guardadas que
   * las leídas ahora no se toca: los ficheros ya no lo tienen entero (rotó el
   * registro) y lo guardado es lo bueno. Devuelve los días reescritos.
   */
  static async actualizarDesdeElRegistro(carpeta = CARPETA_DEL_REGISTRO, ahora = new Date()): Promise<number> {
    const dias = resumirLineas(await this.lineasDelRegistro(carpeta));
    let reescritos = 0;
    for (const dia of dias) {
      const guardado = await db.visitasDelDia.findUnique({ where: { fecha: COMO_FECHA(dia.dia) }, select: { paginas: true } });
      if (guardado && guardado.paginas > dia.paginas) continue;
      await this.guardarDia(dia, ahora);
      reescritos++;
    }
    return reescritos;
  }

  private static async guardarDia(dia: ResumenDeUnDia, ahora: Date): Promise<void> {
    const fecha = COMO_FECHA(dia.dia);
    await transactionWithRetry(async (tx) => {
      await tx.visitasDeRuta.deleteMany({ where: { fecha } });
      await tx.visitasDeOrigen.deleteMany({ where: { fecha } });
      await tx.visitasDelDia.deleteMany({ where: { fecha } });
      await tx.visitasDelDia.create({ data: { fecha, personas: dia.personas, paginas: dia.paginas, personasMovil: dia.personasMovil, actualizadoEl: ahora } });
      if (dia.rutas.length) await tx.visitasDeRuta.createMany({ data: dia.rutas.map((r) => ({ fecha, ...r })) });
      if (dia.origenes.length) await tx.visitasDeOrigen.createMany({ data: dia.origenes.map((o) => ({ fecha, ...o })) });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  // --- El resumen ---

  /** Cómo se llama cada ruta para quien lee: el título de su página, de su noticia, o la ruta tal cual. */
  private static async nombresDeRutas(rutas: string[]): Promise<Map<string, string>> {
    const nombres = new Map<string, string>();
    const porRuta = new Map(paginasPublicas.paginas.map((p) => [p.ruta, p]));
    const titulos = new Map((await db.contenidoPagina.findMany({
      where: { slug: { in: paginasPublicas.paginas.map((p) => p.slug) } },
      select: { slug: true, datos: true },
    })).map((f) => [f.slug, (f.datos as { cabecera?: { titulo?: unknown } } | null)?.cabecera?.titulo]));
    const slugsDeNoticia = rutas.filter((r) => /^\/noticias\/[^/]+$/.test(r)).map((r) => r.slice('/noticias/'.length));
    const noticias = new Map((slugsDeNoticia.length
      ? await db.noticia.findMany({ where: { slug: { in: slugsDeNoticia } }, select: { slug: true, titulo: true } })
      : []).map((n) => [n.slug, n.titulo]));

    for (const ruta of rutas) {
      const pagina = porRuta.get(ruta);
      const titulo = pagina ? titulos.get(pagina.slug) : undefined;
      nombres.set(
        ruta,
        NOMBRES_DE_RUTAS_FIJAS[ruta]
          ?? (pagina ? (typeof titulo === 'string' && titulo.trim() ? titulo.trim() : pagina.nombre) : null)
          ?? noticias.get(ruta.slice('/noticias/'.length))
          ?? ruta,
      );
    }
    return nombres;
  }

  static async resumen(periodo: PeriodoDeVisitas, anioPedido?: number, ahora = new Date()): Promise<ResumenDeVisitas> {
    const hoy = diaMadrid(ahora);
    const anio = periodo === 'anio' ? (anioPedido ?? Number(hoy.slice(0, 4))) : Number(hoy.slice(0, 4));
    const rango = rangoDelPeriodo(periodo, hoy, anio);
    const entre = { gte: COMO_FECHA(rango.desde), lte: COMO_FECHA(rango.hasta) };

    const [filas, rutas, origenes, antes, ultima, todas] = await Promise.all([
      db.visitasDelDia.findMany({ where: { fecha: entre }, orderBy: { fecha: 'asc' } }),
      db.visitasDeRuta.groupBy({
        // «Otras direcciones» no es una página: no compite en lo más visto.
        by: ['ruta'], where: { fecha: entre, ruta: { not: RUTA_DE_OTRAS } }, _sum: { personas: true },
        orderBy: [{ _sum: { personas: 'desc' } }, { ruta: 'asc' }], take: LO_MAS_VISTO,
      }),
      db.visitasDeOrigen.groupBy({
        by: ['origen'], where: { fecha: entre }, _sum: { personas: true },
        orderBy: [{ _sum: { personas: 'desc' } }, { origen: 'asc' }],
      }),
      rango.antes
        ? db.visitasDelDia.aggregate({ where: { fecha: { gte: COMO_FECHA(rango.antes.desde), lte: COMO_FECHA(rango.antes.hasta) } }, _sum: { personas: true }, _count: true })
        : null,
      db.visitasDelDia.aggregate({ _max: { actualizadoEl: true } }),
      db.visitasDelDia.findMany({ select: { fecha: true } }),
    ]);

    const personas = filas.reduce((s, f) => s + f.personas, 0);
    const movil = filas.reduce((s, f) => s + f.personasMovil, 0);
    const fuerte = filas.reduce<(typeof filas)[number] | null>((m, f) => (!m || f.personas > m.personas ? f : m), null);
    const nombres = await this.nombresDeRutas(rutas.map((r) => r.ruta));

    const aniosConDatos = [...new Set(todas.map((f) => f.fecha.getUTCFullYear()))].sort((a, b) => a - b);

    let meses: ResumenDeVisitas['meses'] = [];
    if (periodo === 'anio') {
      const base = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, personas: 0, paginas: 0 }));
      const diaFuerte = new Map<number, { dia: string; personas: number }>();
      for (const f of filas) {
        const mes = f.fecha.getUTCMonth() + 1;
        base[mes - 1].personas += f.personas;
        base[mes - 1].paginas += f.paginas;
        const actual = diaFuerte.get(mes);
        if (!actual || f.personas > actual.personas) diaFuerte.set(mes, { dia: COMO_DIA(f.fecha), personas: f.personas });
      }
      // Un día de margen a cada lado: el día de Madrid de un acto de madrugada cae en el anterior en UTC.
      const actos = (await db.evento.findMany({
        where: { startDate: { gte: COMO_FECHA(`${anio - 1}-12-31`), lt: COMO_FECHA(`${anio + 1}-01-02`) } },
        orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
        select: { title: true, startDate: true },
      })).map((e) => ({ dia: diaMadrid(e.startDate), titulo: e.title })).filter((a) => a.dia.startsWith(`${anio}-`));
      const hitos = hitosDelAnio(base, (mes) => diaFuerte.get(mes)?.dia ?? null, actos);
      meses = base.map((m) => ({ ...m, hito: hitos.get(m.mes) ?? null }));
    }

    const porDia = new Map(filas.map((f) => [COMO_DIA(f.fecha), f.personas]));
    return {
      actualizado: ultima._max.actualizadoEl?.toISOString() ?? null,
      periodo,
      anio,
      aniosConDatos,
      personas,
      personasAntes: antes && antes._count > 0 ? (antes._sum.personas ?? 0) : null,
      paginas: filas.reduce((s, f) => s + f.paginas, 0),
      diaConMas: fuerte && fuerte.personas > 0 ? { fecha: COMO_DIA(fuerte.fecha), personas: fuerte.personas } : null,
      movil: personas > 0 ? movil / personas : 0,
      origenes: origenes.map((o) => ({ nombre: o.origen, personas: o._sum.personas ?? 0 })),
      loMasVisto: rutas.map((r) => ({ nombre: nombres.get(r.ruta) ?? r.ruta, ruta: r.ruta, personas: r._sum.personas ?? 0 })),
      dias: periodo === 'anio' ? [] : diasDelRango(rango.desde, rango.hasta).map((fecha) => ({ fecha, personas: porDia.get(fecha) ?? 0 })),
      meses,
    };
  }
}

/**
 * Al arrancar el servidor y luego cada hora, si el módulo está encendido,
 * pone al día el resumen desde el registro de nginx. Un fallo se apunta y la
 * siguiente vuelta lo reintenta.
 */
export function arrancarEstadisticasDeVisitas(): void {
  const vuelta = async () => {
    if (!(await ModulosService.activo('estadisticas-de-visitas'))) return;
    await EstadisticasDeVisitasService.actualizarDesdeElRegistro();
  };
  const lanzar = () => { vuelta().catch((error) => console.error('❌ [Estadísticas de visitas] No se ha podido leer el registro:', error)); };
  lanzar();
  setInterval(lanzar, 60 * 60 * 1000).unref();
}
