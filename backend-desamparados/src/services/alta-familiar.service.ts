import db from '../config/db';
import { Prisma } from '@prisma/client';
import { encrypt } from '../utils/bcrypt.handle';
import { HttpError, NotFoundError } from '../utils/error.handle';
import { comprobarPagoDelAlta } from './pago-del-alta.js';
import { hashDelTestigoDeRecuperacion } from './auth.service';
import { AuditoriaService, ACCIONES_AUDITORIA, type MetaDeAuditoria } from './auditoria.service';
import { comprobarBautismoDelAlta, RegistroService } from './registro.service';
import { tipoPorElNumero } from '../domain/documento-identidad.js';
import { contarIntentoDeDni, exigirDniLibreSinDelatar, MENSAJE_DNI_NO_GUARDADO } from './mis-fichas.service';
import { ESPERANDO_SUS_DATOS, invitarAdulto } from './alta-familiar/invitacion.js';
import { comprobarEsAdultoApuntado, instanteDeDia } from '../domain/fechas-hermano.js';
import { apellidosTrasCambio, partirApellidos } from '../domain/apellidos.js';
import { borrarDocumentosPrivados, documentosDe } from '../utils/documentos-privados.js';
import type { AdultoAltaDto, DocumentosDelAltaDto, MenorAltaDto, RegisterDto } from '../dtos/auth.dto';

const ENLACE_NO_VALIDO = 'El enlace no es válido o ha caducado. Pide a la Secretaría que te lo vuelva a enviar.';

/** Lo que pone el adulto invitado al completar su alta (ver `completarAltaInvitadaSchema`). */
export interface CompletarAltaDto {
  token: string;
  nombre: string;
  primerApellido: string;
  segundoApellido?: string;
  fechaNacimiento: string;
  sexo: 'HOMBRE' | 'MUJER';
  estadoCivil: 'SOLTERO' | 'CASADO' | 'PAREJA_DE_HECHO' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO';
  fechaBautismo?: string;
  lugarBautismo?: string;
  parroquiaBautismo?: string;
  password: string;
  aceptarPolitica: true;
  autorizaImagen?: boolean;
  boletin?: boolean;
}

export interface AltaDesdeLaCuentaDto {
  menores?: MenorAltaDto[];
  adultos?: AdultoAltaDto[];
  pago?: RegisterDto['pago'];
}

/** El enlace vigente de una cuenta que aún espera los datos de su dueño. */
const enlaceVigente = (token: string) => ({
  resetPasswordToken: hashDelTestigoDeRecuperacion(token),
  resetPasswordExpires: { gt: new Date() },
  ...ESPERANDO_SUS_DATOS,
});

/** «2026-03-14» de una fecha de la base, para el formulario. */
const dia = (fecha: Date | null) => (fecha ? fecha.toISOString().slice(0, 10) : null);

/**
 * El alta familiar: una familia entera en una solicitud.
 *
 * Los menores cuelgan de la cuenta de quien los apunta, como siempre. Cada
 * adulto tiene su propia cuenta (una por persona), nacida bloqueada y ligada a
 * la de quien lo apuntó (`altaFamiliarDeId`), y completa él lo suyo desde la
 * invitación: su bautismo, su foto, su consentimiento y su contraseña. Lo que
 * es suyo no lo acepta otro. Secretaría ve la familia junta en Solicitudes y
 * no aprueba a nadie que no haya completado.
 *
 * El alta por «Hazte hermano» la crea `RegistroService`; aquí, la que manda un
 * hermano desde su cuenta y lo que hace el invitado con su enlace.
 */
export class AltaFamiliarService {
  // --- El invitado -----------------------------------------------------------

  /**
   * Lo que escribió quien le apuntó, para que lo revise antes de completar.
   * Con el bautismo, el sexo y el estado civil desde el 03-12-2026, que ya se
   * piden en el alta: sin ellos, completar dejaba el bautismo en blanco
   * encima del que se había escrito.
   */
  static async datosDeLaInvitacion(token: string) {
    const cuenta = await db.user.findFirst({
      where: enlaceVigente(token),
      select: {
        email: true, dni: true, altaFamiliarParentesco: true,
        altaFamiliarDe: { select: { nombre: true, apellidos: true } },
        hermanos: {
          where: { esTitular: true },
          select: {
            nombre: true, primerApellido: true, segundoApellido: true, fechaNacimiento: true, sexo: true, estadoCivil: true,
            fechaBautismo: true, lugarBautismo: true, parroquiaBautismo: true, foto: true, certificadoBautismo: true,
          },
          take: 1,
        },
      },
    });
    const ficha = cuenta?.hermanos[0];
    if (!cuenta || !ficha) throw new HttpError(ENLACE_NO_VALIDO, 400);
    return {
      nombre: ficha.nombre,
      primerApellido: ficha.primerApellido ?? '',
      segundoApellido: ficha.segundoApellido ?? '',
      dni: cuenta.dni,
      email: cuenta.email,
      fechaNacimiento: dia(ficha.fechaNacimiento),
      sexo: ficha.sexo,
      estadoCivil: ficha.estadoCivil,
      fechaBautismo: ficha.fechaBautismo ? dia(ficha.fechaBautismo) : '',
      lugarBautismo: ficha.lugarBautismo ?? '',
      parroquiaBautismo: ficha.parroquiaBautismo ?? '',
      // Solo si ya los tiene: el nombre del fichero no sale de Secretaría.
      conFoto: Boolean(ficha.foto),
      conPartida: Boolean(ficha.certificadoBautismo),
      parentesco: cuenta.altaFamiliarParentesco,
      quien: cuenta.altaFamiliarDe ? `${cuenta.altaFamiliarDe.nombre} ${cuenta.altaFamiliarDe.apellidos}`.trim() : null,
    };
  }

  /**
   * Completa el alta: gasta el enlace, pone la contraseña y los datos de su
   * ficha, y la deja lista para que Secretaría la apruebe. La cuenta sigue
   * bloqueada hasta entonces, como la de cualquier alta: no se abre sesión.
   */
  static async completar(datos: CompletarAltaDto, documentos: { foto?: string; certificadoBautismo?: string }, meta: MetaDeAuditoria = {}) {
    const nacimiento = new Date(datos.fechaNacimiento);
    comprobarEsAdultoApuntado(nacimiento, datos.nombre);
    comprobarBautismoDelAlta(null, datos.fechaNacimiento, datos.fechaBautismo);
    // El bcrypt antes de la transacción: es lo lento.
    const password = await encrypt(datos.password);
    const apellidos = apellidosTrasCambio(datos)!;

    const userId = await db.$transaction(async (tx) => {
      const cuenta = await tx.user.findFirst({ where: enlaceVigente(datos.token), select: { id: true } });
      if (!cuenta) throw new HttpError(ENLACE_NO_VALIDO, 400);
      // El enlace se gasta en la misma sentencia que lo comprueba: dos
      // pestañas con el mismo correo no completan las dos.
      const { count } = await tx.user.updateMany({
        where: { id: cuenta.id, ...enlaceVigente(datos.token) },
        data: {
          password,
          resetPasswordToken: null,
          resetPasswordExpires: null,
          invitacionCaducaEn: null,
          contrasenaPuestaEn: new Date(),
          altaCompletadaEn: new Date(),
          nombre: datos.nombre,
          apellidos: apellidos.apellidos,
        },
      });
      if (count !== 1) throw new HttpError(ENLACE_NO_VALIDO, 400);
      await tx.hermano.updateMany({
        where: { userId: cuenta.id, esTitular: true, activo: false, fechaBaja: null },
        data: {
          nombre: datos.nombre,
          ...apellidos,
          fechaNacimiento: nacimiento,
          sexo: datos.sexo,
          estadoCivil: datos.estadoCivil,
          fechaBautismo: datos.fechaBautismo ? instanteDeDia(datos.fechaBautismo, 'fechaBautismo') : null,
          lugarBautismo: datos.lugarBautismo?.trim() || null,
          parroquiaBautismo: datos.parroquiaBautismo?.trim() || null,
          autorizaImagen: datos.autorizaImagen ?? false,
          boletin: datos.boletin ?? false,
          ...(documentos.foto ? { foto: documentos.foto } : {}),
          ...(documentos.certificadoBautismo ? { certificadoBautismo: documentos.certificadoBautismo } : {}),
        },
      });
      return cuenta.id;
    });

    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_INVITADA_COMPLETAR, { ...meta, userId }, 'user', userId, {
      despues: { estado: 'completada', foto: Boolean(documentos.foto), certificado: Boolean(documentos.certificadoBautismo) },
    });
    return { message: 'Listo. Tu parte del alta ya está: la Secretaría la revisará con la de tu familia y te escribirá al aprobarla.' };
  }

  /**
   * El invitado no quiere hacerse hermano: se borran su cuenta y su ficha, que
   * nunca llegaron a estar en el censo. El resto de la familia sigue.
   */
  static async renunciar(token: string, meta: MetaDeAuditoria = {}) {
    const resultado = await db.$transaction(async (tx) => {
      const cuenta = await tx.user.findFirst({
        where: enlaceVigente(token),
        select: { id: true, hermanos: { select: { id: true, activo: true, fechaBaja: true, foto: true, certificadoBautismo: true } } },
      });
      if (!cuenta) throw new HttpError(ENLACE_NO_VALIDO, 400);
      // Una cuenta con alguna ficha que estuvo en el censo tiene historia: no
      // es la de un invitado. No debería pasar; si pasa, que lo vea Secretaría.
      if (cuenta.hermanos.some((h) => h.activo || h.fechaBaja)) throw new HttpError(ENLACE_NO_VALIDO, 400);
      await tx.hermano.deleteMany({ where: { userId: cuenta.id } });
      await tx.user.delete({ where: { id: cuenta.id } });
      return { id: cuenta.id, documentos: documentosDe(cuenta.hermanos) };
    });
    await borrarDocumentosPrivados(resultado.documentos);
    // Solo el id: guardar el nombre desharía el borrado.
    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_INVITADA_RENUNCIAR, meta, 'user', resultado.id, {});
    return { message: 'Tus datos se han borrado. El resto de la solicitud sigue adelante.' };
  }

  // --- Desde la cuenta de un hermano -----------------------------------------

  /**
   * Un hermano apunta a familiares desde su cuenta. Es la misma solicitud que
   * «Hazte hermano» sin sus propios datos, que ya están: los menores, pendientes
   * en su cuenta; los adultos, con la suya propia y su invitación. Todo va a
   * Solicitudes y no entra en el censo hasta que Secretaría lo aprueba.
   *
   * Aquí sí hay sesión, así que un DNI ya registrado frena el alta como en el
   * resto del área de hermanos: con un mensaje que no dice con quién choca, el
   * choque en la auditoría y un tope de DNI al día.
   */
  static async altaDesdeLaCuenta(
    userId: number, { menores = [], adultos = [], pago }: AltaDesdeLaCuentaDto,
    documentos: Pick<DocumentosDelAltaDto, 'menores' | 'adultos'> = {}, meta: MetaDeAuditoria = {},
  ) {
    if (menores.length === 0 && adultos.length === 0) {
      throw new HttpError('Añade al menos a un familiar.');
    }
    const cuenta = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true, dni: true, email: true, nombre: true, apellidos: true, telefono: true, direccion: true, poblacion: true, codigoPostal: true,
        hermanos: { where: { esTitular: true }, select: { activo: true, provincia: true, comunidadAutonoma: true, pais: true }, take: 1 },
      },
    });
    if (!cuenta) throw new NotFoundError('No encontramos tu cuenta.');
    RegistroService.comprobarFamilia({ dni: cuenta.dni, email: cuenta.email }, menores, adultos);

    const domiciliada = await comprobarPagoDelAlta(pago);

    for (const dni of [...menores.map((m) => m.dni), ...adultos.map((a) => a.dni)].filter((d): d is string => Boolean(d))) {
      await contarIntentoDeDni(userId);
      await exigirDniLibreSinDelatar(dni, null, meta);
      // El de un adulto también estorba si ya es el de una cuenta.
      const deCuenta = await db.user.findFirst({ where: { dni }, select: { id: true } });
      if (deCuenta) {
        await AuditoriaService.log(ACCIONES_AUDITORIA.FAMILIAR_DNI_OCUPADO, meta, 'user', userId, { cuentaConEseDni: deCuenta.id });
        throw new HttpError(MENSAJE_DNI_NO_GUARDADO);
      }
    }
    const libres = await RegistroService.sinCorreosDeCuenta(adultos, documentos.adultos, meta);
    const conCorreoLibre = libres.adultos;

    const nombreDeQuienApunta = `${cuenta.nombre} ${cuenta.apellidos}`.trim();
    const esHermano = Boolean(cuenta.hermanos[0]?.activo);
    // La cuota de los familiares: «propia» es la cuenta de quien los apunta.
    const cuota = !domiciliada || !pago
      ? { formaPagoPref: 'EFECTIVO' as const }
      : {
        formaPagoPref: 'DOMICILIACION' as const,
        iban: pago.iban,
        fechaMandato: new Date(),
        titularidadCuenta: pago.titularidad === 'PROPIA' ? (esHermano ? 'FAMILIAR_HERMANO' as const : 'OTRA_PERSONA' as const) : pago.titularidad,
        titularCuenta: pago.titularidad === 'PROPIA' ? nombreDeQuienApunta : pago.titularCuenta!.trim(),
      };
    const contacto = {
      telefono: cuenta.telefono,
      direccion: cuenta.direccion,
      poblacion: cuenta.poblacion,
      codigoPostal: cuenta.codigoPostal,
      provincia: cuenta.hermanos[0]?.provincia ?? null,
      comunidadAutonoma: cuenta.hermanos[0]?.comunidadAutonoma ?? null,
      pais: cuenta.hermanos[0]?.pais ?? null,
    };
    const contrasenas = await RegistroService.contrasenasDeAdultos(conCorreoLibre);

    let creados;
    try {
      creados = await db.$transaction(async (tx) => {
        // Apartada en «Finalizar en Secretaría», los nuevos llegarían sin que nadie los viera.
        await tx.user.update({ where: { id: userId }, data: { finalizaEnSecretariaDesde: null } });
        for (const [i, menor] of menores.entries()) {
          await tx.hermano.create({
            data: {
              ...contacto,
              ...cuota,
              userId,
              esTitular: false,
              nombre: menor.nombre,
              // De un hijo se heredan si no vienen; de un sobrino o un ahijado, el formulario los pide.
              ...(apellidosTrasCambio(menor) ?? partirApellidos(cuenta.apellidos)),
              dni: menor.dni || null,
              tipoDocumento: menor.dni ? menor.tipoDocumento ?? tipoPorElNumero(menor.dni) : null,
              email: menor.email || cuenta.email,
              parentesco: menor.parentesco ?? null,
              fechaNacimiento: new Date(menor.fechaNacimiento),
              fechaBautismo: menor.fechaBautismo ? instanteDeDia(menor.fechaBautismo, 'fechaBautismo') : null,
              lugarBautismo: menor.lugarBautismo?.trim() || null,
              parroquiaBautismo: menor.parroquiaBautismo?.trim() || null,
              foto: documentos.menores?.[i]?.foto ?? null,
              certificadoBautismo: documentos.menores?.[i]?.certificadoBautismo ?? null,
              activo: false,
            },
          });
        }
        return RegistroService.crearAdultos(tx, userId, conCorreoLibre, contrasenas, contacto, cuota, libres.documentos);
      });
    } catch (error) {
      // Otra alta con el mismo DNI o correo que entró a la vez: el índice único la para.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new HttpError(MENSAJE_DNI_NO_GUARDADO);
      throw error;
    }

    RegistroService.avisarAdultos(creados);
    RegistroService.avisarASecretaria(cuenta.nombre, cuenta.apellidos, cuenta.email, menores.length + creados.length, true);
    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_FAMILIAR_DESDE_CUENTA, meta, 'user', userId, {
      despues: { menores: menores.length, adultos: creados.length },
    });
    return {
      message: 'Solicitud enviada. La Secretaría la revisará y verás a tus familiares «Pendiente de Secretaría» hasta que la apruebe.',
      menores: menores.length,
      adultos: creados.length,
    };
  }

  // --- Secretaría --------------------------------------------------------------

  /** Vuelve a mandar la invitación (la anterior deja de valer). */
  static async reenviar(userId: number, meta: MetaDeAuditoria = {}) {
    const espera = await db.user.findFirst({ where: { id: userId, ...ESPERANDO_SUS_DATOS }, select: { id: true } });
    if (!espera) throw new NotFoundError('Esa persona ya no espera su invitación: puede que ya la haya completado.');
    if (!(await invitarAdulto(userId))) {
      throw new HttpError('No se ha podido enviar el correo. Inténtalo de nuevo en un rato.', 502);
    }
    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_INVITACION_REENVIAR, meta, 'user', userId, {});
    return { message: 'Invitación enviada de nuevo. La anterior ya no vale.' };
  }
}
