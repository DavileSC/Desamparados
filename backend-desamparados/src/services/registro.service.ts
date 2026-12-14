import db from '../config/db';
import { encrypt } from '../utils/bcrypt.handle';
import { MotivoBaja, Prisma, Role } from '@prisma/client';
import { RegisterDto, ReactivacionDto, type AdultoAltaDto, type MenorAltaDto, type DocumentosDelAltaDto, type DocumentosDePersona } from '../dtos/auth.dto';
import { tipoPorElNumero } from '../domain/documento-identidad.js';
import type { TipoDocumento } from '../domain/documento-identidad.js';
import { comprobarEsAdulto, comprobarEsAdultoApuntado, comprobarEsMenor, diaDeHoy, instanteDeDia } from '../domain/fechas-hermano.js';
import { EmailService } from './email.service';
import { HttpError } from '../utils/error.handle';
import { comprobarPagoDelAlta } from './pago-del-alta.js';
import { enmascararEmail } from '../utils/log-privacidad.js';
import { apellidosTrasCambio } from '../domain/apellidos.js';
import { AuditoriaService, ACCIONES_AUDITORIA, type MetaDeAuditoria } from './auditoria.service.js';
import { avisarCuentasCreadas, invitarAdultos } from './alta-familiar/invitacion.js';
import crypto from 'crypto';

/**
 * Lo que responde el alta, se haya creado o no. Es el mismo texto que recibe
 * el robot de la trampa (auth.controller): nada en la respuesta distingue un
 * alta hecha de una que chocó con un dato ya registrado.
 */
export const MENSAJE_ALTA = 'Solicitud enviada correctamente. Revisa tu email y pásate por Secretaría para formalizar tu alta.';

/** Por qué un alta no se crea. Solo para la auditoría, nunca para la respuesta. */
type Choque =
  | { motivo: 'correo_de_cuenta'; entidad: 'user'; id: number }
  | { motivo: 'carrera'; entidad: null; id: null };

/**
 * Un DNI del alta que ya estaba registrado. `quien` es «adulto» (quien
 * rellena el formulario) o la posición del menor en la lista. Se guarda en
 * el alta retenida y Secretaría lo ve en Solicitudes; la respuesta no lo dice.
 */
export type ChoqueDeDni =
  | { motivo: 'dni_de_cuenta'; quien: 'adulto'; dni: string; entidad: 'user'; id: number }
  | { motivo: 'dni_en_el_censo'; quien: 'adulto'; dni: string; entidad: 'hermano'; id: number }
  | { motivo: 'dni_de_menor_en_el_censo'; quien: number; dni: string; entidad: 'hermano'; id: number }
  // Otro adulto de la familia: `familiar-<posición>` en la lista de adultos.
  | { motivo: 'dni_de_adulto_de_la_familia'; quien: `familiar-${number}`; dni: string; entidad: 'user' | 'hermano'; id: number };

/**
 * La fecha de nacimiento de quien manda la solicitud: en `usuario` desde el
 * 03-12-2026; en `titular`, en las altas retenidas de antes.
 */
export function nacimientoDeQuienManda({ usuario, titular }: Pick<RegisterDto, 'titular'> & { usuario: Pick<RegisterDto['usuario'], 'fechaNacimiento'> }) {
  return usuario.fechaNacimiento ?? titular?.fechaNacimiento;
}

/**
 * El bautismo de una persona del alta: si viene la fecha, ni anterior al
 * nacimiento ni futura. `quien` es el nombre de un familiar (null, quien
 * manda la solicitud), para que el mensaje diga de quién es la que falla.
 */
export function comprobarBautismoDelAlta(quien: string | null, nacimiento: string | undefined, bautismo: string | undefined) {
  if (!bautismo) return;
  if ((nacimiento && bautismo < nacimiento) || bautismo > diaDeHoy()) {
    throw new HttpError(`Revisa la fecha de bautismo${quien ? ` de ${quien}` : ''}: no puede ser anterior al nacimiento ni posterior a hoy.`);
  }
}

/** El tipo de documento que se guarda: el que vino, o el de antes de haber tipo. Null sin número. */
const tipoDe = (p: { dni?: string | null; tipoDocumento?: TipoDocumento }) =>
  (p.dni ? p.tipoDocumento ?? tipoPorElNumero(p.dni) : null);

/** El bautismo para la ficha: lo que no vino, a null. */
const bautismoDe = (p: { fechaBautismo?: string; lugarBautismo?: string; parroquiaBautismo?: string }) => ({
  fechaBautismo: p.fechaBautismo ? instanteDeDia(p.fechaBautismo, 'fechaBautismo') : null,
  lugarBautismo: p.lugarBautismo?.trim() || null,
  parroquiaBautismo: p.parroquiaBautismo?.trim() || null,
});

/** La foto y la partida de una persona para su ficha (null si no las trajo). */
const documentosDePersona = (d: DocumentosDePersona | undefined) => ({
  foto: d?.foto ?? null,
  certificadoBautismo: d?.certificadoBautismo ?? null,
});

/**
 * Si cada persona que se apunta ha adjuntado su partida de bautismo: entonces
 * el correo de confirmación no la pide para el día de Secretaría.
 */
function todosTraenPartida({ titular, menores = [], adultos = [], documentos = {} }: Pick<RegisterDto, 'titular' | 'menores' | 'adultos' | 'documentos'>) {
  return (!titular || Boolean(documentos.certificadoBautismo))
    && menores.every((_m, i) => Boolean(documentos.menores?.[i]?.certificadoBautismo))
    && adultos.every((_a, i) => Boolean(documentos.adultos?.[i]?.certificadoBautismo));
}

/**
 * Darse de alta: el formulario de «Hazte hermano» y la petición de volver de
 * quien se dio de baja. Las dos cosas abren la puerta al censo y ninguna
 * reparte sesión: lo que sale de aquí nace bloqueado, esperando a Secretaría.
 *
 * Entrar es otra cosa y vive en `auth.service`.
 */
export class RegistroService {
  /**
   * El alta, en sus tres caminos (ver `registerSchema`): un adulto que se hace
   * hermano, uno que además apunta a menores a su cargo, y uno que solo los
   * apunta a ellos y no entra en el censo.
   *
   * Todo nace bloqueado y no es hermano de nada hasta que Secretaría lo
   * aprueba: la cuenta con `active: false` y cada ficha con `activo: false`. Es
   * la misma puerta de siempre; lo que cambia es que por ella pueden entrar
   * varias personas de una vez.
   */
  static async registerUser(
    { usuario, titular, menores = [], adultos = [], pago, documentos = {}, diceQueYaEsHermano }: RegisterDto,
    meta: MetaDeAuditoria = {},
  ): Promise<{ fichas: number; message: string; creada: boolean; retenida: boolean }> {
    if (!titular && menores.length === 0) {
      // Solo adultos no: cada uno tiene su propia cuenta, y la de quien manda
      // la solicitud no gestionaría a nadie. Que se apunte también, o que cada
      // adulto haga la suya.
      throw new HttpError(adultos.length > 0
        ? 'Para apuntar a otros adultos tienes que apuntarte tú también (o a algún menor a tu cargo). Si no, que cada uno haga su solicitud.'
        : 'No hay a quién dar de alta: marca si te apuntas tú, si apuntas a un menor, o las dos cosas.');
    }

    // La cuota (anual): sin forma de pago, como las webs de antes, en Secretaría.
    await comprobarPagoDelAlta(pago);

    // Las edades y los bautismos, antes de tocar nada. Quien manda la
    // solicitud es mayor de edad aunque no se haga hermano: es el tutor de los
    // menores que apunta. A quien se apunta como menor se le comprueba que de
    // verdad lo es (con 18 cumplidos el alta la hace él, con su documento).
    const nacimiento = nacimientoDeQuienManda({ usuario, titular });
    if (!nacimiento) throw new HttpError('Falta tu fecha de nacimiento.');
    comprobarEsAdulto(new Date(nacimiento));
    if (titular) comprobarBautismoDelAlta(null, nacimiento, titular.fechaBautismo);
    RegistroService.comprobarFamilia({ dni: usuario.dni, email: usuario.email }, menores, adultos);

    const fichasPedidas = (titular ? 1 : 0) + menores.length + adultos.length;

    // SEGURIDAD: un correo o un DNI que ya está registrado NO se dice en la
    // respuesta. Antes salía un 409 «Ya hay una ficha en el censo con el DNI
    // …», y el formulario servía para averiguar si alguien es hermano —que
    // revela sus creencias (art. 9 RGPD)— probando DNI uno a uno. Ahora se
    // responde lo mismo que a un alta hecha (como `solicitarReactivacion`), y
    // el correo que llega tampoco lo delata: ver `altaNoTramitada` y `retener`.
    // El correo de la confirmación es el mismo en todos los caminos.
    const confirmacion = {
      sexo: titular?.sexo,
      certificadoAdjunto: todosTraenPartida({ titular, menores, adultos, documentos }),
      // Quien llega por «Ya soy hermano» no tiene alta que completar en Secretaría.
      yaEsHermano: diceQueYaEsHermano === true,
    };
    // El correo primero: si es de una cuenta, el buzón es de su dueño y a él sí
    // se le puede contar que esa alta no sigue. Otra cuenta con ese correo no
    // puede existir, así que esta no se guarda.
    const deCorreo = await db.user.findFirst({ where: { email: usuario.email }, select: { id: true } });
    if (deCorreo) {
      return this.altaNoTramitada(usuario, { motivo: 'correo_de_cuenta', entidad: 'user', id: deCorreo.id }, fichasPedidas, meta, confirmacion);
    }
    // Un DNI ya registrado no tumba la solicitud: espera en Solicitudes a que
    // Secretaría compruebe quién es (puede ser un error al escribirlo, alguien
    // que ya estaba y no se acordaba, o un DNI ajeno).
    // Un adulto de la familia cuyo correo ya es de una cuenta no se apunta
    // (otra cuenta con ese correo no puede existir) y el resto sigue: a ese
    // buzón le llega el aviso de «no tramitada», que solo lee su dueño. Sus
    // documentos se quedan sin ficha y los borra el limpiador de huérfanos.
    const libres = await RegistroService.sinCorreosDeCuenta(adultos, documentos.adultos, meta);
    adultos = libres.adultos;
    documentos = { ...documentos, adultos: libres.documentos };
    const choques = await this.buscarChoquesDeDni({ usuario, titular, menores, adultos });
    if (choques.length > 0) return this.retener({ usuario, titular, menores, adultos, pago, documentos, diceQueYaEsHermano }, choques, meta, confirmacion);

    // Los bcrypt, fuera de la transacción: son lo lento.
    const [contrasena, contrasenasAdultos] = await Promise.all([
      encrypt(usuario.password),
      RegistroService.contrasenasDeAdultos(adultos),
    ]);
    let result;
    try {
      result = await this.crearCuentaYFichas({ usuario, titular, menores, adultos, pago, documentos, diceQueYaEsHermano }, contrasena, new Date(), contrasenasAdultos);
    } catch (error) {
      // Otra alta con el mismo correo o DNI que entró entre la comprobación y
      // la transacción: el índice único la para, y se contesta igual que a
      // cualquier otro choque, no con un 409 que lo delataría.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return this.altaNoTramitada(usuario, { motivo: 'carrera', entidad: null, id: null }, fichasPedidas, meta, confirmacion, false);
      }
      throw error;
    }

    // 2. TAREAS ASÍNCRONAS (Envío de Email fuera de la transacción)
    // El "catch" asegura que si falla el email, no se rompa el registro de la API
    EmailService.enviarConfirmacionRegistro(result.user.email, result.user.nombre, confirmacion)
      .catch(error => {
        console.error(`❌ [Error Email] Fallo al enviar el correo de confirmación a ${enmascararEmail(result.user.email)}:`, error);
      });

    // Aviso al buzón de Secretaría. Sin él, una solicitud solo se veía entrando
    // al CMS a mirar el contador de «Hermanos», y podía quedarse parada semanas.
    this.avisarASecretaria(result.user.nombre, result.user.apellidos, result.user.email, result.fichas.length + result.adultos.length);
    RegistroService.avisarAdultos(result.adultos);

    // 3. LA RESPUESTA: sin el id de la cuenta, que el alta que choca no tiene
    // y que bastaría para distinguir las dos.
    return { fichas: result.fichas.length + result.adultos.length, message: MENSAJE_ALTA, creada: true, retenida: false };
  }

  /**
   * Lo que les llega a los otros adultos de un alta recién creada: a quien
   * puso su acceso, el aviso de que su cuenta existe; a quien no, la
   * invitación para poner lo suyo.
   */
  static avisarAdultos(creados: { id: number; conAcceso: boolean }[]) {
    invitarAdultos(creados.filter((a) => !a.conAcceso).map((a) => a.id));
    avisarCuentasCreadas(creados.filter((a) => a.conAcceso).map((a) => a.id));
  }

  /**
   * La contraseña de cada adulto, cifrada. La suya si puso su acceso (o la
   * que se guardó cifrada en una retenida); si no, una que nadie conoce hasta
   * que complete el alta con su invitación.
   */
  static contrasenasDeAdultos(adultos: AdultoAltaDto[], yaCifradas: (string | null)[] = []): Promise<string[]> {
    return Promise.all(adultos.map((adulto, i) =>
      yaCifradas[i] ?? encrypt(adulto.acceso ? adulto.acceso.password : crypto.randomBytes(32).toString('hex'))));
  }

  /**
   * La cuenta (bloqueada) y sus fichas (inactivas): lo que deja un alta a la
   * espera de Secretaría. Lo usan el alta por la web y la tramitación de una
   * retenida con el DNI ya corregido. Puede lanzar el P2002 del índice único.
   *
   * `enviadaEl` es cuándo llegó el formulario: dar la cuenta en él es firmar el
   * mandato SEPA, y una retenida se tramita días después de enviarse.
   * `contrasenasAdultos`, las de `contrasenasDeAdultos`, una por adulto.
   */
  static async crearCuentaYFichas(
    { usuario, titular, menores = [], adultos = [], pago, documentos = {}, diceQueYaEsHermano }: Omit<RegisterDto, 'usuario'> & { usuario: Omit<RegisterDto['usuario'], 'password'> },
    hashedPassword: string, enviadaEl: Date = new Date(), contrasenasAdultos?: string[],
  ) {
    const domiciliada = pago?.forma === 'DOMICILIACION';
    const contrasenas = contrasenasAdultos ?? await RegistroService.contrasenasDeAdultos(adultos);
    // Los apellidos del adulto: por separado si vienen así, y si no, partidos.
    const apellidosDelAdulto = apellidosTrasCambio(usuario)!;
    const nacimiento = nacimientoDeQuienManda({ usuario, titular });

    // La cuenta del IBAN, vista desde cada ficha. Quien rellena el alta dice si
    // es suya, de un familiar hermano o de otra persona; para la ficha de un
    // menor, «suya» es la del adulto que lo apunta, y el nombre se guarda.
    const nombreDelAdulto = `${usuario.nombre} ${apellidosDelAdulto.apellidos}`.trim();
    const cuentaDe = (esElAdulto: boolean) => {
      if (!domiciliada) return { formaPagoPref: 'EFECTIVO' as const };
      const propia = pago.titularidad === 'PROPIA';
      return {
        formaPagoPref: 'DOMICILIACION' as const,
        iban: pago.iban,
        // Dar la cuenta en el alta es autorizar el adeudo: la fecha del mandato SEPA.
        fechaMandato: enviadaEl,
        titularidadCuenta: propia
          ? (esElAdulto ? 'PROPIA' as const : titular ? 'FAMILIAR_HERMANO' as const : 'OTRA_PERSONA' as const)
          : pago.titularidad,
        // Vacío es «el propio hermano», como en su perfil.
        titularCuenta: propia ? (esElAdulto ? null : nombreDelAdulto) : pago.titularCuenta!.trim(),
      };
    };

    return db.$transaction(async (tx) => {
      // Creamos el Usuario BLOQUEADO
      const newUser = await tx.user.create({
        data: {
          email: usuario.email,
          dni: usuario.dni,
          tipoDocumento: tipoDe(usuario)!,
          password: hashedPassword,
          role: Role.USER,
          active: false, // <--- Nace bloqueado, pendiente de pago/aprobación
          nombre: usuario.nombre,
          apellidos: apellidosDelAdulto.apellidos,
          fechaNacimiento: nacimiento ? instanteDeDia(nacimiento, 'fechaNacimiento') : null,
          telefono: usuario.telefono,
          direccion: usuario.direccion,
          poblacion: usuario.poblacion,
          codigoPostal: usuario.codigoPostal,
          // Solo la cuenta de quien manda la solicitud; la de los otros adultos nace sin ella.
          diceQueYaEsHermano: diceQueYaEsHermano ?? false,
        },
      });

      // Lo que hereda toda ficha de quien abre la cuenta: por ahí se localiza
      // a la persona, también a un niño de siete años sin teléfono propio.
      const contacto = {
        userId: newUser.id,
        telefono: usuario.telefono,
        email: usuario.email,
        direccion: usuario.direccion,
        poblacion: usuario.poblacion,
        codigoPostal: usuario.codigoPostal,
        provincia: usuario.provincia?.trim() || null,
        comunidadAutonoma: usuario.comunidadAutonoma?.trim() || null,
        pais: usuario.pais?.trim() || null,
        activo: false // <--- Fichas inactivas hasta que Secretaría las apruebe
      };

      await tx.hermano.createMany({
        data: [
          ...(titular ? [{
            ...contacto,
            esTitular: true,
            nombre: usuario.nombre,
            ...apellidosDelAdulto,
            dni: usuario.dni,
            tipoDocumento: tipoDe(usuario),
            fechaNacimiento: new Date(nacimiento!),
            sexo: titular.sexo,
            estadoCivil: titular.estadoCivil,
            ...bautismoDe(titular),
            boletin: usuario.boletin ?? false,
            autorizaImagen: usuario.autorizaImagen ?? false,
            ...cuentaDe(true),
            ...documentosDePersona(documentos),
          }] : []),
          ...menores.map((menor, i) => ({
            ...contacto,
            esTitular: false,
            nombre: menor.nombre,
            // Los del adulto solo como respaldo: un sobrino o un ahijado llevan
            // los suyos, y el formulario los pide en blanco cuando no es un hijo.
            ...(apellidosTrasCambio(menor) ?? apellidosDelAdulto),
            dni: menor.dni || null,
            tipoDocumento: tipoDe(menor),
            email: menor.email || usuario.email,
            parentesco: menor.parentesco ?? null,
            fechaNacimiento: new Date(menor.fechaNacimiento),
            ...bautismoDe(menor),
            // El boletín va a la ficha del adulto; si no tiene, a las de ellos.
            boletin: !titular && (usuario.boletin ?? false),
            // La foto la autoriza quien inscribe, como tutor; en las altas de
            // antes una sola casilla valía para él y para los menores.
            autorizaImagen: usuario.autorizaImagenMenores ?? usuario.autorizaImagen ?? false,
            ...cuentaDe(false),
            ...documentosDePersona(documentos.menores?.[i]),
          })),
        ],
      });

      // `createMany` no devuelve las filas: se leen para el aviso a Secretaría.
      const fichas = await tx.hermano.findMany({ where: { userId: newUser.id }, select: { id: true } });

      // Los otros adultos: cuenta propia, bloqueada y ligada a esta, con su
      // ficha titular pendiente. Su domicilio y teléfono, los suyos si los
      // dio y si no los de quien los apunta (viven en la misma casa).
      const creados = await RegistroService.crearAdultos(tx, newUser.id, adultos, contrasenas, contacto, cuentaDe(false), documentos.adultos);
      return { user: newUser, fichas, adultos: creados };
    });
  }

  /**
   * Las cuentas de los otros adultos de una solicitud, dentro de su
   * transacción. `contacto` y `cuota` son lo que heredan de quien los apunta;
   * `contrasenas`, las de `contrasenasDeAdultos`. Quien trae su acceso nace
   * completo (Solicitudes lo ve «listo»); quien no, esperando su invitación.
   */
  static async crearAdultos(
    tx: Prisma.TransactionClient, deId: number, adultos: AdultoAltaDto[], contrasenas: string[],
    contacto: { telefono: string; direccion?: string | null; poblacion?: string | null; codigoPostal?: string | null; provincia?: string | null; comunidadAutonoma?: string | null; pais?: string | null },
    cuota: Omit<Prisma.HermanoUncheckedCreateInput, 'userId' | 'nombre' | 'apellidos' | 'fechaNacimiento'>,
    documentos: DocumentosDelAltaDto['adultos'] = {},
  ) {
    const creados: { id: number; email: string; nombre: string; conAcceso: boolean }[] = [];
    const ahora = new Date();
    for (const [indice, adulto] of adultos.entries()) {
      const apellidos = apellidosTrasCambio(adulto)!;
      const casa = adulto.domicilio ?? contacto;
      const domicilio = {
        direccion: casa.direccion ?? null,
        poblacion: casa.poblacion ?? null,
        codigoPostal: casa.codigoPostal ?? null,
      };
      const telefono = adulto.telefono ?? contacto.telefono;
      const acceso = adulto.acceso;
      const cuenta = await tx.user.create({
        data: {
          email: adulto.email,
          dni: adulto.dni,
          tipoDocumento: tipoDe(adulto)!,
          password: contrasenas[indice],
          role: Role.USER,
          active: false,
          nombre: adulto.nombre,
          apellidos: apellidos.apellidos,
          fechaNacimiento: instanteDeDia(adulto.fechaNacimiento, 'fechaNacimiento'),
          telefono,
          ...domicilio,
          altaFamiliarDeId: deId,
          altaFamiliarParentesco: adulto.parentesco,
          // Con su acceso puesto ya no espera nada suyo: lo que la invitación
          // le habría pedido lo ha dado él en el mismo envío.
          ...(acceso ? { altaCompletadaEn: ahora, contrasenaPuestaEn: ahora } : {}),
        },
        select: { id: true, email: true, nombre: true },
      });
      await tx.hermano.create({
        data: {
          ...cuota,
          userId: cuenta.id,
          esTitular: true,
          nombre: adulto.nombre,
          ...apellidos,
          dni: adulto.dni,
          tipoDocumento: tipoDe(adulto),
          email: adulto.email,
          telefono,
          ...domicilio,
          provincia: (adulto.domicilio ? adulto.domicilio.provincia?.trim() : contacto.provincia) || null,
          comunidadAutonoma: (adulto.domicilio ? adulto.domicilio.comunidadAutonoma?.trim() : contacto.comunidadAutonoma) || null,
          pais: (adulto.domicilio ? adulto.domicilio.pais?.trim() : contacto.pais) || null,
          fechaNacimiento: new Date(adulto.fechaNacimiento),
          sexo: adulto.sexo ?? null,
          estadoCivil: adulto.estadoCivil ?? null,
          ...bautismoDe(adulto),
          // Lo que acepta lo acepta él: sin su acceso, nada hasta que complete.
          boletin: acceso?.boletin ?? false,
          autorizaImagen: acceso?.autorizaImagen ?? false,
          ...documentosDePersona(documentos?.[indice]),
          activo: false,
        },
      });
      creados.push({ ...cuenta, conAcceso: Boolean(acceso) });
    }
    return creados;
  }

  /**
   * Lo que se comprueba de la familia sin mirar la base: edades, y DNI y
   * correos sin repetir dentro del propio envío. Sin esto, dos del mismo envío
   * chocarían contra el índice único ya dentro de la transacción y el alta
   * entera moriría con un 500. No dice nada de quién hay en el censo.
   *
   * `quienApunta` es la cuenta que manda la solicitud: su DNI y su correo no
   * valen para otro.
   */
  static comprobarFamilia(quienApunta: { dni: string | null; email: string }, menores: MenorAltaDto[], adultos: AdultoAltaDto[]) {
    for (const menor of menores) {
      comprobarEsMenor(new Date(menor.fechaNacimiento), menor.nombre);
      comprobarBautismoDelAlta(menor.nombre, menor.fechaNacimiento, menor.fechaBautismo);
    }
    for (const adulto of adultos) {
      comprobarEsAdultoApuntado(new Date(adulto.fechaNacimiento), adulto.nombre);
      comprobarBautismoDelAlta(adulto.nombre, adulto.fechaNacimiento, adulto.fechaBautismo);
    }

    const dnisDeMenores = menores.map((m) => m.dni).filter((valor): valor is string => Boolean(valor));
    const dnis = [...dnisDeMenores, ...adultos.map((a) => a.dni)].map((d) => d.toUpperCase());
    if (new Set(dnis).size !== dnis.length) {
      throw new HttpError('Has repetido el mismo DNI en dos personas de la solicitud.');
    }
    if (quienApunta.dni && dnis.includes(quienApunta.dni.toUpperCase())) {
      throw new HttpError('Has puesto tu propio DNI en uno de tus familiares.');
    }
    const correos = adultos.map((a) => a.email.trim().toLowerCase());
    if (new Set(correos).size !== correos.length) {
      throw new HttpError('Cada adulto necesita su propio correo: has repetido uno.');
    }
    if (correos.includes(quienApunta.email.trim().toLowerCase())) {
      throw new HttpError('Cada adulto necesita su propio correo, distinto del tuyo: con él recibirá su invitación.');
    }
  }

  /**
   * Quita de la lista a los adultos cuyo correo ya es de una cuenta y avisa a
   * ese buzón, como a un alta entera que choca por correo. Quien rellena el
   * formulario no se entera: la respuesta es la misma.
   *
   * Sus documentos van por posición, así que se devuelven renumerados con los
   * que quedan; los del que sale se quedan sin ficha y los borra el limpiador
   * de huérfanos.
   */
  static async sinCorreosDeCuenta(
    adultos: AdultoAltaDto[], documentos: DocumentosDelAltaDto['adultos'] = {}, meta: MetaDeAuditoria = {},
  ): Promise<{ adultos: AdultoAltaDto[]; documentos: NonNullable<DocumentosDelAltaDto['adultos']> }> {
    if (adultos.length === 0) return { adultos, documentos };
    const deCuenta = await db.user.findMany({ where: { email: { in: adultos.map((a) => a.email) } }, select: { id: true, email: true } });
    if (deCuenta.length === 0) return { adultos, documentos };
    const tomados = new Map(deCuenta.map((c) => [c.email.toLowerCase(), c.id]));
    const quedan: AdultoAltaDto[] = [];
    const susDocumentos: NonNullable<DocumentosDelAltaDto['adultos']> = {};
    for (const [indice, adulto] of adultos.entries()) {
      const id = tomados.get(adulto.email.toLowerCase());
      if (id === undefined) {
        if (documentos[indice]) susDocumentos[quedan.length] = documentos[indice];
        quedan.push(adulto);
        continue;
      }
      await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_NO_TRAMITADA, meta, 'user', id, {
        motivo: 'correo_de_cuenta_de_un_familiar',
        para: enmascararEmail(adulto.email),
      });
      EmailService.enviarSolicitudNoTramitada(adulto.email, adulto.nombre).catch((error) => {
        console.error(`❌ [Error Email] Fallo al avisar a ${enmascararEmail(adulto.email)} de un alta no tramitada:`, error);
      });
    }
    return { adultos: quedan, documentos: susDocumentos };
  }

  /**
   * Los DNI del alta que ya están registrados: el del adulto en una cuenta o,
   * si se hace hermano, en una ficha del censo; el de cada menor, en una
   * ficha. Todos, no el primero: Secretaría tiene que verlos todos para
   * corregirlos de una vez.
   */
  static async buscarChoquesDeDni(
    { usuario, titular, menores = [], adultos = [] }: { usuario: { dni: string }; titular?: unknown; menores?: { dni?: string | null }[]; adultos?: { dni: string }[] },
  ): Promise<ChoqueDeDni[]> {
    const choques: ChoqueDeDni[] = [];
    const deCuenta = await db.user.findFirst({ where: { dni: usuario.dni }, select: { id: true } });
    if (deCuenta) {
      choques.push({ motivo: 'dni_de_cuenta', quien: 'adulto', dni: usuario.dni, entidad: 'user', id: deCuenta.id });
    } else if (titular) {
      // Quien vuelve tras una baja, o tras suprimir su cuenta, conserva su ficha
      // con el DNI en el censo. Solo estorba si el adulto iba a tener ficha:
      // quien apunta a un menor sin hacerse hermano no crea ninguna con su DNI.
      const ficha = await db.hermano.findFirst({ where: { dni: usuario.dni }, select: { id: true } });
      if (ficha) choques.push({ motivo: 'dni_en_el_censo', quien: 'adulto', dni: usuario.dni, entidad: 'hermano', id: ficha.id });
    }
    for (const [indice, menor] of menores.entries()) {
      if (!menor.dni) continue;
      const ficha = await db.hermano.findFirst({ where: { dni: menor.dni }, select: { id: true } });
      if (ficha) choques.push({ motivo: 'dni_de_menor_en_el_censo', quien: indice, dni: menor.dni, entidad: 'hermano', id: ficha.id });
    }
    // Un adulto de la familia tendrá cuenta y ficha con su DNI: estorba en las dos.
    for (const [indice, adulto] of adultos.entries()) {
      const cuenta = await db.user.findFirst({ where: { dni: adulto.dni }, select: { id: true } });
      const ficha = cuenta ? null : await db.hermano.findFirst({ where: { dni: adulto.dni }, select: { id: true } });
      const con = cuenta ? { entidad: 'user' as const, id: cuenta.id } : ficha ? { entidad: 'hermano' as const, id: ficha.id } : null;
      if (con) choques.push({ motivo: 'dni_de_adulto_de_la_familia', quien: `familiar-${indice}`, dni: adulto.dni, ...con });
    }
    return choques;
  }

  /**
   * El alta con un DNI ya registrado: se guarda tal cual en `AltaRetenida`
   * para que Secretaría la vea en Solicitudes. Hacia fuera es un alta más:
   * el mismo bcrypt (el mismo tiempo de respuesta), la misma confirmación al
   * correo del formulario y el mismo aviso a Secretaría. La auditoría guarda
   * los motivos, sin DNI ni correo en claro.
   */
  private static async retener(
    { usuario: { password, ...usuario }, titular, menores = [], adultos = [], pago, documentos = {}, diceQueYaEsHermano }: Omit<RegisterDto, 'comentarioAdicional'>,
    choques: ChoqueDeDni[], meta: MetaDeAuditoria,
    confirmacion: Parameters<typeof EmailService.enviarConfirmacionRegistro>[2],
  ) {
    // Las contraseñas de los adultos que pusieron su acceso, cifradas y fuera
    // del formulario guardado: `datos` se enseña en Solicitudes.
    const [contrasena, passwordsAdultos] = await Promise.all([
      encrypt(password),
      Promise.all(adultos.map((a) => (a.acceso ? encrypt(a.acceso.password) : null))),
    ]);
    const adultosSinContrasena = adultos.map(({ acceso, ...adulto }) =>
      acceso ? { ...adulto, acceso: { ...acceso, password: undefined } } : adulto);
    const retenida = await db.altaRetenida.create({
      data: {
        // Por JSON: lo que no vino (undefined) no se guarda.
        datos: JSON.parse(JSON.stringify({ usuario, titular, menores, adultos: adultosSinContrasena, pago, documentos, diceQueYaEsHermano })) as Prisma.InputJsonValue,
        password: contrasena,
        choques: choques as unknown as Prisma.InputJsonValue,
        passwordsAdultos: passwordsAdultos as Prisma.InputJsonValue,
      },
    });
    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_RETENIDA, meta, 'altaRetenida', retenida.id, {
      motivos: choques.map((c) => c.motivo),
      para: enmascararEmail(usuario.email),
    });
    EmailService.enviarConfirmacionRegistro(usuario.email, usuario.nombre, confirmacion).catch((error) => {
      console.error(`❌ [Error Email] Fallo al enviar el correo de confirmación a ${enmascararEmail(usuario.email)}:`, error);
    });
    const fichas = (titular ? 1 : 0) + menores.length + adultos.length;
    this.avisarASecretaria(usuario.nombre, apellidosTrasCambio(usuario)?.apellidos ?? usuario.apellidos, usuario.email, fichas);
    return { fichas, message: MENSAJE_ALTA, creada: false, retenida: true };
  }

  static avisarASecretaria(nombre: string, apellidos: string, email: string, fichas: number, desdeSuCuenta = false) {
    // Cuántas personas trae el alta: no es lo mismo una ficha que una familia.
    EmailService.enviarAvisoSolicitud({ nombre, apellidos, email, fichas, desdeSuCuenta }).catch(error => {
      console.error('❌ [Error Email] Fallo al avisar a Secretaría de la solicitud nueva:', error);
    });
  }

  /**
   * El alta que no se crea porque algo ya estaba registrado. Hace el mismo
   * trabajo caro que un alta de verdad (el bcrypt), para que el tiempo de
   * respuesta no las distinga a ojo; deja el choque en la auditoría para
   * Secretaría (sin datos personales: el motivo y a qué registro apunta) y
   * escribe al correo del formulario.
   *
   * Solo quedan dos casos: el correo ya es de una cuenta (un DNI repetido no
   * llega aquí: se retiene, ver `retener`) y la carrera entre dos altas.
   * Qué correo: si chocó ese mismo correo, el aviso de «no tramitada», que
   * solo lee el dueño del buzón. En la carrera no se sabe qué chocó, así que
   * va la confirmación de siempre: un aviso distinto podría delatar un DNI.
   */
  private static async altaNoTramitada(
    usuario: RegisterDto['usuario'], choque: Choque, fichas: number, meta: MetaDeAuditoria,
    confirmacion: Parameters<typeof EmailService.enviarConfirmacionRegistro>[2], conHash = true,
  ) {
    if (conHash) await encrypt(usuario.password);
    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_NO_TRAMITADA, meta, choque.entidad ?? undefined, choque.id ?? undefined, {
      motivo: choque.motivo,
      para: enmascararEmail(usuario.email),
    });
    const envio = choque.motivo === 'correo_de_cuenta'
      ? EmailService.enviarSolicitudNoTramitada(usuario.email, usuario.nombre)
      : EmailService.enviarConfirmacionRegistro(usuario.email, usuario.nombre, confirmacion);
    envio.catch((error) => {
      console.error(`❌ [Error Email] Fallo al avisar a ${enmascararEmail(usuario.email)} de un alta no tramitada:`, error);
    });
    return { fichas, message: MENSAJE_ALTA, creada: false, retenida: false };
  }

  /**
   * Pedir volver tras una baja.
   *
   * La ficha de quien se fue conserva su `fechaBaja`, así que no aparece en la
   * cola de pendientes, que busca las que nunca han estado activas. Borrar esa
   * fecha para colarla ahí perdería cuándo se marchó, de modo que la petición
   * se marca aparte y la cola la recoge por esa marca.
   *
   * SEGURIDAD: responde lo mismo exista o no la ficha. Si distinguiera, el
   * formulario serviría para averiguar qué DNI están en el censo probándolos
   * uno a uno.
   */
  static async solicitarReactivacion({ dni }: ReactivacionDto) {
    const ficha = await db.hermano.findFirst({
      // Una baja por fallecimiento no «pide volver»: con el DNI de un difunto
      // se le colaría a Secretaría en la cola. El OR, porque `not` deja fuera
      // también las bajas sin motivo (NULL).
      where: { dni, activo: false, fechaBaja: { not: null }, OR: [{ motivoBaja: null }, { motivoBaja: { not: MotivoBaja.FALLECIMIENTO } }] },
      select: { id: true, reactivacionSolicitada: true },
    });

    // Insistir no reescribe la fecha: a Secretaría le importa desde cuándo
    // espera esta persona, no cuándo volvió a pulsar el botón.
    if (ficha && !ficha.reactivacionSolicitada) {
      await db.hermano.update({ where: { id: ficha.id }, data: { reactivacionSolicitada: new Date() } });
    }

    return { message: 'Si hay una ficha a tu nombre, Secretaría la revisará y se pondrá en contacto contigo.' };
  }
}
