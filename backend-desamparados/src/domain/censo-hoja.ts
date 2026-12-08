import { esIbanValido, normalizarIban } from '../config/common';
import { componerApellidos, partirApellidos } from './apellidos';
import { esDiaValido } from './contabilidad';
import { documentoValido, normalizarDocumento, tipoPorElNumero, type TipoDocumento } from './documento-identidad';

/**
 * El censo en una hoja de cálculo: las columnas que se exportan y las que se
 * reconocen al importar, y cómo se lee cada fila.
 *
 * Lo que trae otra corporación es su Excel de siempre, con sus títulos («Nº»,
 * «NIF», «Localidad», «F. alta»…). Por eso cada columna admite varios nombres,
 * sin tildes ni mayúsculas, y lo que se exporta usa los títulos de aquí, que
 * se vuelven a importar tal cual.
 *
 * Todo puro: lo que depende de la base (DNI ya en el censo, número ocupado)
 * lo comprueba el servicio.
 */

const COLUMNAS = [
  { clave: 'numeroHermano', titulo: 'Número', otros: ['n', 'no', 'num', 'numero de hermano', 'n de hermano', 'n hermano', 'numero hermano'] },
  { clave: 'nombre', titulo: 'Nombre', otros: [] },
  { clave: 'primerApellido', titulo: 'Primer apellido', otros: ['apellido 1', 'apellido1', '1 apellido', '1er apellido'] },
  { clave: 'segundoApellido', titulo: 'Segundo apellido', otros: ['apellido 2', 'apellido2', '2 apellido'] },
  { clave: 'apellidos', titulo: 'Apellidos', otros: [] },
  { clave: 'dni', titulo: 'DNI', otros: ['nif', 'nie', 'dni nie', 'documento'] },
  { clave: 'fechaNacimiento', titulo: 'Fecha de nacimiento', otros: ['nacimiento', 'f nacimiento', 'fecha nacimiento', 'fecha nac'] },
  { clave: 'sexo', titulo: 'Sexo', otros: [] },
  { clave: 'telefono', titulo: 'Teléfono', otros: ['movil', 'telefono movil', 'tlf', 'tfno'] },
  { clave: 'email', titulo: 'Correo', otros: ['email', 'e mail', 'correo electronico', 'mail'] },
  { clave: 'direccion', titulo: 'Dirección', otros: ['domicilio', 'calle'] },
  { clave: 'poblacion', titulo: 'Población', otros: ['localidad', 'municipio', 'ciudad'] },
  { clave: 'codigoPostal', titulo: 'Código postal', otros: ['cp', 'c p', 'codigo postal'] },
  { clave: 'provincia', titulo: 'Provincia', otros: [] },
  { clave: 'fechaAlta', titulo: 'Fecha de alta', otros: ['alta', 'f alta', 'fecha alta', 'fecha de ingreso', 'ingreso'] },
  { clave: 'fechaBaja', titulo: 'Fecha de baja', otros: ['baja', 'f baja', 'fecha baja'] },
  { clave: 'iban', titulo: 'IBAN', otros: ['cuenta', 'cuenta bancaria', 'ccc', 'numero de cuenta'] },
  { clave: 'estado', titulo: 'Estado', otros: ['situacion'] },
  // Solo se leen al importar (el censo exportado no las trae). Ojo con «tunica»:
  // la talla genérica de la ficha (`Hermano.tunica`) no se exporta con ese
  // título, así que reimportar una exportación no la confunde con la antigua.
  { clave: 'puesto', titulo: 'Puesto', otros: ['puesto procesion', 'puesto en el cortejo', 'sitio'] },
  { clave: 'tallaAntigua', titulo: 'Talla antigua', otros: ['talla', 'talla tunica'] },
  { clave: 'tunicaAntigua', titulo: 'Túnica antigua', otros: ['tunica', 'n tunica', 'numero tunica', 'num tunica'] },
  { clave: 'tocadoAntiguo', titulo: 'Capirote o faraona', otros: ['capirote', 'faraona', 'tocado', 'n capirote', 'n faraona'] },
  { clave: 'titular', titulo: 'Titular', otros: ['principal'] },
] as const;

export type ClaveColumna = (typeof COLUMNAS)[number]['clave'];

/** Lo que sale al exportar, en este orden. Sin la cuenta: el censo no enseña los datos bancarios. */
export const COLUMNAS_EXPORTACION: ClaveColumna[] = [
  'numeroHermano', 'nombre', 'primerApellido', 'segundoApellido', 'dni', 'fechaNacimiento', 'sexo',
  'telefono', 'email', 'direccion', 'poblacion', 'codigoPostal', 'provincia', 'fechaAlta', 'fechaBaja', 'estado',
];

export const tituloDe = (clave: ClaveColumna) => COLUMNAS.find((c) => c.clave === clave)!.titulo;

/** «F. de Alta» → «f de alta», «N.I.F.» → «nif»: sin tildes, sin puntos ni signos, en minúsculas. */
export function normalizarTitulo(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[º°ª.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const POR_TITULO = new Map<string, ClaveColumna>(
  COLUMNAS.flatMap((c) => [c.titulo, c.clave, ...c.otros].map((t) => [normalizarTitulo(t), c.clave] as [string, ClaveColumna])),
);

/** Qué columna es cada una de la cabecera. `null` si no se reconoce (se ignora). */
export function detectarColumnas(cabecera: unknown[]): (ClaveColumna | null)[] {
  const vistas = new Set<ClaveColumna>();
  return cabecera.map((celda) => {
    const clave = POR_TITULO.get(normalizarTitulo(texto(celda))) ?? null;
    // Una columna repetida (dos «Teléfono») vale la primera: la otra se ignora.
    if (!clave || vistas.has(clave)) return null;
    vistas.add(clave);
    return clave;
  });
}

// --- Valores de las celdas -----------------------------------------------

/** Lo que haya en una celda, como texto limpio. */
export function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) return diaUtc(valor);
  return String(valor).replace(/\s+/g, ' ').trim();
}

const diaUtc = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Una fecha de la hoja → 'AAAA-MM-DD'. Excel la da como fecha; un CSV, como
 * «15/03/1990», «15-3-90» o «1990-03-15». Con dos cifras de año, las que
 * pasan del año en curso son del siglo pasado.
 */
export function leerFecha(valor: unknown, hoy: string): string | null {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : diaUtc(valor);
  const t = texto(valor);
  if (!t) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return fechaSiValida(m[1], m[2], m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (!m) return null;
  let anio = m[3];
  if (anio.length === 2) {
    const corto = Number(hoy.slice(2, 4));
    anio = `${Number(anio) > corto ? '19' : '20'}${anio}`;
  }
  return fechaSiValida(anio, m[2], m[1]);
}

function fechaSiValida(anio: string, mes: string, dia: string): string | null {
  const iso = `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
  return esDiaValido(iso) ? iso : null;
}

const SEXOS: Record<string, 'HOMBRE' | 'MUJER'> = { h: 'HOMBRE', hombre: 'HOMBRE', v: 'HOMBRE', varon: 'HOMBRE', m: 'MUJER', mujer: 'MUJER' };
const esCorreo = (t: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);

// --- Una fila ------------------------------------------------------------

export interface FichaImportada {
  fila: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  dni: string | null;
  /** Qué documento es `dni` (por el número: un NIE empieza por X, Y o Z); null sin DNI. */
  tipoDocumento: Exclude<TipoDocumento, 'PASAPORTE'> | null;
  fechaNacimiento: string;
  sexo: 'HOMBRE' | 'MUJER' | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  poblacion: string | null;
  codigoPostal: string | null;
  provincia: string | null;
  fechaAlta: string;
  fechaBaja: string | null;
  iban: string | null;
  numeroHermano: number | null;
  /** Tal como viene en la hoja: el servicio lo iguala con el catálogo de la salida principal. */
  puesto: string | null;
  tallaAntigua: string | null;
  tunicaAntigua: string | null;
  tocadoAntiguo: string | null;
  /** Marcada «titular» en la hoja: lleva la cuenta de su correo si lo comparte. */
  titular: boolean;
  /** Lo que se ha corregido o dejado fuera de la fila sin rechazarla (la previa lo enseña). */
  avisos: string[];
}

type ResultadoFila = { ficha: FichaImportada } | { fila: number; errores: string[] };

/**
 * Lee una fila con las columnas ya detectadas. Junta todos los errores de la
 * fila a la vez: quien corrige el Excel lo hace de una pasada.
 */
export function leerFila(valores: unknown[], columnas: (ClaveColumna | null)[], fila: number, hoy: string): ResultadoFila {
  const celda = (clave: ClaveColumna) => {
    const i = columnas.indexOf(clave);
    return i === -1 ? undefined : valores[i];
  };
  const opcional = (clave: ClaveColumna, maximo = 150) => texto(celda(clave)).slice(0, maximo) || null;
  /** Texto que cabe en una columna de `tope` caracteres; si se pasa, se corta y se avisa. */
  const corto = (clave: ClaveColumna, tope: number, que: string) => {
    const t = texto(celda(clave));
    if (t.length > tope) avisos.push(`${que} «${t}» pasa de ${tope} caracteres: se corta.`);
    return t.slice(0, tope) || null;
  };
  const errores: string[] = [];
  const avisos: string[] = [];

  const nombre = texto(celda('nombre'));
  if (!nombre) errores.push('Falta el nombre.');

  let apellidos = componerApellidos(opcional('primerApellido'), opcional('segundoApellido'));
  if (!apellidos.primerApellido) apellidos = partirApellidos(opcional('apellidos'));
  if (!apellidos.primerApellido) errores.push('Faltan los apellidos.');

  const textoNacimiento = celda('fechaNacimiento');
  const fechaNacimiento = leerFecha(textoNacimiento, hoy);
  if (!fechaNacimiento) errores.push(texto(textoNacimiento) ? `La fecha de nacimiento «${texto(textoNacimiento)}» no se entiende.` : 'Falta la fecha de nacimiento.');
  else if (fechaNacimiento > hoy) errores.push('La fecha de nacimiento es posterior a hoy.');

  // Un DNI mal escrito no deja fuera a la persona: entra sin él y se avisa
  // (se completa luego en la ficha o en su primer acceso). La misma
  // comprobación que `comprobarDocumento`, con el tipo deducido del número.
  const textoDni = texto(celda('dni'));
  let dni: string | null = null;
  let tipoDocumento: FichaImportada['tipoDocumento'] = null;
  if (textoDni) {
    const tipo = tipoPorElNumero(normalizarDocumento(textoDni));
    const numero = normalizarDocumento(textoDni, tipo);
    if (documentoValido(tipo, numero)) { dni = numero; tipoDocumento = tipo; }
    else avisos.push(`DNI «${textoDni}» no válido: entra sin DNI`);
  }

  let email = opcional('email')?.toLowerCase() ?? null;
  if (email && !esCorreo(email)) {
    avisos.push(`Correo «${email}» no válido: entra sin correo`);
    email = null;
  }

  const textoSexo = normalizarTitulo(texto(celda('sexo')));
  const sexo = textoSexo ? SEXOS[textoSexo] ?? null : null;
  if (textoSexo && !sexo) errores.push(`El sexo «${texto(celda('sexo'))}» no se entiende (Hombre o Mujer).`);

  const textoAlta = celda('fechaAlta');
  const fechaAlta = texto(textoAlta) ? leerFecha(textoAlta, hoy) : hoy;
  if (!fechaAlta) errores.push(`La fecha de alta «${texto(textoAlta)}» no se entiende.`);
  else if (fechaAlta > hoy) errores.push('La fecha de alta es posterior a hoy.');

  const textoBaja = celda('fechaBaja');
  const fechaBaja = texto(textoBaja) ? leerFecha(textoBaja, hoy) : null;
  if (texto(textoBaja) && !fechaBaja) errores.push(`La fecha de baja «${texto(textoBaja)}» no se entiende.`);
  else if (fechaBaja && fechaAlta && fechaBaja < fechaAlta) errores.push('La fecha de baja es anterior a la de alta.');
  const estado = normalizarTitulo(texto(celda('estado')));
  if (!fechaBaja && (estado === 'baja' || estado === 'de baja')) errores.push('Está de baja, pero falta la fecha de baja.');

  const textoIban = texto(celda('iban'));
  let iban: string | null = null;
  if (textoIban) {
    const limpio = normalizarIban(textoIban);
    if (!esIbanValido(limpio)) errores.push('La cuenta no es un IBAN válido (revisa los dígitos de control).');
    else iban = limpio;
  }

  const textoNumero = texto(celda('numeroHermano'));
  const numeroHermano = textoNumero ? Number(textoNumero) : null;
  if (textoNumero && !(Number.isInteger(numeroHermano) && numeroHermano! > 0)) errores.push(`El número «${textoNumero}» no es un número de hermano.`);

  const textoTitular = normalizarTitulo(texto(celda('titular')));
  const titular = ['si', 'x', '1', 'true'].includes(textoTitular);
  if (textoTitular && !titular && !['no', '0'].includes(textoTitular)) {
    avisos.push(`«${texto(celda('titular'))}» en «Titular» no se entiende (sí o no): se toma como no.`);
  }

  if (errores.length > 0) return { fila, errores };
  return {
    ficha: {
      fila, nombre: nombre.slice(0, 100), primerApellido: apellidos.primerApellido!, segundoApellido: apellidos.segundoApellido,
      dni, tipoDocumento, fechaNacimiento: fechaNacimiento!, sexo,
      telefono: opcional('telefono', 30), email, direccion: opcional('direccion', 191), poblacion: opcional('poblacion', 100),
      codigoPostal: opcional('codigoPostal', 10), provincia: opcional('provincia', 100),
      fechaAlta: fechaAlta!, fechaBaja, iban, numeroHermano,
      puesto: corto('puesto', 100, 'El puesto'),
      tallaAntigua: corto('tallaAntigua', 40, 'La talla'),
      tunicaAntigua: corto('tunicaAntigua', 40, 'La túnica'),
      tocadoAntiguo: corto('tocadoAntiguo', 40, 'El capirote o la faraona'),
      titular, avisos,
    },
  };
}

/**
 * Las repeticiones dentro del propio fichero. El mismo número, o la misma
 * persona (nombre, apellidos y nacimiento) con el mismo DNI o sin él: la
 * segunda aparición se queda fuera. El mismo DNI en dos personas distintas
 * (un hijo con el DNI de su padre, un error de tecleo) no deja fuera a la
 * segunda: entra sin DNI, con aviso, y se corrige en su ficha.
 */
export function quitarRepetidas(fichas: FichaImportada[]): { fichas: FichaImportada[]; errores: { fila: number; errores: string[] }[] } {
  const dnis = new Map<string, { fila: number; persona: string }>();
  const numeros = new Map<number, number>();
  const personas = new Map<string, number>();
  const buenas: FichaImportada[] = [];
  const errores: { fila: number; errores: string[] }[] = [];
  for (const original of fichas) {
    let f = original;
    const persona = clavePersona(f.nombre, `${f.primerApellido} ${f.segundoApellido ?? ''}`, f.fechaNacimiento);
    const delDni = f.dni ? dnis.get(f.dni) : undefined;
    const motivo = delDni && delDni.persona === persona ? `El DNI ${f.dni} ya está en la fila ${delDni.fila}: parece la misma persona.`
      : f.numeroHermano && numeros.has(f.numeroHermano) ? `El número ${f.numeroHermano} ya está en la fila ${numeros.get(f.numeroHermano)}.`
        : !f.dni && personas.has(persona) ? `Parece la misma persona de la fila ${personas.get(persona)}.`
          : null;
    if (motivo) { errores.push({ fila: f.fila, errores: [motivo] }); continue; }
    if (delDni) {
      f = { ...f, dni: null, tipoDocumento: null, avisos: [...f.avisos, `El DNI ${f.dni} ya está en la fila ${delDni.fila}: entra sin DNI`] };
    }
    if (f.dni) dnis.set(f.dni, { fila: f.fila, persona });
    if (f.numeroHermano) numeros.set(f.numeroHermano, f.fila);
    personas.set(persona, f.fila);
    buenas.push(f);
  }
  return { fichas: buenas, errores };
}

/** La clave con la que se reconoce a una persona sin DNI en el censo. */
export const clavePersona = (nombre: string, apellidos: string, fechaNacimiento: string) =>
  `${normalizarTitulo(nombre)}|${normalizarTitulo(apellidos)}|${fechaNacimiento}`;

// --- CSV -----------------------------------------------------------------

/**
 * Un CSV a filas de celdas. El separador se adivina por la cabecera: Excel en
 * español guarda con «;», otros programas con «,». Admite comillas y saltos
 * de línea dentro de ellas.
 */
export function leerCsv(contenido: string): string[][] {
  const limpio = contenido.replace(/^\uFEFF/, '');
  const primera = limpio.split(/\r?\n/, 1)[0] ?? '';
  const separador = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') entreComillas = false;
      else celda += c;
    } else if (c === '"') entreComillas = true;
    else if (c === separador) { fila.push(celda); celda = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++;
      fila.push(celda); filas.push(fila); fila = []; celda = '';
    } else celda += c;
  }
  if (celda !== '' || fila.length > 0) { fila.push(celda); filas.push(fila); }
  // La «'» que pone `escribirCsv` delante de lo que parece una fórmula se
  // quita al volver a leerlo: un censo exportado e importado queda igual.
  return filas
    .filter((f) => f.some((c) => c.trim() !== ''))
    .map((f) => f.map((c) => (c.startsWith("'") && EMPIEZA_COMO_FORMULA.test(c.slice(1)) ? c.slice(1) : c)));
}

/**
 * Lo que Excel o LibreOffice leen como fórmula al abrir un CSV. Una dirección
 * escrita en el alta como «=HIPERVINCULO(…)» se ejecutaba en el ordenador de
 * Secretaría al abrir el censo exportado.
 */
const EMPIEZA_COMO_FORMULA = /^[=+\-@\t\r]/;

/**
 * Filas a CSV para Excel en español: «;», comillas cuando hacen falta y BOM
 * para las tildes. Un texto que empieza como una fórmula lleva delante «'», la
 * marca de «esto es texto» de las hojas de cálculo. Solo los textos: un número
 * de verdad (negativo incluido) no es una fórmula, y el censo no exporta
 * importes. El xlsx no lo necesita porque escribe cada celda como texto.
 */
export function escribirCsv(filas: (string | number | null)[][]): string {
  const celda = (v: string | number | null) => {
    const t = v === null ? '' : typeof v === 'string' && EMPIEZA_COMO_FORMULA.test(v) ? `'${v}` : String(v);
    return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return `\uFEFF${filas.map((f) => f.map(celda).join(';')).join('\r\n')}\r\n`;
}
