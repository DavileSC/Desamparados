import { Prisma, type ZonaDeMesa } from '@prisma/client';
import db from '../../config/db.js';
import { NotFoundError } from '../../utils/error.handle.js';
import { hermanoAtendibleEnMesa, type AccesoMesa } from './mesa.service.js';
import { avisarALaMesa } from './avisos-mesa.js';

export interface ClaveDeLista {
  salidaId: number;
  zona: ZonaDeMesa;
  hermanoId: number;
}

/**
 * Las listas compartidas de la mesa: «En Inscripción» y «En el probador».
 * Solo guardan quién está y quién lo atiende; lo escrito sin guardar de cada
 * persona se queda en el aparato.
 */
export class ListaMesaService {
  static async listar(salidaId: number, zona: ZonaDeMesa) {
    await ListaMesaService.comprobarSalida(salidaId);
    const filas = await db.personaEnMesa.findMany({
      where: { salidaId, zona },
      // El id desempata dos personas apuntadas en el mismo instante.
      orderBy: [{ desde: 'asc' }, { id: 'asc' }],
      select: {
        hermanoId: true, desde: true,
        hermano: { select: { nombre: true, apellidos: true } },
        // Solo el nombre de la cuenta: nunca el correo, que ven todos los puestos.
        atiende: { select: { id: true, nombre: true } },
      },
    });
    return {
      personas: filas.map((f) => ({
        hermanoId: f.hermanoId,
        nombre: f.hermano.nombre,
        apellidos: f.hermano.apellidos,
        atiende: f.atiende,
        desde: f.desde.toISOString(),
      })),
    };
  }

  /** La apunta (si ya estaba, no falla) y pasa a atenderla quien llama. */
  static async anadir(clave: ClaveDeLista, usuarioId: number, acceso: AccesoMesa) {
    await ListaMesaService.comprobarSalida(clave.salidaId);
    // Las mismas comprobaciones que la ficha de mesa: a quien la mesa no puede atender no se le apunta.
    const hermano = await db.hermano.findFirst({ where: { id: clave.hermanoId, ...hermanoAtendibleEnMesa(acceso) }, select: { id: true } });
    if (!hermano) throw new NotFoundError('No se encontró a esa persona en el censo.');

    try {
      await db.personaEnMesa.create({ data: { ...clave, atiendeId: usuarioId } });
    } catch (e) {
      // Dos puestos la apuntaron a la vez: gana el segundo como quien la atiende.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      await db.personaEnMesa.update({
        where: { salidaId_zona_hermanoId: clave },
        data: { atiendeId: usuarioId },
      });
    }
    ListaMesaService.avisar(clave);
  }

  /** Pasa a atenderla quien llama. Si ya la habían quitado, se lo dice. */
  static async atender(clave: ClaveDeLista, usuarioId: number) {
    const { count } = await db.personaEnMesa.updateMany({ where: clave, data: { atiendeId: usuarioId } });
    if (count === 0) throw new NotFoundError('Esa persona ya no está en la lista.');
    ListaMesaService.avisar(clave);
  }

  /** La quita; si no estaba, no falla ni avisa (no cambió nada). */
  static async quitar(clave: ClaveDeLista) {
    const { count } = await db.personaEnMesa.deleteMany({ where: clave });
    if (count > 0) ListaMesaService.avisar(clave);
  }

  private static async comprobarSalida(salidaId: number) {
    if (!await db.salida.findUnique({ where: { id: salidaId }, select: { id: true } })) {
      throw new NotFoundError('No se encontró esa salida.');
    }
  }

  private static avisar({ salidaId, zona, hermanoId }: ClaveDeLista) {
    avisarALaMesa({ que: 'lista', hermanoId, salidaId, zona });
  }
}
