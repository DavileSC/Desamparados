/**
 * Lo que comparten las dos altas «en persona» (la mesa de procesión y el alta
 * de Secretaría en el CMS): nacen activas, sin pasar por Solicitudes, con una
 * cuenta que abre quien las da y una contraseña que nadie conoce.
 *
 * Vive aparte para que las dos digan lo mismo de un DNI repetido, de un tutor
 * de baja o de la cuenta de custodia: un mensaje distinto según por dónde se
 * entra sería la primera diferencia que alguien tendría que explicar.
 */
import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import db from '../../config/db.js';
import { encrypt } from '../../utils/bcrypt.handle.js';
import { HttpError, NotFoundError } from '../../utils/error.handle.js';
import { esCuentaDeCustodia } from '../../domain/cuenta-de-custodia.js';
import { tipoPorElNumero, type TipoDocumento } from '../../domain/documento-identidad.js';
import { getNextNumeroHermano } from './comunes.js';

/** La contraseña de una cuenta que abre otro: aleatoria y sin guardar en claro, para que entre con su enlace. */
export const contrasenaQueNadieSabe = () => encrypt(randomBytes(24).toString('hex'));

/** El tipo que se guarda con un número: el que vino o, sin él, el de antes de haber tipo. Null sin número. */
export const tipoDeDocumento = (dni: string | null | undefined, tipo?: TipoDocumento): TipoDocumento | null =>
  dni ? tipo ?? tipoPorElNumero(dni) : null;

/** 409 si ese documento ya está en una ficha. Quien llama lo normaliza antes (mayúsculas). */
export async function comprobarDniSinFicha(dni: string): Promise<void> {
  if (await db.hermano.findFirst({ where: { dni }, select: { id: true } })) {
    throw new HttpError(`Ya hay una ficha con el DNI ${dni}: búscala por el DNI y apúntala desde ahí.`, 409);
  }
}

/** 409 si el correo o el documento ya son de una cuenta: quien es ya está en el censo o tiene su acceso. */
export async function comprobarCuentaLibre(correo: string | null, dni: string): Promise<void> {
  const ocupada = await db.user.findFirst({
    where: { OR: [...(correo ? [{ email: correo }] : []), { dni }] },
    select: { email: true },
  });
  if (!ocupada) return;
  throw new HttpError(
    correo && ocupada.email === correo
      ? `El correo ${correo} ya tiene cuenta. Busca a su titular en el censo.`
      : `El DNI ${dni} ya tiene cuenta. Busca a su titular en el censo.`,
    409,
  );
}

/** El tutor del censo con lo que hace falta para colgarle menores y heredar su contacto. */
export async function tutorDelCenso(hermanoId: number) {
  const tutor = await db.hermano.findUnique({
    where: { id: hermanoId },
    select: {
      userId: true, activo: true, esTitular: true, nombre: true, sexo: true, telefono: true, email: true,
      direccion: true, poblacion: true, codigoPostal: true, provincia: true,
      user: { select: { email: true, telefono: true, nombre: true } },
    },
  });
  if (!tutor) throw new NotFoundError('No se encontró al tutor en el censo.');
  // Solo quien está de alta: una cuenta de baja suele estar cerrada, y el
  // menor quedaría en ella sin nadie que entrara por él.
  if (!tutor.activo) {
    throw new HttpError('El tutor tiene que estar de alta en el censo. Busca a otro tutor o dalo de alta como nuevo.', 400);
  }
  // El menor colgaría de la cuenta de custodia, que no es de nadie: ni
  // tendría quien entrara por él ni familia, y heredaba su contacto de
  // relleno (el teléfono «000000000»).
  if (esCuentaDeCustodia(tutor.user)) {
    throw new HttpError('Esa ficha está en el censo importado y no tiene cuenta: no puede ser tutora. Busca a otro tutor o dalo de alta como nuevo.', 400);
  }
  return tutor;
}

/** El teléfono y el correo que hereda un menor de su tutor: los de su ficha o, si no, los de su cuenta. */
export const contactoDelTutor = (tutor: Awaited<ReturnType<typeof tutorDelCenso>>) => ({
  telefono: tutor.telefono || tutor.user.telefono,
  email: tutor.email || tutor.user.email,
});

/**
 * El número de la ficha que nace: el siguiente, o ninguno con los números
 * ocultos (lo pone Secretaría cuando se enseñen). Dentro de la transacción,
 * para que cada ficha vea la anterior de la misma alta.
 */
export const numeroDeLaFicha = (tx: Prisma.TransactionClient, conNumero: boolean) =>
  conNumero ? getNextNumeroHermano(tx) : Promise.resolve(null);
