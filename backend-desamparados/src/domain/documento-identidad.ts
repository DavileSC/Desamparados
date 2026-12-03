/**
 * El documento de identidad: DNI, NIE o pasaporte. El número vive siempre en
 * la columna `dni` (de User y de Hermano) y el tipo al lado, en
 * `tipoDocumento`; aquí, cómo se escribe y cuándo vale cada uno.
 *
 * El DNI y el NIE llevan letra de control y se comprueba. El pasaporte no:
 * cada país numera a su manera, así que solo se pide que sean de 5 a 20
 * letras y cifras.
 */

export const TIPOS_DOCUMENTO = ['DNI', 'NIE', 'PASAPORTE'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';

/**
 * Lo escrito, en la forma en que se guarda: sin espacios, puntos ni guiones,
 * en mayúsculas. Un DNI o NIE antiguo se completa (los ceros de delante que
 * casi nadie escribe; el cero de relleno tras la X): «123456S» es el
 * 00123456S. Un pasaporte se queda como esté, que sus ceros cuentan.
 */
export function normalizarDocumento(valor: string, tipo?: TipoDocumento): string {
  const limpio = valor.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (tipo === 'PASAPORTE') return limpio;
  const dni = /^([0-9]{1,7})([A-Z])$/.exec(limpio);
  if (dni) return dni[1].padStart(8, '0') + dni[2];
  const nie = /^([XYZ])0([0-9]{7}[A-Z])$/.exec(limpio);
  if (nie) return nie[1] + nie[2];
  return limpio;
}

function letraCuadra(numero: string): boolean {
  // En un NIE la letra inicial vale por un dígito: X=0, Y=1, Z=2.
  const cifras = parseInt(numero.slice(0, -1).replace('X', '0').replace('Y', '1').replace('Z', '2'), 10);
  return numero.slice(-1) === LETRAS_DNI[cifras % 23];
}

/** Si el número (ya normalizado) vale para ese tipo. */
export function documentoValido(tipo: TipoDocumento, numero: string): boolean {
  switch (tipo) {
    case 'DNI':
      return /^[0-9]{8}[A-Z]$/.test(numero) && letraCuadra(numero);
    case 'NIE':
      return /^[XYZ][0-9]{7}[A-Z]$/.test(numero) && letraCuadra(numero);
    case 'PASAPORTE':
      return /^[A-Z0-9]{5,20}$/.test(numero);
  }
}

/** Lo que se dice cuando no vale, con lo que se esperaba de ese tipo. */
export const ESPERADO_POR_TIPO: Record<TipoDocumento, string> = {
  DNI: 'un DNI de ocho cifras y su letra',
  NIE: 'un NIE: X, Y o Z, siete cifras y su letra',
  PASAPORTE: 'un número de pasaporte de 5 a 20 letras y cifras',
};

/**
 * El tipo de un número guardado antes de que hubiera tipo: el validador solo
 * admitía DNI o NIE, y un NIE empieza por X, Y o Z. Es lo mismo que hizo la
 * migración `tipo_documento_y_alta_rehecha` con las filas de entonces.
 */
export function tipoPorElNumero(numero: string): Exclude<TipoDocumento, 'PASAPORTE'> {
  return /^[XYZ]/i.test(numero) ? 'NIE' : 'DNI';
}
