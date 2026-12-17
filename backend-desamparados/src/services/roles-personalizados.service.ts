import { Prisma } from '@prisma/client';
import db from '../config/db.js';
import { AuditoriaService, ACCIONES_AUDITORIA, type MetaDeAuditoria } from './auditoria.service.js';
import { HttpError, NotFoundError } from '../utils/error.handle.js';
import { esSeccionCms } from '../domain/permisos.js';

/**
 * Los roles creados desde Accesos: un nombre y las secciones del menú del CMS
 * que abre (shared/secciones-del-cms.json). Quién lo lleva se asigna con
 * `AdminService.promoteToStaff`. Las secciones se leen de la base en cada
 * petición (middleware/session.ts), así que editarlas vale al instante y no
 * hace falta cerrar sesiones: por eso aquí no se toca `tokenValidAfter`.
 */

const seleccion = {
  id: true, nombre: true, secciones: true, creadoEn: true, actualizadoEn: true,
  _count: { select: { personas: true } },
} satisfies Prisma.RolPersonalizadoSelect;

type FilaDeRol = Prisma.RolPersonalizadoGetPayload<{ select: typeof seleccion }>;

const aRol = (r: FilaDeRol) => ({
  id: r.id,
  nombre: r.nombre,
  // Lo que ya no está en el catálogo se ignora al leer, como en la sesión.
  secciones: (Array.isArray(r.secciones) ? r.secciones : []).filter(esSeccionCms),
  personas: r._count.personas,
  creadoEn: r.creadoEn,
  actualizadoEn: r.actualizadoEn,
});

const NOMBRE_REPETIDO = 'Ya hay un rol con ese nombre.';

const esNombreRepetido = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

export class RolesPersonalizadosService {
  static async listar() {
    const roles = await db.rolPersonalizado.findMany({ select: seleccion, orderBy: { nombre: 'asc' } });
    return roles.map(aRol);
  }

  static async crear(datos: { nombre: string; secciones: string[] }, meta?: MetaDeAuditoria) {
    const nombre = datos.nombre.trim();
    try {
      const creado = await db.rolPersonalizado.create({
        data: { nombre, secciones: datos.secciones }, select: seleccion,
      });
      await AuditoriaService.log(ACCIONES_AUDITORIA.ROL_CREAR, meta ?? {}, 'rol', creado.id, { nombre, secciones: datos.secciones });
      return aRol(creado);
    } catch (e) {
      if (esNombreRepetido(e)) throw new HttpError(NOMBRE_REPETIDO, 409);
      throw e;
    }
  }

  static async editar(id: number, datos: { nombre: string; secciones: string[] }, meta?: MetaDeAuditoria) {
    const antes = await db.rolPersonalizado.findUnique({ where: { id }, select: seleccion });
    if (!antes) throw new NotFoundError('Ese rol no existe.');
    const nombre = datos.nombre.trim();
    try {
      const editado = await db.rolPersonalizado.update({
        where: { id }, data: { nombre, secciones: datos.secciones }, select: seleccion,
      });
      await AuditoriaService.log(ACCIONES_AUDITORIA.ROL_CAMBIAR, meta ?? {}, 'rol', id, {
        antes: { nombre: antes.nombre, secciones: aRol(antes).secciones },
        despues: { nombre, secciones: datos.secciones },
      });
      return aRol(editado);
    } catch (e) {
      if (esNombreRepetido(e)) throw new HttpError(NOMBRE_REPETIDO, 409);
      throw e;
    }
  }

  static async borrar(id: number, meta?: MetaDeAuditoria) {
    const rol = await db.rolPersonalizado.findUnique({ where: { id }, select: seleccion });
    if (!rol) throw new NotFoundError('Ese rol no existe.');
    if (rol._count.personas > 0) {
      throw new HttpError('Este rol lo llevan personas: cámbiales el cargo o quítales el acceso antes de borrarlo.', 409);
    }
    try {
      await db.rolPersonalizado.delete({ where: { id } });
    } catch (e) {
      // Alguien se lo asignó entre la comprobación y el borrado: la clave
      // foránea (Restrict) es la que de verdad lo impide.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        throw new HttpError('Este rol lo llevan personas: cámbiales el cargo o quítales el acceso antes de borrarlo.', 409);
      }
      throw e;
    }
    await AuditoriaService.log(ACCIONES_AUDITORIA.ROL_BORRAR, meta ?? {}, 'rol', id, { nombre: rol.nombre, secciones: aRol(rol).secciones });
  }
}
