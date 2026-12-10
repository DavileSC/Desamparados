import db from '../../src/config/db.js';

const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';

/**
 * Un DNI con letra de control correcta que no está en la base. En local la
 * base trae fichas reales: un documento escrito a mano («12345678Z») puede
 * chocar con una de ellas en `Hermano_dni_key`. Se mira también en las
 * cuentas por si acaso.
 */
export async function dniLibre(): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const numero = 90_000_000 + Math.floor(Math.random() * 9_999_999);
    const dni = `${numero}${LETRAS[numero % 23]}`;
    const [h, u] = await Promise.all([
      db.hermano.findFirst({ where: { dni }, select: { id: true } }),
      db.user.findFirst({ where: { dni }, select: { id: true } }),
    ]);
    if (!h && !u) return dni;
  }
  throw new Error('No se encontró un DNI libre para la prueba');
}
