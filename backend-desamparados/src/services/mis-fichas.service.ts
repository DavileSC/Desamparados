import db from '../config/db';
import { EstadoPago, Prisma, TipoRecibo } from '@prisma/client';
import { AuditoriaService, ACCIONES_AUDITORIA, MetaDeAuditoria } from './auditoria.service';
import { HttpError, NotFoundError } from '../utils/error.handle';
import { sanearPaginacion, respuestaPaginada } from '../domain/paginacion.js';
import {
  HERMANO_ERRORS, USER_EDITABLE_FIELDS, emanciparFicha,
  esCuentaStaff, prepareUpdateData, sinFechasDelMismoDia,
  transaccionReintentable,
} from './hermanos/comunes.js';
import { encrypt } from '../utils/bcrypt.handle';
import { comprobarPagoDelAlta } from './pago-del-alta.js';
import { ModulosService } from './modulos.service.js';
import { FichaPropiaDto, UpdateHermanoDto, EmancipateHermanoDto } from '../dtos/hermano.dto';
import { comprobarBautismo, comprobarEsAdulto, comprobarEsMenor, diaDeHoy, instanteDeDia } from '../domain/fechas-hermano';
import { diferenciasFicha, valorParaAuditoria } from '../domain/cambios-ficha';
import { apellidosTrasCambio, partirApellidos } from '../domain/apellidos.js';
import { enmascararIban } from '../domain/iban.js';
import { fechaYHoraParaCorreo } from '../domain/fecha-y-hora.js';
import { EmailService } from './email.service.js';
import { renuevaMandato } from '../domain/sepa.js';
import { borrarDocumentosPrivados, documentosDe } from '../utils/documentos-privados.js';
import { PapeletasService, type SolicitudConRecibo } from './procesion/papeletas.service.js';
import { idCategoriaDevoluciones } from './recibos/comunes.js';
import { ContadorFallos } from '../utils/contador-fallos.js';
import { NumeroVisibleService, sinNumeroNiPuestoSiOculto } from './numero-visible.service.js';

const UN_DIA = 24 * 60 * 60 * 1000;

/**
 * Lo que se responde cuando el DNI de una ficha del área de hermanos ya es de
 * otra ficha. Antes decía «Ese DNI ya está registrado», y «Mi familia» servía
 * para averiguar quién está en el censo probando DNI. No lo confirma: deja el
 * caso a Secretaría, que lo ve en la auditoría.
 */
export const MENSAJE_FECHA_DE_SECRETARIA = 'La fecha de nacimiento de una ficha a cargo ya aprobada la corrige Secretaría.';

export const MENSAJE_DNI_NO_GUARDADO = 'No se ha podido guardar ese DNI. Si es correcto, habla con Secretaría.';

/**
 * Cuántos DNI puede escribir una cuenta en sus fichas al día, salgan bien o
 * mal: también un DNI que se guarda dice algo (que no estaba en el censo). Una
 * familia que apunta a sus hijos no llega ni de lejos.
 */
const intentosDeDni = new ContadorFallos({ nombre: 'dni-desde-el-area', maxFallos: 10, bloqueoMs: UN_DIA, ventanaMs: UN_DIA, tope: 10_000 });

/** Cuenta un DNI escrito desde el área de hermanos y frena a quien escribe demasiados. */
export async function contarIntentoDeDni(userId: number) {
  const clave = String(userId);
  if ((await intentosDeDni.restanteBloqueo(clave)) > 0) {
    throw new HttpError('Has cambiado demasiados DNI por hoy. Si necesitas corregir alguno, habla con Secretaría.', 429);
  }
  await intentosDeDni.registrarFallo(clave);
}

/**
 * Que el DNI no sea ya de otra ficha, sin decirlo. El choque queda en la
 * auditoría, con la ficha con la que choca, para que Secretaría lo resuelva.
 */
export async function exigirDniLibreSinDelatar(dni: string, exceptoId: number | null, meta: MetaDeAuditoria | undefined) {
  const otra = await db.hermano.findFirst({
    where: { dni, ...(exceptoId !== null ? { id: { not: exceptoId } } : {}) },
    select: { id: true },
  });
  if (!otra) return;
  await AuditoriaService.log(ACCIONES_AUDITORIA.FAMILIAR_DNI_OCUPADO, meta ?? {}, 'hermano', exceptoId ?? undefined, {
    fichaConEseDni: otra.id,
  });
  throw new HttpError(MENSAJE_DNI_NO_GUARDADO);
}

/**
 * Las fichas que cuelgan de una cuenta: la suya y las de quien tenga a su
 * cargo. Es lo que se ve y se toca desde «Mi perfil» y «Mi familia».
 *
 * Todo lo de aquí comprueba que la ficha sea de quien la pide (el `IfOwned`
 * de los nombres): es la puerta por la que un hermano podría llegar a la ficha de
 * otro cambiando un número en la URL.
 */
/** El aviso de la cuenta bancaria cambiada, al correo de la cuenta. Nunca lanza: el cambio ya está hecho. */
async function avisarCuentaBancariaCambiada(userId: number, ficha: string, cuenta: string | null) {
  try {
    const u = await db.user.findUnique({ where: { id: userId }, select: { email: true, nombre: true, hermanos: { where: { esTitular: true }, select: { sexo: true }, take: 1 } } });
    if (!u?.email) return;
    await EmailService.enviarCuentaBancariaCambiada(u.email, u.nombre, { ficha, cuenta, fecha: fechaYHoraParaCorreo(new Date()) }, u.hermanos[0]?.sexo ?? undefined);
  } catch (e) {
    console.error('No se ha podido avisar del cambio de cuenta bancaria', e);
  }
}

export class MisFichasService {

  static async getProfilesByUserId(userId: number, query: { page?: unknown; limit?: unknown } = {}) {
    const paginacion = sanearPaginacion(query);
    // Incluimos también las fichas pendientes de aprobación (activo:false sin fecha de baja)
    // para que el usuario vea que su familiar está "en trámite".
    const where = { userId, fechaBaja: null };

    const [data, total] = await db.$transaction([
      db.hermano.findMany({
        where,
        orderBy: [
          { fechaNacimiento: 'desc' },
          { id: 'asc' } // Desempate: con dos mellizos el orden quedaría a merced de MariaDB y
                        // una ficha podría salir en dos páginas y otra en ninguna.
        ],
        include: {
          recibos: { take: 1, orderBy: { year: 'desc' }, select: { year: true, estado: true } }
        },
        skip: paginacion.skip,
        take: paginacion.take,
      }),
      db.hermano.count({ where })
    ]);

    // Lo que sabe cada ficha de su cuota: cuánto es (la última que se le
    // emitió) y, si Tesorería ya mandó la remesa al banco, qué día se carga y
    // cuánto. Es el aviso previo que se ve siempre, además del correo.
    const ids = data.map((h) => h.id);
    const [cuotas, enElBanco, numeroVisible] = await Promise.all([
      db.recibo.findMany({
        where: { hermanoId: { in: ids }, tipo: TipoRecibo.CUOTA_HERMANO },
        orderBy: [{ year: 'desc' }, { id: 'desc' }],
        select: { hermanoId: true, year: true, importe: true },
      }),
      db.recibo.findMany({
        where: { hermanoId: { in: ids }, estado: EstadoPago.REMESADO, remesa: { fechaCobro: { gte: new Date(`${diaDeHoy()}T00:00:00Z`) } } },
        select: { hermanoId: true, importe: true, remesa: { select: { fechaCobro: true } } },
      }),
      NumeroVisibleService.leer(),
    ]);
    const cuotaDe = new Map<number, { year: number; importe: number }>();
    for (const c of cuotas) if (!cuotaDe.has(c.hermanoId)) cuotaDe.set(c.hermanoId, { year: c.year, importe: Number(c.importe) });
    const cargoDe = new Map<number, { fecha: string; importe: number }>();
    for (const r of enElBanco) {
      const fecha = r.remesa!.fechaCobro.toISOString().slice(0, 10);
      const antes = cargoDe.get(r.hermanoId);
      // Con dos remesas en el banco, la más próxima; dentro de ella, la suma de sus recibos.
      if (!antes || fecha < antes.fecha) cargoDe.set(r.hermanoId, { fecha, importe: Number(r.importe) });
      else if (fecha === antes.fecha) antes.importe += Number(r.importe);
    }

    // La cuenta bancaria nunca vuelve entera: basta para reconocerla. Para
    // cambiarla se escribe la nueva.
    const fichas = data.map(({ iban, ...ficha }) => ({
      ...sinNumeroNiPuestoSiOculto(ficha, numeroVisible),
      ibanEnmascarado: enmascararIban(iban),
      cuota: cuotaDe.get(ficha.id) ?? null,
      proximoCargo: cargoDe.get(ficha.id) ?? null,
    }));
    return respuestaPaginada(fichas, total, paginacion);
  }

  /**
   * Quien tiene cuenta sin ser hermano (la abrió para gestionar a otros) se
   * hace hermano él: su propia ficha, con el DNI de la cuenta. Nace pendiente y
   * Secretaría la ve en Solicitudes.
   *
   * Solo eso. A un familiar ya no se le apunta por aquí: va por el alta
   * familiar, con la cuota y la misma revisión que «Hazte hermano».
   */
  /**
   * Lo que la cuenta ya sabe de quien quiere hacerse hermano: el formulario lo
   * trae escrito, y el DNI no se puede cambiar (es como se sabe que la ficha es suya).
   */
  static async datosParaFichaPropia(userId: number) {
    const cuenta = await db.user.findUnique({
      where: { id: userId },
      select: { nombre: true, apellidos: true, dni: true, tipoDocumento: true, telefono: true, email: true, hermanos: { where: { esTitular: true }, select: { id: true }, take: 1 } },
    });
    if (!cuenta) throw new NotFoundError(HERMANO_ERRORS.MANAGER_NOT_FOUND);
    const { primerApellido, segundoApellido } = partirApellidos(cuenta.apellidos);
    return {
      nombre: cuenta.nombre, primerApellido: primerApellido ?? '', segundoApellido: segundoApellido ?? '',
      dni: cuenta.dni, tipoDocumento: cuenta.tipoDocumento, telefono: cuenta.telefono, email: cuenta.email, yaTieneFicha: cuenta.hermanos.length > 0,
    };
  }

  static async crearFichaPropia(userId: number, data: FichaPropiaDto, documentos: { foto?: string; certificadoBautismo?: string } = {}, meta?: MetaDeAuditoria) {
    const cuenta = await db.user.findUnique({
      where: { id: userId },
      select: { nombre: true, dni: true, tipoDocumento: true, apellidos: true, telefono: true, email: true, direccion: true, poblacion: true, codigoPostal: true, hermanos: { where: { esTitular: true }, select: { id: true }, take: 1 } },
    });
    if (!cuenta) throw new NotFoundError(HERMANO_ERRORS.MANAGER_NOT_FOUND);
    // Sin documento la cuenta está en su primer acceso, que bloquea el área: aquí
    // no debería llegar, pero que no sea un 400 que parezca un fallo del formulario.
    if (cuenta.dni === null) throw new HttpError('Termina primero tu primer acceso: tu cuenta aún no tiene documento.', 409);
    if (data.dni !== cuenta.dni) throw new HttpError('Para tu propia ficha hace falta tu DNI, el mismo de la cuenta.');
    if (cuenta.hermanos.length > 0) throw new HttpError('Ya tienes tu ficha en esta cuenta.', 409);

    await contarIntentoDeDni(userId);
    await exigirDniLibreSinDelatar(data.dni, null, meta);
    const nacimiento = new Date(data.fechaNacimiento);
    comprobarEsAdulto(nacimiento);
    // El bautismo no es obligatorio, como en «Hazte hermano».
    const bautismo = data.fechaBautismo ? instanteDeDia(data.fechaBautismo, 'fechaBautismo') : null;
    comprobarBautismo(nacimiento, bautismo);
    const pago = data.pago;
    const domiciliada = await comprobarPagoDelAlta(pago);
    // Como en el alta pública: vacío es «el propio hermano», y dar la cuenta es
    // autorizar el adeudo (la fecha del mandato SEPA).
    const cuota = !domiciliada || !pago
      ? { formaPagoPref: 'EFECTIVO' as const }
      : {
        formaPagoPref: 'DOMICILIACION' as const,
        iban: pago.iban,
        fechaMandato: new Date(),
        titularidadCuenta: pago.titularidad,
        titularCuenta: pago.titularidad === 'PROPIA' ? null : pago.titularCuenta!.trim(),
      };

    const creado = await db.hermano.create({
      data: {
        userId,
        esTitular: true,
        nombre: data.nombre,
        ...(apellidosTrasCambio(data) ?? partirApellidos(cuenta.apellidos)),
        dni: data.dni,
        // El documento es el de la cuenta (lo comprueba arriba): su tipo, también.
        tipoDocumento: cuenta.tipoDocumento,
        fechaNacimiento: nacimiento,
        telefono: data.telefono || cuenta.telefono,
        email: cuenta.email,
        direccion: cuenta.direccion,
        poblacion: cuenta.poblacion,
        codigoPostal: cuenta.codigoPostal,
        sexo: data.sexo,
        estadoCivil: data.estadoCivil,
        fechaBautismo: bautismo,
        lugarBautismo: data.lugarBautismo?.trim() || null,
        parroquiaBautismo: data.parroquiaBautismo?.trim() || null,
        autorizaImagen: data.autorizaImagen ?? false,
        boletin: data.boletin ?? false,
        ...cuota,
        foto: documentos.foto ?? null,
        certificadoBautismo: documentos.certificadoBautismo ?? null,
        // No entra en el censo hasta que Secretaría lo apruebe, como cualquier alta.
        activo: false,
      },
    });

    // Sin los datos personales: basta el id de la ficha para encontrarlos.
    await AuditoriaService.log(ACCIONES_AUDITORIA.FAMILIAR_CREAR, meta ?? {}, 'hermano', creado.id, {
      despues: { estado: 'pendiente', esTitular: true },
    });
    // Como cualquier alta: Secretaría se entera por correo, no solo si entra en Solicitudes.
    EmailService.enviarAvisoSolicitud({ nombre: data.nombre, apellidos: creado.apellidos, email: cuenta.email, fichas: 1, desdeSuCuenta: true })
      .catch((error) => console.error('Error avisando a Secretaría de la ficha propia:', error));
    return creado;
  }

  /**
   * La comprobación de propiedad de la ficha: propia o a cargo de la cuenta
   * (`userId`). Un adulto apuntado por otro tiene su propia cuenta y su ficha
   * cuelga de ella, no de quien lo apuntó (nota 19). Null si no es suya.
   */
  static fichaDeLaCuenta(hermanoId: number, managerUserId: number) {
    return db.hermano.findFirst({ where: { id: hermanoId, userId: managerUserId } });
  }

  static async updateProfileIfOwned(hermanoId: number, managerUserId: number, data: UpdateHermanoDto, meta?: MetaDeAuditoria) {
    const hermano = await MisFichasService.fichaDeLaCuenta(hermanoId, managerUserId);

    if (!hermano) return null; // Devolvemos null para que el Controller lance el 403 IDOR

    const dataToUpdate = sinFechasDelMismoDia(prepareUpdateData(data, USER_EDITABLE_FIELDS) as Record<string, unknown>, hermano);
    // La fecha de nacimiento de una ficha a cargo ya aprobada la corrige
    // Secretaría: cambiándola, el tutor hacía adulto a un menor para
    // emanciparlo (y con ello probar DNI y correos).
    if (dataToUpdate.fechaNacimiento !== undefined && hermano.activo && !hermano.esTitular) {
      throw new HttpError(MENSAJE_FECHA_DE_SECRETARIA, 409);
    }
    // Las mismas reglas que al apuntarla: la ficha propia es de un adulto y
    // la de alguien a cargo, de un menor. Sin esto, la edición deshacía lo
    // que el alta comprobó (un menor pendiente se hacía adulto antes de que
    // Secretaría lo viera; el titular podía quedarse con seis años).
    const nacimientoNuevo = dataToUpdate.fechaNacimiento instanceof Date ? dataToUpdate.fechaNacimiento : undefined;
    if (nacimientoNuevo) {
      if (hermano.esTitular) comprobarEsAdulto(nacimientoNuevo);
      else comprobarEsMenor(nacimientoNuevo, hermano.nombre);
    }
    // Sin remesas no se domicilia: la web ya no enseña la cuenta, pero la API
    // no guarda un IBAN que nadie va a cargar. Quitarlo sí se deja.
    const domicilia = dataToUpdate.formaPagoPref === 'DOMICILIACION' || (typeof dataToUpdate.iban === 'string' && dataToUpdate.iban !== '');
    if (domicilia && !(await ModulosService.activo('remesas'))) {
      throw new HttpError('La cuota se paga en Secretaría: aquí no se domicilia.');
    }
    // El bautismo, contra la fecha de nacimiento que quedará: la nueva o la
    // guardada. Solo si cambia alguna de las dos: una ficha antigua con datos
    // raros no se bloquea entera por corregirle el teléfono.
    const bautismoNuevo = dataToUpdate.fechaBautismo;
    if (nacimientoNuevo || bautismoNuevo instanceof Date) {
      comprobarBautismo(
        nacimientoNuevo ?? hermano.fechaNacimiento,
        bautismoNuevo !== undefined ? (bautismoNuevo as Date | null) : hermano.fechaBautismo,
      );
    }
    // La ficha del titular no es de nadie: no lleva parentesco.
    if (hermano.esTitular) delete dataToUpdate.parentesco;
    const apellidos = apellidosTrasCambio(data, hermano);
    if (apellidos) Object.assign(dataToUpdate, apellidos);
    // Domiciliar sin cuenta dejaría a Tesorería con un recibo que no puede cobrar.
    const forma = dataToUpdate.formaPagoPref ?? hermano.formaPagoPref;
    const cuenta = dataToUpdate.iban !== undefined ? dataToUpdate.iban : hermano.iban;
    if (forma === 'DOMICILIACION' && !cuenta) {
      throw new HttpError('Para domiciliar los recibos hace falta el IBAN de la cuenta.');
    }
    if (typeof dataToUpdate.dni === 'string' && dataToUpdate.dni !== hermano.dni) {
      await contarIntentoDeDni(managerUserId);
      await exigirDniLibreSinDelatar(dataToUpdate.dni, hermanoId, meta);
    }
    const detalles = diferenciasFicha(hermano, dataToUpdate);
    // Domiciliar o cambiar de cuenta es autorizar el adeudo de nuevo: la
    // remesa manda esta fecha como la de firma del mandato.
    if (renuevaMandato(hermano, { formaPagoPref: String(forma), iban: typeof cuenta === 'string' ? cuenta : null })) {
      dataToUpdate.fechaMandato = new Date();
    }

    const actualizado = await db.hermano.update({
      where: { id: hermanoId },
      data: dataToUpdate as Prisma.HermanoUpdateInput
    });

    // Auditoría tras confirmar: el hermano cambió datos de su ficha o de la de un familiar
    if (detalles) await AuditoriaService.log(ACCIONES_AUDITORIA.FAMILIAR_ACTUALIZAR, meta ?? {}, 'hermano', hermanoId, detalles);
    // Cambiar la cuenta de cargo es lo primero que haría quien entrara en una
    // cuenta ajena: se avisa al correo de la cuenta, por si no fue su dueño.
    const sinEspacios = (iban: unknown) => (typeof iban === 'string' ? iban.replace(/\s/g, '').toUpperCase() : '');
    if (dataToUpdate.iban !== undefined && sinEspacios(dataToUpdate.iban) !== sinEspacios(hermano.iban)) {
      void avisarCuentaBancariaCambiada(managerUserId, `${actualizado.nombre} ${actualizado.apellidos ?? ''}`.trim(), enmascararIban(actualizado.iban));
    }
    const { iban: cuentaGuardada, ...resto } = actualizado;
    return { ...sinNumeroNiPuestoSiOculto(resto, await NumeroVisibleService.leer()), ibanEnmascarado: enmascararIban(cuentaGuardada) };
  }

  /**
   * La familia retira un perfil desde el área de hermanos (Blindaje BOLA/IDOR).
   *
   * Dos casos distintos:
   * - Una SOLICITUD pendiente sin historial (nunca estuvo en el censo, sin
   *   recibos ni papeletas) se BORRA, igual que «Rechazar solicitud». Antes se le
   *   ponía fecha de baja y quedaba indistinguible de una baja real: el panel la
   *   contaba como alta y como baja.
   * - Cualquier otra ficha (activa, o pendiente con historial) se da de BAJA.
   */
  /**
   * Pone la foto o el certificado de bautismo de una ficha de la cuenta (el
   * fichero ya está comprobado y guardado). El anterior se borra del disco solo
   * después de guardar el nombre nuevo: si el borrado falla, se registra y la
   * respuesta sigue siendo buena. Null si la ficha no es de la cuenta.
   */
  static async ponerDocumento(hermanoId: number, managerUserId: number, campo: 'foto' | 'certificadoBautismo', nombre: string) {
    const hermano = await MisFichasService.fichaDeLaCuenta(hermanoId, managerUserId);
    if (!hermano) return null;
    const anterior = hermano[campo];
    await db.hermano.update({ where: { id: hermanoId }, data: { [campo]: nombre } });
    if (anterior && anterior !== nombre) await borrarDocumentosPrivados([anterior]);
    return { [campo]: nombre };
  }

  static async deleteProfileIfOwned(hermanoId: number, managerUserId: number, meta?: MetaDeAuditoria) {
    const check = await db.hermano.findFirst({
      where: { id: hermanoId, userId: managerUserId },
      include: { user: { select: { role: true, active: true } } }
    });

    if (!check) return null;
    // Una segunda baja reescribiría la fecha de la primera y borraría la historia.
    if (check.fechaBaja) throw new HttpError(HERMANO_ERRORS.PROFILE_ALREADY_DOWN);

    const fechaBaja = new Date();
    // Las categorías contables, antes de abrir la transacción (ver idCategoriaDeRecibos).
    const categoriaDevolucionesId = await idCategoriaDevoluciones();
    let canceladas: SolicitudConRecibo[] = [];
    const resultado = await transaccionReintentable(async (tx) => {
      // El estado y el historial se miran dentro de la transacción: con dos
      // clics seguidos, la segunda petición ve lo que ya hizo la primera.
      const actual = await tx.hermano.findFirst({
        where: { id: hermanoId, userId: managerUserId },
        select: {
          activo: true, fechaBaja: true, foto: true, certificadoBautismo: true,
          _count: { select: { recibos: true, papeletas: true, citas: true, transacciones: true, prendas: true } }
        }
      });
      if (!actual || actual.fechaBaja) throw new HttpError(HERMANO_ERRORS.PROFILE_ALREADY_DOWN);

      const pendiente = !actual.activo; // sin baja (visto arriba): el mismo criterio que FICHA_PENDIENTE
      const conHistorial = Object.values(actual._count).some((n) => n > 0);
      if (pendiente && !conHistorial) {
        await tx.hermano.delete({ where: { id: hermanoId } });
        // Retirar una solicitud no cambia nada de la cuenta: no se desactiva.
        return { retirada: true, cuentaDesactivada: false, documentos: documentosDe([actual]) };
      }

      // La baja familiar libera el número igual que la de secretaría
      // (darDeBajaHermano): una ficha de baja con número lo retenía sin estar en
      // el censo, y al reactivarla se le daba otro de todas formas. El estado va
      // en el `where` para que dos clics seguidos no den dos bajas.
      const { count } = await tx.hermano.updateMany({
        where: { id: hermanoId, fechaBaja: null },
        data: { activo: false, fechaBaja, numeroHermano: null, motivoBaja: 'VOLUNTARIA' }
      });
      if (count === 0) throw new HttpError(HERMANO_ERRORS.PROFILE_ALREADY_DOWN);
      // Lo que tenía pedido para salir y aún no ha pagado ni recogido.
      canceladas = await PapeletasService.cancelarSolicitudesDeBajaEnTransaccion(tx, [hermanoId], categoriaDevolucionesId);

      const restantes = await tx.hermano.count({
        where: { userId: managerUserId, activo: true }
      });

      // Solo las cuentas de hermano raso se desactivan al quedarse sin fichas.
      // Un ADMIN/SECRETARÍA que borra su propia ficha no debe perder el acceso al CMS.
      if (restantes === 0 && !esCuentaStaff(check.user.role)) {
        await tx.user.update({
          where: { id: managerUserId },
          data: { active: false }
        });
        return { retirada: false, cuentaDesactivada: true };
      }
      return { retirada: false, cuentaDesactivada: false };
    });

    if (resultado.retirada) {
      await borrarDocumentosPrivados(resultado.documentos ?? []);
      // Como en rechazarSolicitud: solo el estado, sin los datos de la ficha borrada.
      await AuditoriaService.log(ACCIONES_AUDITORIA.FAMILIAR_SOLICITUD_RETIRAR, meta ?? {}, 'hermano', hermanoId, {
        antes: { estado: 'pendiente' }, despues: { estado: 'eliminada' }
      });
      return { message: 'Solicitud retirada: el perfil pendiente se ha eliminado.' };
    }

    await AuditoriaService.log(ACCIONES_AUDITORIA.HERMANO_BAJA_FAMILIAR, meta ?? {}, 'hermano', hermanoId, {
      antes: { activo: check.activo, numeroHermano: check.numeroHermano, fechaBaja: null, cuentaActiva: check.user.active },
      despues: { activo: false, numeroHermano: null, fechaBaja: valorParaAuditoria(fechaBaja), cuentaActiva: check.user.active && !resultado.cuentaDesactivada }
    });
    await PapeletasService.registrarCanceladasPorBaja(canceladas, meta ?? {});

    return resultado.cuentaDesactivada
      ? { message: 'Perfil dado de baja. Usuario gestor desactivado.' }
      : { message: 'Perfil dado de baja correctamente.' };
  }


  /** El tutor emancipa a su dependiente y elige la contraseña. */
  static async emancipateProfile(hermanoId: number, managerUserId: number, dto: EmancipateHermanoDto, meta?: MetaDeAuditoria) {
    const hermano = await db.hermano.findFirst({
      where: { id: hermanoId, userId: managerUserId },
      include: { user: { select: { role: true } } }
    });
    if (!hermano) throw new HttpError(HERMANO_ERRORS.NOT_AUTHORIZED, 403);

    // Cada intento gasta uno de los DNI del día, también si solo cambia el
    // correo: los dos dicen si alguien tiene cuenta.
    await contarIntentoDeDni(managerUserId);
    if (dto.newDni && !hermano.dni) await exigirDniLibreSinDelatar(dto.newDni, hermanoId, meta);
    return await emanciparFicha(hermano, dto.newEmail, dto.newDni, await encrypt(dto.newPassword), false, meta, true, dto.newTipoDocumento);
  }
  /**
   * Tronco común de la emancipación: las reglas y la transacción son las mismas
   * venga de donde venga. Lo único que cambia entre los dos caminos es cómo
   * nace la contraseña de la cuenta nueva.
   */
}
