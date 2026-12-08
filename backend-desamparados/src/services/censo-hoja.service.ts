/**
 * El censo en Excel o CSV: exportarlo (para la Junta, para una copia fuera del
 * programa) e importarlo (el censo de siempre de una corporación que empieza a
 * usar el programa).
 *
 * Importar es de dos pasos, como el extracto del banco: la vista previa dice
 * qué filas entran y por qué no entran las otras, sin tocar nada, y «importar»
 * vuelve a leer el mismo fichero y crea las fichas. Una persona que ya está en
 * el censo (por DNI o, sin él, por nombre, apellidos y nacimiento) no se
 * vuelve a crear: importar dos veces el mismo fichero no duplica a nadie.
 *
 * Quien ya está en la base no entra, y se dice aparte: por DNI (de una ficha o
 * de una cuenta), por ser la misma persona (nombre, apellidos y nacimiento) o
 * porque su correo ya es el de una cuenta. Lo que se puede corregir sin
 * perder a nadie (un DNI mal escrito, un correo roto, un puesto que no está
 * en el catálogo) entra con un aviso.
 *
 * Las cuentas: cada correo da una cuenta, sin contraseña, a su titular (el
 * marcado en la hoja; si no, el que sale en el correo; si no, el adulto de
 * más edad; si no, el primero), tenga DNI o no: entra por la invitación del
 * primer acceso, que le pide revisar su ficha y, si falta, poner su DNI.
 * Quien comparte ese correo (los hijos que el censo apuntaba con el correo de
 * su padre o su madre) cuelga de esa cuenta. El resto (sin correo, o de baja
 * cuando el titular está en alta) queda bajo una cuenta de custodia que nadie
 * usa para entrar; Secretaría le da cuenta propia con «emancipar» cuando la
 * pida.
 *
 * Con el número de hermano oculto (ver `NumeroVisibleService`) no se numera a
 * nadie: los números del censo no son los de Secretaría y los pondrá ella.
 */
import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { MetodoPago, Prisma, Role } from '@prisma/client';
import db from '../config/db';
import { HttpError } from '../utils/error.handle';
import { revisarZip } from '../utils/zip-acotado.js';
import { encrypt } from '../utils/bcrypt.handle.js';
import { AuditoriaService, ACCIONES_AUDITORIA, MetaDeAuditoria } from './auditoria.service.js';
import { diaDeHoy, diaDe, instanteDeDia, aniosCumplidos } from '../domain/fechas-hermano.js';
import {
  COLUMNAS_EXPORTACION, clavePersona, detectarColumnas, escribirCsv, leerCsv, leerFila, normalizarTitulo, quitarRepetidas, texto, tituloDe,
  type ClaveColumna, type FichaImportada,
} from '../domain/censo-hoja.js';
import { puestoDeLaLista } from '../domain/salidas.js';
import { NumeroVisibleService } from './numero-visible.service.js';
import { textoDeFichero } from '../middleware/upload.middleware.js';
import { CUENTA_CENSO_IMPORTADO } from '../domain/cuenta-de-custodia.js';

/** La cuenta de custodia de las fichas importadas sin cuenta propia (ver domain/cuenta-de-custodia.ts). */
export { CUENTA_CENSO_IMPORTADO };

/** Un tope razonable: el censo más grande de una corporación cabe de sobra. */
const MAX_FILAS = 5000;

/**
 * Lo que puede ocupar el Excel ya descomprimido. Un censo de 5000 filas no
 * llega ni a 5 MB; por encima solo cabe una bomba zip.
 */
const MAX_BYTES_XLSX_DESCOMPRIMIDO = 50 * 1024 * 1024;

type Celda = unknown;

/** Lo que haya en una celda de Excel, como valor simple: texto, número o fecha. */
function valorExcel(v: ExcelJS.CellValue): Celda {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v !== 'object') return v;
  if ('richText' in v) return v.richText.map((t) => t.text).join('');
  if ('text' in v) return v.text;
  if ('result' in v) return v.result instanceof Date || typeof v.result !== 'object' ? v.result : null;
  return null;
}

/** El fichero subido a filas de celdas: Excel (.xlsx) si es un zip, si no CSV. */
async function leerHoja(buffer: Buffer): Promise<Celda[][]> {
  const esXlsx = buffer.subarray(0, 2).toString('latin1') === 'PK';
  if (!esXlsx) return leerCsv(textoDeFichero(buffer));
  // Antes de dárselo a ExcelJS, que lo descomprime entero en memoria.
  const veredicto = revisarZip(buffer, MAX_BYTES_XLSX_DESCOMPRIMIDO);
  if (veredicto === 'grande') throw new HttpError('El Excel es demasiado grande una vez abierto: pártelo en varios o guárdalo como CSV.', 413);
  if (veredicto === 'roto') throw new HttpError('El fichero no se puede abrir: guárdalo como Excel (.xlsx) o como CSV.');
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new HttpError('El fichero no se puede abrir: guárdalo como Excel (.xlsx) o como CSV.');
  }
  const hoja = libro.worksheets[0];
  if (!hoja) throw new HttpError('El Excel no tiene ninguna hoja.');
  const filas: Celda[][] = [];
  hoja.eachRow({ includeEmpty: false }, (fila) => {
    const valores = (fila.values as ExcelJS.CellValue[]).slice(1).map(valorExcel);
    if (valores.some((v) => texto(v) !== '')) filas.push(valores);
  });
  return filas;
}

export type PorQueTitular = 'marcado' | 'correo' | 'mayor' | 'primero';

/** Quien lleva la cuenta de un correo compartido y por qué. */
function elegirTitular(grupo: FichaImportada[], hoy: string): { titular: FichaImportada; porque: PorQueTitular } {
  // Primero entre los que están en alta: de una cuenta de baja no cuelga nadie.
  const alta = grupo.filter((f) => !f.fechaBaja);
  const candidatos = alta.length ? alta : grupo;

  const marcados = candidatos.filter((f) => f.titular);
  if (marcados.length) return { titular: marcados[0], porque: 'marcado' };

  // «anagil@…» → ana + gil. Sin puntos, guiones, guiones bajos ni cifras: lo
  // que la gente añade al correo para que no esté cogido.
  const local = normalizarTitulo(grupo[0].email!.split('@')[0]).replace(/\d/g, '').replace(/ /g, '');
  const sale = (palabra: string) => { const p = palabra.replace(/ /g, ''); return p.length >= 2 && local.includes(p); };
  const primera = (t: string) => normalizarTitulo(t).split(' ')[0] ?? '';
  const delCorreo = candidatos.filter((f) => (sale(normalizarTitulo(f.nombre)) || sale(primera(f.nombre))) && (sale(normalizarTitulo(f.primerApellido)) || sale(primera(f.primerApellido))));
  if (delCorreo.length === 1) return { titular: delCorreo[0], porque: 'correo' };

  const adultos = candidatos
    .filter((f) => aniosCumplidos(instanteDeDia(f.fechaNacimiento, 'fechaNacimiento'), hoy) >= 18)
    .sort((a, b) => a.fechaNacimiento.localeCompare(b.fechaNacimiento) || a.fila - b.fila);
  if (adultos.length) return { titular: adultos[0], porque: 'mayor' };

  return { titular: candidatos[0], porque: 'primero' };
}

/** La salida que encabeza la procesión: la misma regla que `salidaPrincipal` (la primera con ropa o, si no, la primera). */
async function catalogoDeLaSalidaPrincipal(): Promise<unknown> {
  const salidas = await db.salida.findMany({ where: { activa: true }, orderBy: [{ orden: 'asc' }, { id: 'asc' }], select: { conRopa: true, puestos: true } });
  return (salidas.find((s) => s.conRopa) ?? salidas[0])?.puestos ?? null;
}

async function analizar(buffer: Buffer) {
  const hoy = diaDeHoy();
  const filas = await leerHoja(buffer);
  if (filas.length < 2) throw new HttpError('El fichero está vacío: hace falta una fila de títulos y al menos una persona.');
  if (filas.length - 1 > MAX_FILAS) throw new HttpError(`El fichero tiene más de ${MAX_FILAS} filas: pártelo en varios.`);

  const [cabecera, ...cuerpo] = filas;
  const columnas = detectarColumnas(cabecera);
  if (!columnas.includes('nombre')) {
    throw new HttpError('No se encuentra la columna del nombre. La primera fila tiene que llevar los títulos (Nombre, Apellidos, DNI, Fecha de nacimiento…).');
  }

  const errores: { fila: number; errores: string[] }[] = [];
  const leidas: FichaImportada[] = [];
  cuerpo.forEach((valores, i) => {
    const r = leerFila(valores, columnas, i + 2, hoy);
    if ('ficha' in r) leidas.push(r.ficha);
    else errores.push(r);
  });
  const { fichas: unicas, errores: repetidas } = quitarRepetidas(leidas);
  errores.push(...repetidas);

  // Lo que ya está en la base, en pocas consultas para todo el fichero (son
  // cientos de filas): los hermanos entran enteros por nombre y nacimiento.
  const dnis = unicas.flatMap((f) => (f.dni ? [f.dni] : []));
  const correos = [...new Set(unicas.flatMap((f) => (f.email ? [f.email] : [])))];
  const numeros = unicas.flatMap((f) => (f.numeroHermano ? [f.numeroHermano] : []));
  const [fichasConDni, cuentasConDni, cuentasConCorreo, conNumero, hermanos, numeroVisible, catalogo] = await Promise.all([
    dnis.length ? db.hermano.findMany({ where: { dni: { in: dnis } }, select: { dni: true } }) : [],
    dnis.length ? db.user.findMany({ where: { dni: { in: dnis } }, select: { dni: true } }) : [],
    correos.length ? db.user.findMany({ where: { email: { in: correos } }, select: { email: true } }) : [],
    numeros.length ? db.hermano.findMany({ where: { numeroHermano: { in: numeros } }, select: { numeroHermano: true } }) : [],
    db.hermano.findMany({ select: { nombre: true, apellidos: true, fechaNacimiento: true } }),
    NumeroVisibleService.leer(),
    catalogoDeLaSalidaPrincipal(),
  ]);
  const dniEnFicha = new Set(fichasConDni.map((h) => h.dni));
  const dniEnCuenta = new Set(cuentasConDni.map((u) => u.dni));
  const correoEnCuenta = new Set(cuentasConCorreo.map((u) => u.email.toLowerCase()));
  const numerosOcupados = new Set(conNumero.map((h) => h.numeroHermano));
  const personasEnLaBase = new Set(hermanos.map((h) => clavePersona(h.nombre, h.apellidos, h.fechaNacimiento.toISOString().slice(0, 10))));

  const yaEnLaBase: { fila: number; nombre: string; motivo: string }[] = [];
  const nuevas: FichaImportada[] = [];
  for (const f of unicas) {
    const apellidos = [f.primerApellido, f.segundoApellido].filter(Boolean).join(' ');
    const motivo = f.dni && dniEnFicha.has(f.dni) ? `su DNI ${f.dni} ya está en una ficha`
      : f.dni && dniEnCuenta.has(f.dni) ? `su DNI ${f.dni} ya es el de una cuenta`
        : personasEnLaBase.has(clavePersona(f.nombre, apellidos, f.fechaNacimiento)) ? 'misma persona: mismo nombre, apellidos y nacimiento que una ficha'
          : f.email && correoEnCuenta.has(f.email) ? `su correo ${f.email} ya es el de una cuenta`
            : null;
    if (motivo) { yaEnLaBase.push({ fila: f.fila, nombre: `${f.nombre} ${apellidos}`, motivo: motivo[0].toUpperCase() + motivo.slice(1) }); continue; }
    if (f.numeroHermano && numerosOcupados.has(f.numeroHermano)) {
      errores.push({ fila: f.fila, errores: [`El número ${f.numeroHermano} ya lo tiene otro hermano del censo.`] });
      continue;
    }
    nuevas.push(f);
  }

  // Puesto: el nombre del catálogo si casa; si no, tal cual y con aviso.
  let puestoFueraDeCatalogo = 0;
  const fichas = nuevas.map((f) => {
    if (!f.puesto) return f;
    const delCatalogo = puestoDeLaLista(catalogo, f.puesto);
    if (delCatalogo) return { ...f, puesto: delCatalogo };
    puestoFueraDeCatalogo++;
    return { ...f, avisos: [...f.avisos, `El puesto «${f.puesto}» no está en el catálogo: entra tal cual`] };
  });

  // Cuentas: una por correo, para su titular. Un correo ocupado ya dejó fuera
  // a toda la fila arriba, así que aquí no hay choque con cuentas existentes.
  const porCorreo = new Map<string, FichaImportada[]>();
  for (const f of fichas) if (f.email) porCorreo.set(f.email, [...(porCorreo.get(f.email) ?? []), f]);
  const conCuenta = new Set<number>();
  const aCargo = new Map<number, string>();
  const grupos: { correo: string; titular: { fila: number; nombre: string; porque: PorQueTitular }; aCargo: { fila: number; nombre: string }[] }[] = [];
  const avisosExtra = new Map<number, string[]>();
  const avisar = (fila: number, aviso: string) => avisosExtra.set(fila, [...(avisosExtra.get(fila) ?? []), aviso]);
  let correosDeUnaFila = 0;
  const nombreDe = (f: FichaImportada) => `${f.nombre} ${[f.primerApellido, f.segundoApellido].filter(Boolean).join(' ')}`;
  for (const [correo, grupo] of porCorreo) {
    const { titular, porque } = elegirTitular(grupo, hoy);
    conCuenta.add(titular.fila);
    // Una marcada que no lleva la cuenta (había otra marcada antes, o está de
    // baja y otra está en alta): se dice, para que Secretaría lo revise.
    for (const marcada of grupo.filter((f) => f.titular && f.fila !== titular.fila)) {
      avisar(marcada.fila, `Marcada como titular, pero la cuenta de ${correo} la lleva la fila ${titular.fila}.`);
    }
    // De una cuenta de baja no cuelga nadie, ni una baja cuelga de una cuenta
    // en alta: esas filas van a la cuenta de custodia, como siempre.
    const colgados = grupo.filter((f) => f.fila !== titular.fila && !f.fechaBaja && !titular.fechaBaja);
    for (const f of colgados) aCargo.set(f.fila, correo);
    if (grupo.length === 1) correosDeUnaFila++;
    else grupos.push({ correo, titular: { fila: titular.fila, nombre: nombreDe(titular), porque }, aCargo: colgados.map((f) => ({ fila: f.fila, nombre: nombreDe(f) })) });
  }
  grupos.sort((a, b) => a.titular.fila - b.titular.fila);

  const avisos = fichas
    .map((f) => ({ fila: f.fila, avisos: [...f.avisos, ...(avisosExtra.get(f.fila) ?? [])] }))
    .filter((a) => a.avisos.length > 0);

  errores.sort((a, b) => a.fila - b.fila);
  return {
    fichas,
    conCuenta,
    aCargo,
    numerar: numeroVisible,
    resumen: {
      filas: cuerpo.length,
      importables: fichas.length,
      conCuenta: conCuenta.size,
      aCargo: aCargo.size,
      deBaja: fichas.filter((f) => f.fechaBaja).length,
      sinNumero: fichas.filter((f) => !f.fechaBaja && !f.numeroHermano).length,
      numeracion: (numeroVisible ? 'automatica' : 'no') as 'automatica' | 'no',
      domiciliadas: fichas.filter((f) => f.iban).length,
      sinDni: fichas.filter((f) => !f.dni).length,
      conPuesto: fichas.filter((f) => f.puesto).length,
      puestoFueraDeCatalogo,
      columnas: cabecera.map((c, i) => ({ titulo: texto(c), clave: columnas[i] })),
      errores,
      avisos,
      yaEnLaBase,
      grupos,
      correosDeUnaFila,
    },
  };
}

/** La cuenta de custodia, que se crea la primera vez que hace falta. */
export async function cuentaDeCustodia(tx: Prisma.TransactionClient): Promise<number> {
  const existente = await tx.user.findUnique({ where: { email: CUENTA_CENSO_IMPORTADO.email }, select: { id: true } });
  if (existente) return existente.id;
  const creada = await tx.user.create({
    data: { ...CUENTA_CENSO_IMPORTADO, password: await encrypt(crypto.randomBytes(32).toString('hex')), role: Role.USER, active: false },
    select: { id: true },
  });
  return creada.id;
}

export class CensoHojaService {
  /**
   * El censo entero, o solo los activos, en Excel o CSV. Sin datos bancarios:
   * el censo no los enseña. Queda en la auditoría: es una salida de datos
   * personales de todo el Grupo.
   */
  static async exportar(formato: 'xlsx' | 'csv', incluirBajas: boolean, meta?: MetaDeAuditoria) {
    const hermanos = await db.hermano.findMany({
      where: incluirBajas ? {} : { activo: true },
      select: {
        numeroHermano: true, nombre: true, primerApellido: true, segundoApellido: true, apellidos: true, dni: true,
        fechaNacimiento: true, sexo: true, telefono: true, email: true, direccion: true, poblacion: true, codigoPostal: true,
        provincia: true, fechaAlta: true, fechaBaja: true, activo: true,
      },
      orderBy: [{ numeroHermano: { sort: 'asc', nulls: 'last' } }, { apellidos: 'asc' }, { id: 'asc' }],
    });
    const valor: Record<ClaveColumna, (h: (typeof hermanos)[number]) => string | number | null> = {
      numeroHermano: (h) => h.numeroHermano,
      nombre: (h) => h.nombre,
      primerApellido: (h) => h.primerApellido ?? h.apellidos,
      segundoApellido: (h) => h.segundoApellido,
      apellidos: (h) => h.apellidos,
      dni: (h) => h.dni,
      fechaNacimiento: (h) => h.fechaNacimiento.toISOString().slice(0, 10),
      sexo: (h) => (h.sexo === 'HOMBRE' ? 'Hombre' : h.sexo === 'MUJER' ? 'Mujer' : null),
      telefono: (h) => h.telefono,
      email: (h) => h.email,
      direccion: (h) => h.direccion,
      poblacion: (h) => h.poblacion,
      codigoPostal: (h) => h.codigoPostal,
      provincia: (h) => h.provincia,
      fechaAlta: (h) => diaDe(h.fechaAlta),
      fechaBaja: (h) => (h.fechaBaja ? diaDe(h.fechaBaja) : null),
      iban: () => null,
      // Solo se leen al importar: el censo exportado no lleva la ropa ni el puesto.
      puesto: () => null,
      tallaAntigua: () => null,
      tunicaAntigua: () => null,
      tocadoAntiguo: () => null,
      titular: () => null,
      estado: (h) => (h.activo ? 'Activo' : 'De baja'),
    };
    const filas = [COLUMNAS_EXPORTACION.map(tituloDe), ...hermanos.map((h) => COLUMNAS_EXPORTACION.map((c) => valor[c](h)))];

    let contenido: Buffer;
    if (formato === 'csv') contenido = Buffer.from(escribirCsv(filas), 'utf8');
    else {
      const libro = new ExcelJS.Workbook();
      const hoja = libro.addWorksheet('Censo', { views: [{ state: 'frozen', ySplit: 1 }] });
      hoja.addRows(filas.map((f) => f.map((v, i) => {
        // Las fechas como fechas de Excel, para que se puedan ordenar y filtrar.
        const clave = COLUMNAS_EXPORTACION[i];
        return typeof v === 'string' && ['fechaNacimiento', 'fechaAlta', 'fechaBaja'].includes(clave) && /^\d{4}-\d{2}-\d{2}$/.test(v)
          ? new Date(`${v}T00:00:00Z`) : v;
      })));
      hoja.getRow(1).font = { bold: true };
      hoja.columns.forEach((columna, i) => {
        const clave = COLUMNAS_EXPORTACION[i];
        columna.width = ['direccion', 'email'].includes(clave) ? 32 : ['nombre', 'primerApellido', 'segundoApellido', 'poblacion'].includes(clave) ? 18 : 14;
        if (['fechaNacimiento', 'fechaAlta', 'fechaBaja'].includes(clave)) columna.numFmt = 'dd/mm/yyyy';
      });
      contenido = Buffer.from(await libro.xlsx.writeBuffer());
    }

    await AuditoriaService.log(ACCIONES_AUDITORIA.CENSO_EXPORTAR, meta ?? {}, 'censo', formato, {
      despues: { formato, incluirBajas, fichas: hermanos.length },
    });
    const dia = diaDeHoy();
    return {
      contenido,
      nombre: `censo-${incluirBajas ? 'completo' : 'activos'}-${dia}.${formato}`,
      tipo: formato === 'csv' ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  /** Qué entraría del fichero y qué no, sin tocar nada. */
  static async previa(buffer: Buffer) {
    return (await analizar(buffer)).resumen;
  }

  /**
   * Crea las fichas que la vista previa daba por buenas, todas o ninguna.
   * Con el número visible, un activo no puede quedarse sin número (el censo lo
   * da por imposible): los que no lo traen se numeran a continuación del
   * último, por antigüedad. Con el número oculto no se numera a nadie.
   */
  static async importar(buffer: Buffer, meta?: MetaDeAuditoria) {
    const { fichas, conCuenta, aCargo, numerar, resumen } = await analizar(buffer);
    if (fichas.length === 0) throw new HttpError('No hay ninguna fila que se pueda importar.', 409);

    // Una contraseña que nadie sabe, la misma para todas: se entra con el
    // enlace de la invitación (o con «¿Has olvidado tu contraseña?»). Cifrarla
    // una vez por ficha tardaría minutos con un censo grande.
    const inutilizable = await encrypt(crypto.randomBytes(32).toString('hex'));

    try {
      await db.$transaction(async (tx) => {
        const custodia = fichas.some((f) => !conCuenta.has(f.fila) && !aCargo.has(f.fila)) ? await cuentaDeCustodia(tx) : null;
        const { _max } = await tx.hermano.aggregate({ _max: { numeroHermano: true } });
        let siguiente = Math.max(_max.numeroHermano ?? 0, ...fichas.map((f) => f.numeroHermano ?? 0)) + 1;
        const numeroDe = new Map<number, number>();
        if (numerar) {
          for (const f of [...fichas].filter((x) => !x.fechaBaja && !x.numeroHermano).sort((a, b) => a.fechaAlta.localeCompare(b.fechaAlta) || a.fila - b.fila)) {
            numeroDe.set(f.fila, siguiente++);
          }
        }
        const apellidosDe = (f: FichaImportada) => [f.primerApellido, f.segundoApellido].filter(Boolean).join(' ');
        // Las cuentas primero: un hijo puede venir en el fichero antes que su titular.
        const cuentaDe = new Map<string, number>();
        for (const f of fichas.filter((x) => conCuenta.has(x.fila))) {
          const { id } = await tx.user.create({
            data: {
              email: f.email!, dni: f.dni, tipoDocumento: f.tipoDocumento ?? undefined, nombre: f.nombre, apellidos: apellidosDe(f),
              telefono: f.telefono ?? '', direccion: f.direccion, poblacion: f.poblacion, codigoPostal: f.codigoPostal,
              password: inutilizable, role: Role.USER, active: !f.fechaBaja,
              // Una cuenta de baja no entra: no tiene nada que revisar. Sin DNI,
              // lo pone en su primer acceso.
              primerAccesoPendiente: !f.fechaBaja,
            },
            select: { id: true },
          });
          cuentaDe.set(f.email!, id);
        }
        for (const f of fichas) {
          const propia = conCuenta.has(f.fila);
          const apellidos = apellidosDe(f);
          const correoDelTitular = aCargo.get(f.fila);
          const userId = propia ? cuentaDe.get(f.email!)! : correoDelTitular ? cuentaDe.get(correoDelTitular)! : custodia!;
          await tx.hermano.create({
            data: {
              userId,
              esTitular: propia,
              nombre: f.nombre,
              apellidos,
              primerApellido: f.primerApellido,
              segundoApellido: f.segundoApellido,
              dni: f.dni,
              tipoDocumento: f.tipoDocumento,
              fechaNacimiento: instanteDeDia(f.fechaNacimiento, 'fechaNacimiento'),
              sexo: f.sexo,
              telefono: f.telefono,
              email: f.email,
              direccion: f.direccion,
              poblacion: f.poblacion,
              codigoPostal: f.codigoPostal,
              provincia: f.provincia,
              fechaAlta: instanteDeDia(f.fechaAlta, 'fechaAlta'),
              fechaBaja: f.fechaBaja ? instanteDeDia(f.fechaBaja, 'fechaBaja') : null,
              activo: !f.fechaBaja,
              numeroHermano: f.fechaBaja ? null : f.numeroHermano ?? numeroDe.get(f.fila) ?? null,
              puesto: f.puesto,
              tallaAntigua: f.tallaAntigua,
              tunicaAntigua: f.tunicaAntigua,
              tocadoAntiguo: f.tocadoAntiguo,
              ...(f.iban ? {
                formaPagoPref: MetodoPago.DOMICILIACION,
                iban: f.iban,
                // Dio la cuenta al darse de alta: la fecha de su mandato SEPA.
                fechaMandato: instanteDeDia(f.fechaAlta, 'fechaAlta'),
              } : {}),
            },
          });
        }
      }, { timeout: 120_000, maxWait: 10_000 });
    } catch (e) {
      // Algo se coló entre la vista previa y la importación (otra ficha, un
      // correo o un DNI que alguien acaba de dar de alta): nada se ha guardado.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new HttpError('Mientras se importaba, otra persona ha dado de alta un DNI, un correo o un número del fichero. No se ha guardado nada: vuelve a abrir la vista previa.', 409);
      }
      throw e;
    }

    await AuditoriaService.log(ACCIONES_AUDITORIA.CENSO_IMPORTAR, meta ?? {}, 'censo', 'importacion', {
      despues: {
        filas: resumen.filas, importadas: fichas.length, conCuenta: resumen.conCuenta, aCargo: resumen.aCargo, deBaja: resumen.deBaja,
        sinNumero: resumen.sinNumero, numeracion: resumen.numeracion, yaEnLaBase: resumen.yaEnLaBase.length, conErrores: resumen.errores.length,
      },
    });

    const partes = [`Se han importado ${fichas.length === 1 ? '1 ficha' : `${fichas.length} fichas`}.`];
    if (resumen.yaEnLaBase.length) partes.push(`${resumen.yaEnLaBase.length === 1 ? '1 fila ya estaba' : `${resumen.yaEnLaBase.length} filas ya estaban`} en la web y no ha entrado.`);
    if (resumen.errores.length) partes.push(`${resumen.errores.length === 1 ? '1 fila se ha quedado' : `${resumen.errores.length} filas se han quedado`} fuera.`);
    if (resumen.sinNumero) {
      partes.push(numerar
        ? `${resumen.sinNumero === 1 ? 'El activo que no traía número lo ha recibido' : `Los ${resumen.sinNumero} activos que no traían número lo han recibido`} a continuación del último, por antigüedad.`
        : `${resumen.sinNumero === 1 ? 'El activo que no traía número se queda' : `Los ${resumen.sinNumero} activos que no traían número se quedan`} sin él: lo pondrá Secretaría.`);
    }
    if (resumen.conCuenta) partes.push(`${resumen.conCuenta === 1 ? 'La cuenta nueva espera' : `Las ${resumen.conCuenta} cuentas nuevas esperan`} su invitación en la pestaña «Primer acceso».`);
    return { message: partes.join(' '), importadas: fichas.length };
  }
}
