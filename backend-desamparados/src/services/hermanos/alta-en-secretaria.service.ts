/**
 * El alta que hace Secretaría en CMS → Hermanos con la persona delante: un
 * adulto que se hace hermano (y los menores a su cargo, si los trae) o solo
 * menores con el adulto que los trae. Las fichas nacen activas, sin pasar por
 * Solicitudes; las dos cosas que comparte con la mesa de procesión están en
 * `alta-directa.ts`.
 *
 * Todo lo de la base va en una transacción y los correos después: un correo
 * que no sale no deshace un alta que ya está hecha.
 */
import { Prisma, Role } from '@prisma/client';
import db from '../../config/db.js';
import { HttpError } from '../../utils/error.handle.js';
import type { AltaEnSecretariaDto } from '../../dtos/hermano.dto.js';
import { componerApellidos } from '../../domain/apellidos.js';
import { comprobarEsAdulto, comprobarEsMenor, aniosCumplidos, instanteDeDia } from '../../domain/fechas-hermano.js';
import { EDAD_DEL_DOCUMENTO_OBLIGATORIO } from '../../domain/ficha-obligatoria.js';
import { esDireccionDeNadie } from '../../domain/cuenta-de-custodia.js';
import { AuditoriaService, ACCIONES_AUDITORIA, type MetaDeAuditoria } from '../auditoria.service.js';
import { comprobarPagoDelAlta } from '../pago-del-alta.js';
import { comprobarBautismoDelAlta } from '../registro.service.js';
import { cuentaDeCustodia } from '../censo-hoja.service.js';
import { NumeroVisibleService } from '../numero-visible.service.js';
import { ModulosService } from '../modulos.service.js';
import { PrimerAccesoService } from '../primer-acceso.service.js';
import { EmailService } from '../email.service.js';
import { enmascararEmail } from '../../utils/log-privacidad.js';
import { transaccionReintentable } from './comunes.js';
import { comprobarCuentaLibre, comprobarDniSinFicha, contactoDelTutor, contrasenaQueNadieSabe, numeroDeLaFicha, tipoDeDocumento, tutorDelCenso } from './alta-directa.js';

/** Qué correo ha salido (o por qué no) para que la pantalla se lo diga a Secretaría. */
export type CorreoDelAlta = 'invitacion' | 'aviso-al-tutor' | 'sin-correo' | 'area-apagada' | 'correo-fallido';

type Contacto = {
  telefono: string | null; email: string | null;
  direccion?: string | null; poblacion?: string | null; codigoPostal?: string | null; provincia?: string | null;
};

const mayusculas = (dni: string | undefined) => dni?.trim().toUpperCase() || null;

export class AltaEnSecretariaService {
  static async alta(dto: AltaEnSecretariaDto, meta: MetaDeAuditoria = {}) {
    const { adulto, tutor } = dto;
    const menoresDto = dto.menores ?? [];
    if (adulto && tutor) throw new HttpError('Da de alta a un adulto o a menores con su tutor, no las dos cosas a la vez.');
    if (!adulto && !tutor) throw new HttpError('Indica el adulto que se hace hermano o el tutor que trae a los menores.');
    if (tutor && 'hermanoId' in tutor === 'nuevo' in tutor) throw new HttpError('Indica el tutor: uno del censo o uno nuevo, no los dos.');
    if (tutor && menoresDto.length === 0) throw new HttpError('Para dar de alta a menores hace falta al menos uno.');

    // --- Lo que se comprueba sin mirar la base ---------------------------------
    const nacimientoDelAdulto = adulto ? instanteDeDia(adulto.fechaNacimiento, 'fechaNacimiento') : null;
    if (adulto) {
      comprobarEsAdulto(nacimientoDelAdulto!);
      comprobarBautismoDelAlta(null, adulto.fechaNacimiento, adulto.fechaBautismo);
    }
    const menores = menoresDto.map((m) => {
      const fechaNacimiento = instanteDeDia(m.fechaNacimiento, 'fechaNacimiento');
      const nombreCompleto = `${m.nombre} ${m.primerApellido}`.trim();
      comprobarEsMenor(fechaNacimiento, nombreCompleto);
      const dni = mayusculas(m.dni);
      // El mismo corte que pide el primer acceso: sin documento no podría confirmar su ficha.
      if (!dni && aniosCumplidos(fechaNacimiento) >= EDAD_DEL_DOCUMENTO_OBLIGATORIO) {
        throw new HttpError(`${nombreCompleto} tiene ${EDAD_DEL_DOCUMENTO_OBLIGATORIO} años o más: hace falta su documento.`);
      }
      return { ...m, dni, fechaNacimiento, apellidos: componerApellidos(m.primerApellido, m.segundoApellido ?? null) };
    });
    const tutorNuevo = tutor && 'nuevo' in tutor ? tutor.nuevo : null;
    const dniAdulto = mayusculas(adulto?.dni);
    const dniTutorNuevo = mayusculas(tutorNuevo?.dni);

    const documentos = [dniAdulto, dniTutorNuevo, ...menores.map((m) => m.dni)].filter((d): d is string => !!d);
    if (new Set(documentos).size !== documentos.length) {
      throw new HttpError('Has repetido el mismo documento en dos personas del alta.');
    }
    const domiciliada = adulto ? await comprobarPagoDelAlta(adulto.pago) : false;

    // --- Lo que se comprueba en la base ------------------------------------------
    for (const dni of documentos) await comprobarDniSinFicha(dni);
    const emailAdulto = adulto?.email?.trim().toLowerCase() || null;
    if (adulto) await comprobarCuentaLibre(emailAdulto, dniAdulto!);
    if (tutorNuevo) await comprobarCuentaLibre(tutorNuevo.email.trim().toLowerCase(), dniTutorNuevo!);
    const tutorDelCensoFicha = tutor && 'hermanoId' in tutor ? await tutorDelCenso(tutor.hermanoId) : null;
    // La ficha de un menor o de un familiar cuelga de la cuenta de otro: los
    // menores acabarían en esa cuenta, y el aviso iría a quien no los trae.
    if (tutorDelCensoFicha && !tutorDelCensoFicha.esTitular) {
      throw new HttpError('El tutor tiene que ser el titular de su cuenta en el censo. Búscalo por su nombre o dalo de alta como nuevo.');
    }

    const password = emailAdulto || tutorNuevo ? await contrasenaQueNadieSabe() : null;
    // Con el número oculto entran sin él, como por Solicitudes: lo pone Secretaría.
    const conNumero = await NumeroVisibleService.leer();
    const ahora = new Date();

    let creado;
    try {
      creado = await transaccionReintentable(async (tx) => {
        // La cuenta de la que cuelga todo: la propia del adulto, la del tutor
        // (la suya o una nueva sin ficha) o, sin correo, la de custodia.
        let userId: number;
        let cuentaNueva = false;
        let contacto: Contacto;
        if (adulto) {
          const apellidos = componerApellidos(adulto.primerApellido, adulto.segundoApellido ?? null);
          contacto = {
            telefono: adulto.telefono.trim(), email: emailAdulto, direccion: adulto.direccion.trim(), poblacion: adulto.poblacion.trim(),
            codigoPostal: adulto.codigoPostal, provincia: adulto.provincia.trim(),
          };
          if (emailAdulto) {
            userId = (await tx.user.create({
              data: {
                email: emailAdulto, dni: dniAdulto!, tipoDocumento: tipoDeDocumento(dniAdulto, adulto.tipoDocumento)!, password: password!,
                role: Role.USER, active: true, primerAccesoPendiente: true,
                nombre: adulto.nombre.trim(), apellidos: apellidos.apellidos, fechaNacimiento: nacimientoDelAdulto,
                telefono: adulto.telefono.trim(), direccion: contacto.direccion, poblacion: contacto.poblacion, codigoPostal: contacto.codigoPostal,
              },
              select: { id: true },
            })).id;
            cuentaNueva = true;
          } else {
            userId = await cuentaDeCustodia(tx);
          }
        } else if (tutorDelCensoFicha) {
          userId = tutorDelCensoFicha.userId;
          const { userId: _u, activo: _a, esTitular: _t, nombre: _n, sexo: _s, user: _us, ...suyos } = tutorDelCensoFicha;
          contacto = { ...suyos, ...contactoDelTutor(tutorDelCensoFicha) };
        } else {
          const t = tutorNuevo!;
          const apellidos = componerApellidos(t.primerApellido, t.segundoApellido ?? null);
          contacto = { telefono: t.telefono.trim(), email: t.email.trim().toLowerCase() };
          userId = (await tx.user.create({
            data: {
              email: contacto.email!, dni: dniTutorNuevo!, tipoDocumento: tipoDeDocumento(dniTutorNuevo, t.tipoDocumento)!, password: password!,
              role: Role.USER, active: true, primerAccesoPendiente: true,
              nombre: t.nombre.trim(), apellidos: apellidos.apellidos, telefono: t.telefono.trim(),
            },
            select: { id: true },
          })).id;
          cuentaNueva = true;
        }

        const fichas: { id: number; numeroHermano: number | null }[] = [];
        const select = { id: true, numeroHermano: true } as const;
        // La cuota de cada ficha, como en el formulario público: los menores
        // pagan con la cuenta del adulto, que para ellos es «de un familiar».
        const nombreDelAdulto = adulto ? `${adulto.nombre.trim()} ${componerApellidos(adulto.primerApellido, adulto.segundoApellido ?? null).apellidos}`.trim() : '';
        const cuentaDe = (esElAdulto: boolean) => {
          if (!adulto || !domiciliada) return { formaPagoPref: 'EFECTIVO' as const };
          const propia = adulto.pago.titularidad === 'PROPIA';
          return {
            formaPagoPref: 'DOMICILIACION' as const, iban: adulto.pago.iban, fechaMandato: ahora,
            titularidadCuenta: propia ? (esElAdulto ? 'PROPIA' as const : 'FAMILIAR_HERMANO' as const) : adulto.pago.titularidad,
            titularCuenta: propia ? (esElAdulto ? null : nombreDelAdulto) : adulto.pago.titularCuenta!.trim(),
          };
        };
        if (adulto) {
          const apellidos = componerApellidos(adulto.primerApellido, adulto.segundoApellido ?? null);
          fichas.push(await tx.hermano.create({
            data: {
              userId, esTitular: true, nombre: adulto.nombre.trim(), ...apellidos,
              dni: dniAdulto, tipoDocumento: tipoDeDocumento(dniAdulto, adulto.tipoDocumento),
              fechaNacimiento: nacimientoDelAdulto!, sexo: adulto.sexo, estadoCivil: adulto.estadoCivil,
              fechaBautismo: adulto.fechaBautismo ? instanteDeDia(adulto.fechaBautismo, 'fechaBautismo') : null,
              lugarBautismo: adulto.lugarBautismo?.trim() || null, parroquiaBautismo: adulto.parroquiaBautismo?.trim() || null,
              ...contacto,
              // Domiciliar es dar la cuenta y autorizar el adeudo: la fecha del mandato SEPA.
              ...cuentaDe(true),
              activo: true, fechaAlta: ahora, numeroHermano: await numeroDeLaFicha(tx, conNumero),
            },
            select,
          }));
        }
        for (const m of menores) {
          fichas.push(await tx.hermano.create({
            data: {
              userId, esTitular: false, parentesco: m.parentesco, nombre: m.nombre.trim(), ...m.apellidos,
              dni: m.dni, tipoDocumento: tipoDeDocumento(m.dni, m.tipoDocumento), fechaNacimiento: m.fechaNacimiento, sexo: m.sexo ?? null,
              ...contacto,
              ...cuentaDe(false),
              activo: true, fechaAlta: ahora, numeroHermano: await numeroDeLaFicha(tx, conNumero),
            },
            select,
          }));
        }
        return { userId, cuentaNueva, fichas };
      });
    } catch (error) {
      // Dos altas a la vez con el mismo correo o documento: el índice único
      // lo ve antes que las comprobaciones de arriba.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new HttpError('Ese correo o ese documento acaba de darse de alta. Búscalo en el censo.', 409);
      }
      throw error;
    }

    const hermanoIds = creado.fichas.map((f) => f.id);
    // Sin IBAN ni teléfono: la auditoría lo guarda mucho tiempo y no hace falta.
    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_EN_SECRETARIA, meta, 'hermano', hermanoIds[0], {
      despues: {
        fichas: creado.fichas, adulto: !!adulto, menores: menores.length,
        tutor: tutorDelCensoFicha ? 'censo' : tutorNuevo ? 'nuevo' : null,
        cuentaNueva: creado.cuentaNueva, cuota: adulto ? (domiciliada ? 'DOMICILIACION' : 'EFECTIVO') : null,
      },
    });

    const correo = await AltaEnSecretariaService.avisar(creado.cuentaNueva ? creado.userId : null, tutorDelCensoFicha, menores, meta);
    return { hermanoIds, titularId: adulto ? hermanoIds[0] : null, correo };
  }

  /**
   * Lo que se le dice a quien ha quedado a cargo: la invitación si su cuenta
   * es nueva, el aviso si ya tenía una y los menores son nuevos. Un fallo
   * aquí se apunta y no deshace el alta: Secretaría reenvía desde «Primer acceso».
   */
  private static async avisar(
    cuentaNueva: number | null, tutorCenso: Awaited<ReturnType<typeof tutorDelCenso>> | null,
    menores: { nombre: string; apellidos: { apellidos: string } }[], meta: MetaDeAuditoria,
  ): Promise<CorreoDelAlta> {
    try {
      if (cuentaNueva !== null) {
        if (!(await ModulosService.activo('area-hermanos'))) return 'area-apagada';
        await PrimerAccesoService.invitar([cuentaNueva], meta);
        return 'invitacion';
      }
      if (tutorCenso) {
        const correo = tutorCenso.user.email;
        if (esDireccionDeNadie(correo)) return 'correo-fallido';
        const salio = await EmailService.enviarMenoresNuevosACargo(
          correo, tutorCenso.nombre, menores.map((m) => `${m.nombre.trim()} ${m.apellidos.apellidos}`.trim()), tutorCenso.sexo ?? undefined,
        );
        return salio ? 'aviso-al-tutor' : 'correo-fallido';
      }
    } catch (error) {
      console.error('❌ [Alta en Secretaría] El alta está hecha pero el correo no ha salido:', error instanceof Error ? error.message.replace(/[^\s<>"',;:]+@[^\s<>"',;:]+/g, (d) => enmascararEmail(d)) : error);
      return 'correo-fallido';
    }
    return 'sin-correo';
  }
}
