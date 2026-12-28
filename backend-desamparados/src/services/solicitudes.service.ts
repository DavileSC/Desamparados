import db from '../config/db';
import { Prisma } from '@prisma/client';
import { NumeroVisibleService } from './numero-visible.service.js';
import { AuditoriaService, ACCIONES_AUDITORIA, MetaDeAuditoria } from './auditoria.service';
import { HttpError, NotFoundError } from '../utils/error.handle';
import { sanearPaginacion, respuestaPaginada } from '../domain/paginacion.js';
import {
  FICHA_PENDIENTE, HERMANO_ERRORS, HERMANO_SAFE_SELECT,
  esCuentaStaff, getNextNumeroHermano, transaccionReintentable,
} from './hermanos/comunes.js';

import { EmailService } from './email.service';
import { AltasRetenidasService } from './altas-retenidas.service';

import { borrarDocumentosPrivados, documentosDe } from '../utils/documentos-privados.js';

/**
 * Un adulto apuntado por otro que aún no está en el censo: su cuenta sale en
 * la familia de quien lo apuntó, no como solicitud suelta.
 */
const INVITADO_PENDIENTE = { altaFamiliarDeId: { not: null }, active: false } satisfies Prisma.UserWhereInput;

/** Cómo va la parte de un invitado, para Solicitudes. */
export type EstadoDelInvitado = 'lista' | 'esperando' | 'caducada' | 'sin-enviar';

export function estadoDelInvitado(c: { altaCompletadaEn: Date | null; invitacionCaducaEn: Date | null; invitadoEn: Date | null }, ahora = new Date()): EstadoDelInvitado {
  if (c.altaCompletadaEn) return 'lista';
  if (c.invitacionCaducaEn && c.invitacionCaducaEn > ahora) return 'esperando';
  // Sin fecha de invitación: el correo no llegó a salir.
  return c.invitadoEn ? 'caducada' : 'sin-enviar';
}

/**
 * La cola de Secretaría: quien pide entrar y quien pide volver.
 *
 * Aprobar reparte el número de hermano, rechazar borra lo que nunca llegó a
 * ser y las peticiones de vuelta se atienden reactivando o descartándolas. Aquí
 * también viven las dos operaciones sobre los números del censo: reordenarlos
 * una vez al año y cerrar los huecos.
 */
export class SolicitudesService {

  /** Una solicitud por familia, esté por atender o apartada (ver `getSolicitudesPendientes`). */
  private static dondeSolicitudPendiente(): Prisma.UserWhereInput {
    return {
      OR: [
        { hermanos: { some: FICHA_PENDIENTE }, NOT: INVITADO_PENDIENTE },
        { altasFamiliares: { some: { active: false, hermanos: { some: FICHA_PENDIENTE } } } },
      ],
    };
  }

  /**
   * La cifra de la pestaña «Solicitudes (n)» de Hermanos: las solicitudes por
   * atender más las altas retenidas por DNI repetido. Las apartadas en
   * «Finalizar en Secretaría» no cuentan: ya no hay nada que hacer con ellas
   * hasta que la persona venga. Usa el mismo `where` que el listado.
   */
  static async contarPendientes(): Promise<number> {
    const [solicitudes, retenidas] = await Promise.all([
      db.user.count({ where: { ...SolicitudesService.dondeSolicitudPendiente(), finalizaEnSecretariaDesde: null } }),
      db.altaRetenida.count(),
    ]);
    return solicitudes + retenidas;
  }

  /**
   * Solicitudes pendientes: cuentas con alguna ficha sin aprobar (activo:false y sin
   * fecha de baja). Incluye tanto registros nuevos (cuenta inactiva) como familiares añadidos
   * por un hermano ya aprobado (cuenta activa, ficha pendiente).
   *
   * Cualquier rol, no solo USER: quien tiene un cargo usa la misma cuenta como
   * hermano (una por persona), y el hijo que apuntaba se quedaba pendiente sin
   * salir aquí ni poder aprobarse. El rol va en la respuesta para que la
   * pantalla no diga que se borrará una cuenta que nunca se borra.
   *
   * `lista` separa las que están por atender de las apartadas en «Finalizar en
   * Secretaría»; sin ella salen todas. Las cifras de las dos van siempre.
   *
   * SEGURIDAD: `select` explícito. Antes se devolvía el objeto User completo con el hash
   * de contraseña, el secreto 2FA, el token de reset y el IBAN de las fichas.
   */
  static async getSolicitudesPendientes(query: { page?: unknown; limit?: unknown; lista?: unknown } = {}) {
    const paginacion = sanearPaginacion(query);
    // Una solicitud por familia: la cuenta que la mandó, con fichas pendientes
    // o con algún familiar invitado aún fuera del censo. Los invitados no
    // salen sueltos: van dentro de la suya (`familiares`).
    const todas = SolicitudesService.dondeSolicitudPendiente();
    const porAtender = { ...todas, finalizaEnSecretariaDesde: null } satisfies Prisma.UserWhereInput;
    const enSecretaria = { ...todas, finalizaEnSecretariaDesde: { not: null } } satisfies Prisma.UserWhereInput;
    const where = query.lista === 'secretaria' ? enSecretaria : query.lista === 'atender' ? porAtender : todas;

    const [data, total, cuantasPorAtender, cuantasEnSecretaria] = await db.$transaction([
      db.user.findMany({
        where,
        select: {
          id: true, email: true, dni: true, tipoDocumento: true, nombre: true, apellidos: true, telefono: true,
          direccion: true, poblacion: true, codigoPostal: true, active: true, createdAt: true, role: true, diceQueYaEsHermano: true,
          finalizaEnSecretariaDesde: true,
          hermanos: {
            where: FICHA_PENDIENTE,
            select: HERMANO_SAFE_SELECT
          },
          altasFamiliares: {
            where: { active: false, hermanos: { some: FICHA_PENDIENTE } },
            orderBy: { id: 'asc' },
            select: {
              id: true, email: true, nombre: true, apellidos: true, altaFamiliarParentesco: true,
              altaCompletadaEn: true, invitacionCaducaEn: true, invitadoEn: true,
              hermanos: { where: FICHA_PENDIENTE, select: HERMANO_SAFE_SELECT },
            },
          },
        },
        orderBy: [
          { createdAt: 'asc' },
          { id: 'asc' } // Desempate: dos altas registradas en el mismo segundo —una familia
                        // que se apunta seguida desde el mismo formulario, o una siembra que
                        // las inserta de golpe— comparten `createdAt` y MariaDB las ordenaría
                        // a su antojo: una saldría en dos páginas y otra en ninguna.
        ],
        skip: paginacion.skip,
        take: paginacion.take
      }),
      db.user.count({ where }),
      db.user.count({ where: porAtender }),
      db.user.count({ where: enSecretaria }),
    ]);

    const ahora = new Date();
    const familias = data.map(({ altasFamiliares, ...cuenta }) => ({
      ...cuenta,
      familiares: altasFamiliares.map(({ invitacionCaducaEn, invitadoEn, ...familiar }) => ({
        ...familiar,
        invitadoEn,
        estado: estadoDelInvitado({ altaCompletadaEn: familiar.altaCompletadaEn, invitacionCaducaEn, invitadoEn }, ahora),
      })),
    }));

    return {
      ...respuestaPaginada(familias, total, paginacion),
      porAtender: cuantasPorAtender,
      enSecretaria: cuantasEnSecretaria,
      reactivaciones: await SolicitudesService.getReactivacionesPedidas(),
      // Las altas con un DNI ya registrado: sin paginar, como las de volver.
      retenidas: await AltasRetenidasService.listar(),
    };
  }

  /**
   * Quien se dio de baja y ha pedido volver desde la web.
   *
   * No son solicitudes de alta: su ficha ya estuvo en el censo y conserva su
   * `fechaBaja`, así que el `where` de arriba no las ve. Van aparte en la misma
   * respuesta porque Secretaría las atiende en la misma pantalla, pero con otro
   * botón: estas se resuelven con `reactivarHermano`, que les devuelve número
   * nuevo, no con `aprobarSolicitud`.
   *
   * Sin paginar a propósito: son pocas y conviene verlas todas de un vistazo.
   */
  static async getReactivacionesPedidas() {
    return db.hermano.findMany({
      where: { reactivacionSolicitada: { not: null } },
      orderBy: [{ reactivacionSolicitada: 'asc' }, { id: 'asc' }],
      select: {
        id: true, nombre: true, apellidos: true, dni: true, tipoDocumento: true, email: true,
        fechaBaja: true, reactivacionSolicitada: true,
      },
    });
  }

  /**
   * Secretaría descarta una petición de volver: la marca se quita y la ficha
   * sigue de baja, como estaba. No se borra nada, porque la ficha tiene
   * historia (recibos, papeletas) aunque su dueño ya no esté.
   */
  static async descartarReactivacion(hermanoId: number, meta?: MetaDeAuditoria) {
    const { count } = await db.hermano.updateMany({
      where: { id: hermanoId, reactivacionSolicitada: { not: null } },
      data: { reactivacionSolicitada: null },
    });
    if (count === 0) throw new NotFoundError('Esa petición de reactivación ya no está.');

    await AuditoriaService.log(ACCIONES_AUDITORIA.REACTIVACION_DESCARTAR, meta ?? {}, 'hermano', hermanoId, {
      despues: { peticionDeVuelta: 'descartada' },
    });
    return { message: 'Petición descartada. La ficha sigue de baja.' };
  }

  /**
   * Aparta una solicitud en «Finalizar en Secretaría» (o la devuelve a las que
   * hay por atender). No aprueba ni rechaza nada y no escribe a nadie: la
   * persona sigue pendiente, solo cambia de lista.
   */
  static async finalizarEnSecretaria(userId: number, apartar: boolean, meta?: MetaDeAuditoria) {
    // Primero se busca y luego se escribe por id: con las relaciones de este
    // `where` dentro de un `updateMany`, MariaDB falla («User.id does not exist»).
    const pendiente = await db.user.findFirst({
      where: { id: userId, ...SolicitudesService.dondeSolicitudPendiente() }, select: { id: true },
    });
    const { count } = pendiente
      ? await db.user.updateMany({ where: { id: userId }, data: { finalizaEnSecretariaDesde: apartar ? new Date() : null } })
      : { count: 0 };
    if (count === 0) throw new NotFoundError('Esa solicitud ya no está pendiente: puede que otra persona la haya atendido.');

    await AuditoriaService.log(
      apartar ? ACCIONES_AUDITORIA.SOLICITUD_A_SECRETARIA : ACCIONES_AUDITORIA.SOLICITUD_POR_ATENDER, meta ?? {}, 'user', userId,
    );
    return { message: apartar ? 'Queda para finalizar en Secretaría.' : 'Vuelve a estar por atender.' };
  }

  static async aprobarSolicitud(userId: number, meta?: MetaDeAuditoria) {
    const user = await db.user.findUnique({
      where: { id: userId },
      include: { hermanos: { where: FICHA_PENDIENTE, select: { id: true, esTitular: true, sexo: true, nombre: true, apellidos: true } } } // Solo las fichas pendientes
    });

    if (!user) throw new NotFoundError(HERMANO_ERRORS.USER_NOT_FOUND);
    if (user.hermanos.length === 0) {
      throw new HttpError(user.active ? HERMANO_ERRORS.NOTHING_TO_APPROVE : HERMANO_ERRORS.ALREADY_ACTIVE);
    }
    // Lo suyo (bautismo, consentimiento, contraseña) lo pone el invitado: sin
    // eso no entra en el censo, lo apruebe quien lo apruebe.
    if (!user.active && user.altaFamiliarDeId !== null && !user.altaCompletadaEn) {
      throw new HttpError(`${user.nombre} aún no ha completado sus datos: no se puede aprobar hasta que lo haga.`, 409);
    }

    const fechaAlta = new Date();
    // Con el número oculto, el alta entra sin él y lo pone Secretaría a mano:
    // el número que se diese ahora no casaría con el que lleva el Grupo.
    const conNumero = await NumeroVisibleService.leer();
    const { aprobadas, cuentaActivada } = await transaccionReintentable(async (tx) => {
      // Las fichas se vuelven a leer DENTRO de la transacción: con dos clics
      // seguidos en «Aprobar», la segunda petición no debe numerar otra vez las
      // que la primera ya aprobó (antes, número saltado o un 500).
      const pendientes = await tx.hermano.findMany({
        where: { userId, ...FICHA_PENDIENTE },
        orderBy: { id: 'asc' },
        select: { id: true }
      });

      // A cada ficha pendiente le damos de alta y, si se enseñan, un número consecutivo.
      // (Las fichas ya activas no se tocan: no se les reasigna número.)
      const hechas: { id: number; numeroHermano: number | null }[] = [];
      for (const { id } of pendientes) {
        const nextNum = conNumero ? await getNextNumeroHermano(tx) : null;
        // El estado en el `where` es la segunda red: si otra petición la aprobó
        // entre la lectura y esta escritura, no se toca (count = 0).
        const { count } = await tx.hermano.updateMany({
          where: { id, ...FICHA_PENDIENTE },
          data: { activo: true, fechaAlta, numeroHermano: nextNum }
        });
        if (count === 1) hechas.push({ id, numeroHermano: nextNum });
      }
      if (hechas.length === 0) throw new HttpError(HERMANO_ERRORS.NOTHING_TO_APPROVE);

      const cuenta = await tx.user.findUnique({ where: { id: userId }, select: { active: true } });
      if (cuenta && !cuenta.active) {
        await tx.user.update({ where: { id: userId }, data: { active: true } });
      }
      return { aprobadas: hechas, cuentaActivada: !!cuenta && !cuenta.active };
    });

    // Auditoría tras confirmar: alta oficial de miembros (trámite de Secretaría)
    await AuditoriaService.log(ACCIONES_AUDITORIA.SOLICITUD_APROBAR, meta ?? {}, 'user', userId, {
      antes: { cuentaActiva: !cuentaActivada, fichasPendientes: aprobadas.map((f) => f.id) },
      despues: { cuentaActiva: true, fichasAprobadas: aprobadas }
    });

    // Aviso al hermano, fuera de la transacción y con catch: aprobar no puede
    // deshacerse porque falle un correo (el fallo queda en la auditoría como
    // EMAIL_FALLIDO). Antes esta operación era muda y el hermano no se enteraba
    // ni de su alta ni de su número.
    EmailService.enviarAprobacionSolicitud(
      user.email,
      user.nombre,
      aprobadas.flatMap((f) => {
        const ficha = user.hermanos.find((h) => h.id === f.id);
        return ficha ? [{ nombre: ficha.nombre, apellidos: ficha.apellidos, numeroHermano: f.numeroHermano }] : [];
      }),
      user.hermanos.find((h) => h.esTitular)?.sexo
    ).catch((err) => console.error('Error enviando el aviso de aprobación:', err));

    return {
      message: conNumero
        ? 'Solicitud aprobada. Los perfiles ya son oficiales y tienen número de hermano asignado.'
        : 'Solicitud aprobada. Los perfiles ya son oficiales; el número de hermano queda por poner.',
    };
  }

  /**
   * Aprueba la solicitud de una familia: lo pendiente de la cuenta que la
   * mandó y a cada adulto invitado que ya completó lo suyo. Con
   * `soloListas: false` (lo normal), si alguno aún no ha completado no se
   * aprueba nada y se dice quién falta; con `true`, se aprueba a los listos y
   * los demás siguen esperando.
   */
  static async aprobarFamilia(userId: number, { soloListas = false }: { soloListas?: boolean } = {}, meta?: MetaDeAuditoria) {
    const cuenta = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true, active: true, altaFamiliarDeId: true, altaCompletadaEn: true,
        hermanos: { where: FICHA_PENDIENTE, select: { id: true } },
        altasFamiliares: {
          where: { active: false, hermanos: { some: FICHA_PENDIENTE } },
          orderBy: { id: 'asc' },
          select: { id: true, nombre: true, altaCompletadaEn: true },
        },
      },
    });
    if (!cuenta) throw new NotFoundError(HERMANO_ERRORS.USER_NOT_FOUND);
    const faltan = cuenta.altasFamiliares.filter((f) => !f.altaCompletadaEn);
    if (faltan.length > 0 && !soloListas) {
      const quienes = faltan.map((f) => f.nombre).join(', ');
      throw new HttpError(`Falta que complete sus datos: ${quienes}. Aprueba solo a los que están listos o espera.`, 409);
    }
    const listos = cuenta.altasFamiliares.filter((f) => f.altaCompletadaEn);
    if (cuenta.hermanos.length === 0 && listos.length === 0) throw new HttpError(HERMANO_ERRORS.NOTHING_TO_APPROVE);

    let aprobadas = 0;
    if (cuenta.hermanos.length > 0) { await SolicitudesService.aprobarSolicitud(cuenta.id, meta); aprobadas += 1; }
    for (const familiar of listos) { await SolicitudesService.aprobarSolicitud(familiar.id, meta); aprobadas += 1; }

    return {
      message: faltan.length > 0
        ? `Aprobados los que estaban listos. Siguen esperando sus datos: ${faltan.map((f) => f.nombre).join(', ')}.`
        : 'Solicitud aprobada. Los perfiles ya son oficiales y tienen número de hermano asignado.',
      cuentas: aprobadas,
    };
  }

  /**
   * Rechaza a una persona de una solicitud, no a la familia entera.
   *
   * - Un adulto invitado: su cuenta nunca estuvo en el censo y se borra entera
   *   (`rechazarSolicitud`, que le avisa).
   * - La última ficha pendiente de una cuenta nunca aprobada: lo mismo.
   * - Cualquier otra (un menor, o el titular de una cuenta que sigue para
   *   gestionar a sus menores): solo esa ficha. Sin correo: Secretaría habla
   *   con la familia.
   */
  static async rechazarPersona(hermanoId: number, meta?: MetaDeAuditoria) {
    const ficha = await db.hermano.findFirst({
      where: { id: hermanoId, ...FICHA_PENDIENTE },
      select: {
        id: true, foto: true, certificadoBautismo: true, userId: true,
        user: { select: { id: true, active: true, role: true, altaFamiliarDeId: true, hermanos: { select: { id: true, activo: true, fechaBaja: true } } } },
      },
    });
    if (!ficha || !ficha.user) throw new NotFoundError('Esa ficha ya no está pendiente: puede que otra persona la haya atendido.');
    const cuenta = ficha.user;
    const otras = cuenta.hermanos.filter((h) => h.id !== ficha.id);
    const cuentaNuncaAprobada = !cuenta.active && !esCuentaStaff(cuenta.role) && cuenta.hermanos.every((h) => !h.activo && h.fechaBaja === null);
    if (cuentaNuncaAprobada && (cuenta.altaFamiliarDeId !== null || otras.length === 0)) {
      return SolicitudesService.rechazarSolicitud(cuenta.id, meta);
    }

    const { count } = await db.hermano.deleteMany({ where: { id: ficha.id, ...FICHA_PENDIENTE } });
    if (count === 0) throw new NotFoundError('Esa ficha ya no está pendiente: puede que otra persona la haya atendido.');
    await borrarDocumentosPrivados(documentosDe([ficha]));
    // Solo ids: guardar el nombre desharía el borrado.
    await AuditoriaService.log(ACCIONES_AUDITORIA.SOLICITUD_RECHAZAR_PERSONA, meta ?? {}, 'hermano', ficha.id, { cuenta: cuenta.id });
    return { message: 'Rechazada y borrada. El resto de la solicitud sigue pendiente.' };
  }

  /**
   * REORDENACIÓN DEL CENSO (Proceso anual de Secretaría)
   * Asigna un nuevo número correlativo a todos los hermanos activos
   * basándose estrictamente en su fecha de alta (antigüedad).
   */
  static async reordenarCenso(meta?: MetaDeAuditoria) {
    // Todo en UNA transacción para que, si falla a la mitad, no quede el censo corrupto.
    // `transaccionReintentable` (no `db.$transaction` a pelo): un reordenamiento
    // toca a todo el censo activo, y con eso hay más ocasión de chocar con una
    // aprobación o una baja que esté firmando a la vez.
    //
    // Las dos lecturas van DENTRO del cuerpo, y con `tx`: el cuerpo se reintenta,
    // y con la foto tomada fuera el reintento renumeraba sobre una realidad que
    // ya había cambiado. Quien entrase en el censo entre la lectura y el reintento
    // se comía el `numeroHermano: null` del `updateMany` de abajo, no estaba en la
    // lista que reparte 1..N, nadie le reasignaba número y el reintento confirmaba
    // una ficha `activo: true` sin número: el estado que el censo declara imposible.
    // Leyendo dentro, cada intento parte del censo real del momento.
    const { hermanosActivos, inactivosConNumero } = await transaccionReintentable(async (tx) => {
      // 1. TODOS los hermanos activos, ordenados por fecha de alta (los más antiguos primero)
      const hermanosActivos = await tx.hermano.findMany({
        where: { activo: true },
        orderBy: [{ fechaAlta: 'asc' }, { id: 'asc' }],
        select: { id: true, numeroHermano: true } // Traemos lo mínimo para no saturar la memoria
      });

      // Lanzar aquí aborta la transacción sin tocar nada, y el error sale del
      // servicio igual que cuando la lectura estaba fuera: un `HttpError` no es
      // P2002 ni un conflicto transitorio, así que `esChoqueReintentable` no lo
      // toma por un choque y no lo repite (fijado en test/numero-hermano.test.ts).
      if (hermanosActivos.length === 0) {
        throw new HttpError('No hay hermanos activos en el censo para reordenar.');
      }

      // Fichas fuera del censo que aún conservan número (bajas familiares de antes
      // de que se liberara): la reordenación se lo quita, y eso también se anota.
      const inactivosConNumero = await tx.hermano.findMany({
        where: { activo: false, numeroHermano: { not: null } },
        select: { id: true, numeroHermano: true }
      });

      // numeroHermano es @unique y MySQL comprueba el índice por sentencia: si asignamos
      // 1..N directamente, el primer número ya ocupado por otro hermano lanza P2002.
      // Solución: liberamos TODOS los números primero (NULL no colisiona) y luego asignamos.
      await tx.hermano.updateMany({ data: { numeroHermano: null } });

      for (let index = 0; index < hermanosActivos.length; index++) {
        await tx.hermano.update({
          where: { id: hermanosActivos[index].id },
          data: { numeroHermano: index + 1 }
        });
      }

      // Las dos listas salen para la auditoría y el recuento de abajo: son la foto
      // del intento que de verdad se confirmó, no la de una lectura anterior.
      return { hermanosActivos, inactivosConNumero };
    }, { timeout: 60_000 }); // Censos grandes: damos margen a la transacción

    // Auditoría tras confirmar: renumeración completa del censo (operación
    // delicada). Solo los números que cambian, con el de antes y el de después.
    const antes: Record<string, number | null> = {};
    const despues: Record<string, number | null> = {};
    hermanosActivos.forEach((h, index) => {
      if (h.numeroHermano !== index + 1) {
        antes[`hermano #${h.id}`] = h.numeroHermano;
        despues[`hermano #${h.id}`] = index + 1;
      }
    });
    for (const h of inactivosConNumero) {
      antes[`hermano #${h.id}`] = h.numeroHermano;
      despues[`hermano #${h.id}`] = null;
    }
    await AuditoriaService.log(ACCIONES_AUDITORIA.CENSO_REORDENAR, meta ?? {}, 'hermano', `total:${hermanosActivos.length}`, {
      totalProcesados: hermanosActivos.length,
      antes,
      despues
    });

    return {
      message: 'Censo reordenado con éxito.',
      totalProcesados: hermanosActivos.length
    };
  }

  /**
   * Da número de hermano a las fichas activas que no lo tienen, por antigüedad.
   *
   * No renumera a nadie: quien ya tiene número lo conserva, porque lleva
   * décadas con él y el censo real llega con su numeración hecha. Esto cierra
   * huecos, no reordena; para reordenar está `reordenarCenso`.
   *
   * Se lanza a mano desde Secretaría y no en el arranque del servidor: asignar
   * números es una decisión suya y tiene que quedar en la auditoría con quién
   * la tomó.
   */
  static async cerrarHuecosDeNumero(meta?: MetaDeAuditoria) {
    const asignados = await transaccionReintentable(async (tx) => {
      const sinNumero = await tx.hermano.findMany({
        where: { activo: true, numeroHermano: null },
        // Por antigüedad real. `id` desempata: dos altas del mismo día dejarían
        // el orden a merced de MariaDB y el resultado no sería repetible.
        orderBy: [{ fechaAlta: 'asc' }, { id: 'asc' }],
        select: { id: true }
      });
      if (sinNumero.length === 0) return [];

      let siguiente = await getNextNumeroHermano(tx);
      const hechas: { id: number; numeroHermano: number }[] = [];
      for (const { id } of sinNumero) {
        await tx.hermano.update({ where: { id }, data: { numeroHermano: siguiente } });
        hechas.push({ id, numeroHermano: siguiente });
        siguiente += 1;
      }
      return hechas;
    // Margen largo, como `reordenarCenso` (misma cifra, mismo motivo: «Censos
    // grandes: damos margen a la transacción»). Esta función existe para el
    // censo real que se va a importar, que puede traer cientos de fichas sin
    // número: un `update` por ficha, cada uno un viaje de ida y vuelta, agota
    // de sobra los 5 s por defecto de Prisma. Y si agota el timeout, Prisma
    // deshace TODO y no hay nada que reintentar (no es de los errores que
    // repite `esChoqueReintentable`), así que volver a pulsar fallaría igual.
    // `reactivarHermano` y `aprobarSolicitud` tocan una sola ficha cada vez y
    // no lo necesitan.
    }, { timeout: 60_000 });

    if (asignados.length > 0) {
      await AuditoriaService.log(ACCIONES_AUDITORIA.CENSO_CERRAR_HUECOS, meta ?? {}, 'hermano', `total:${asignados.length}`, { asignados });
    }
    return { asignados };
  }

  static async rechazarSolicitud(userId: number, meta?: MetaDeAuditoria) {
    // El email y el nombre se leen AQUÍ y no después: cuando la cuenta nunca
    // llegó a aprobarse, la transacción de abajo la borra entera y ya no hay a
    // quién escribir ni cómo llamarle.
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { role: true, email: true, nombre: true, hermanos: { where: { esTitular: true }, select: { sexo: true }, take: 1 } }
    });
    if (!user) throw new NotFoundError(HERMANO_ERRORS.USER_NOT_FOUND);
    // SEGURIDAD: jamás se borra una cuenta del staff desde el panel de
    // solicitudes. Sí se rechazan sus fichas pendientes (el hijo que apuntó un
    // cargo): la cuenta se queda siempre, como la de un hermano ya aprobado.
    const conservarCuenta = esCuentaStaff(user.role);

    const resultado = await transaccionReintentable(async (tx) => {
      // Se relee dentro de la transacción: con dos clics seguidos, la segunda
      // petición tiene que ver lo que ya borró la primera.
      const cuenta = await tx.user.findUnique({
        where: { id: userId },
        select: { active: true, hermanos: { select: { id: true, activo: true, fechaBaja: true, foto: true, certificadoBautismo: true } } }
      });
      if (!cuenta) throw new NotFoundError(HERMANO_ERRORS.USER_NOT_FOUND);

      const fichasPendientes = cuenta.hermanos.filter((h) => !h.activo && h.fechaBaja === null);
      const pendientes = fichasPendientes.map((h) => h.id);
      // La foto y el certificado de quien no entra no se guardan: se borran al terminar.
      const documentos = documentosDe(fichasPendientes);
      // Una cuenta con alguna ficha que llegó a estar en el censo (activa o de
      // baja) tiene historia —recibos, papeletas— aunque hoy esté bloqueada: se
      // rechazan sus fichas pendientes y la cuenta se queda.
      const tuvoAlta = cuenta.hermanos.length > pendientes.length;

      if (cuenta.active || tuvoAlta || conservarCuenta) {
        // Cuenta ya aprobada: solo se eliminan las fichas pendientes, la cuenta sigue viva
        if (pendientes.length === 0) throw new HttpError(HERMANO_ERRORS.CANNOT_DELETE_ACTIVE);
        await tx.hermano.deleteMany({ where: { id: { in: pendientes }, ...FICHA_PENDIENTE } });
        return {
          cuentaAprobada: cuenta.active, cuentaEliminada: false, fichas: pendientes, documentos,
          message: 'Perfiles pendientes rechazados y eliminados. La cuenta del usuario se mantiene.'
        };
      }

      // Cuenta nunca aprobada: se elimina por completo
      await tx.hermano.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
      return {
        cuentaAprobada: false, cuentaEliminada: true, fichas: pendientes, documentos,
        message: 'Solicitud rechazada y eliminada definitivamente.'
      };
    });

    await borrarDocumentosPrivados(resultado.documentos);

    // Auditoría tras confirmar: borrado definitivo de datos personales (solicitud
    // rechazada). Solo ids: guardar aquí el nombre desharía el borrado.
    await AuditoriaService.log(ACCIONES_AUDITORIA.SOLICITUD_RECHAZAR, meta ?? {}, 'user', userId, {
      antes: { cuentaAprobada: resultado.cuentaAprobada, fichasPendientes: resultado.fichas },
      despues: { cuentaEliminada: resultado.cuentaEliminada, fichasEliminadas: resultado.fichas }
    });

    // Aviso con los datos leídos antes del borrado. Fuera de la transacción y
    // con catch: el rechazo ya está escrito y un correo no puede deshacerlo.
    EmailService.enviarBajaORechazo(user.email, user.nombre, 'rechazo', false, user.hermanos[0]?.sexo)
      .catch((err) => console.error('Error enviando el aviso de rechazo:', err));

    return { message: resultado.message };
  }
}
