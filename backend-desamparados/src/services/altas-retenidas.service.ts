import { Prisma } from '@prisma/client';
import db from '../config/db';
import { RegistroService, type ChoqueDeDni } from './registro.service';
import { AuditoriaService, ACCIONES_AUDITORIA, type MetaDeAuditoria } from './auditoria.service';
import { HttpError, NotFoundError } from '../utils/error.handle';
import { borrarDocumentosPrivados, documentosDelAlta } from '../utils/documentos-privados.js';
import { documentoValido, ESPERADO_POR_TIPO, normalizarDocumento, tipoPorElNumero, type TipoDocumento } from '../domain/documento-identidad.js';
import { nacimientoDeQuienManda } from './registro.service';
import type { RegisterDto } from '../dtos/auth.dto';
import { apellidosTrasCambio } from '../domain/apellidos.js';

/**
 * Las altas por la web con un DNI ya registrado (ver `RegistroService.retener`).
 *
 * Quien se registró recibió la respuesta de cualquier alta: no se le puede
 * decir que el DNI ya está, porque eso diría quién es hermano. Aquí es
 * Secretaría quien lo ve, comprueba quién es la persona (por teléfono o en
 * persona) y decide: tramitarla con el DNI bueno, que la convierte en una
 * solicitud normal pendiente de aprobar, o descartarla.
 */

/** Lo que se guarda del formulario: el alta sin la contraseña, que va cifrada aparte. */
type DatosRetenidos = Omit<RegisterDto, 'usuario' | 'comentarioAdicional'> & { usuario: Omit<RegisterDto['usuario'], 'password'> };

/** Con quién choca un DNI, como lo ve Secretaría: la cuenta o la ficha y su situación hoy. */
type ConQuien =
  | { tipo: 'cuenta'; nombre: string; apellidos: string }
  | { tipo: 'ficha'; id: number; numeroHermano: number | null; nombre: string; apellidos: string; situacion: 'activo' | 'baja' | 'pendiente'; fechaBaja: Date | null }
  | { tipo: 'ya-no-esta' };

/** Pasados estos días sin atender, se borra con sus documentos: son datos personales sin uso. */
export const DIAS_DE_RETENCION = 60;

const MOTIVOS: Record<ChoqueDeDni['motivo'], string> = {
  dni_de_cuenta: 'ya es de otra cuenta',
  dni_en_el_censo: 'ya está en el censo',
  dni_de_menor_en_el_censo: 'ya está en el censo',
  dni_de_adulto_de_la_familia: 'ya está registrado',
};

/** La posición de un adulto de la familia en su choque (`familiar-2` → 2), o null si el choque es de otro. */
const posicionDeFamiliar = (quien: ChoqueDeDni['quien']): number | null =>
  typeof quien === 'string' && quien.startsWith('familiar-') ? Number(quien.slice('familiar-'.length)) : null;

/**
 * El número corregido por Secretaría, comprobado con el tipo de documento de
 * esa persona en la solicitud (un pasaporte no lleva letra de control). Sin
 * tipo, el de antes de haberlo: DNI o NIE.
 */
function numeroCorregido(escrito: string, tipo: TipoDocumento | undefined): string {
  const deVerdad = tipo ?? tipoPorElNumero(escrito);
  const numero = normalizarDocumento(escrito, deVerdad);
  if (!documentoValido(deVerdad, numero)) throw new HttpError(`«${escrito}» no es ${ESPERADO_POR_TIPO[deVerdad]}.`);
  return numero;
}

export class AltasRetenidasService {
  /**
   * Las retenidas, de la más antigua a la más reciente, con sus choques
   * buscados de nuevo: el que había al recibirla pudo resolverse (otra ficha
   * cambió de DNI) o cambiar de situación (una baja que ya volvió).
   */
  static async listar() {
    const filas = await db.altaRetenida.findMany({ orderBy: [{ creadaEl: 'asc' }, { id: 'asc' }] });
    return Promise.all(filas.map(async (fila) => {
      const datos = fila.datos as unknown as DatosRetenidos;
      const choques = await RegistroService.buscarChoquesDeDni(datos);
      const menores = datos.menores ?? [];
      const adultos = datos.adultos ?? [];
      return {
        id: fila.id,
        creadaEl: fila.creadaEl,
        nombre: datos.usuario.nombre,
        apellidos: datos.usuario.apellidos,
        email: datos.usuario.email,
        telefono: datos.usuario.telefono,
        diceQueYaEsHermano: datos.diceQueYaEsHermano === true,
        // Quiénes trae el alta: el adulto (hermano o solo quien apunta), los
        // menores y los otros adultos (`familiar-<posición>`).
        personas: [
          { quien: 'adulto' as const, nombre: datos.usuario.nombre, apellidos: datos.usuario.apellidos, dni: datos.usuario.dni, tipoDocumento: datos.usuario.tipoDocumento ?? tipoPorElNumero(datos.usuario.dni), fechaNacimiento: nacimientoDeQuienManda(datos) ?? null, seHaceHermano: Boolean(datos.titular) },
          ...menores.map((menor, indice) => ({
            quien: indice, nombre: menor.nombre, apellidos: apellidosTrasCambio(menor)?.apellidos ?? datos.usuario.apellidos,
            dni: menor.dni || null, tipoDocumento: menor.dni ? menor.tipoDocumento ?? tipoPorElNumero(menor.dni) : null, fechaNacimiento: menor.fechaNacimiento, seHaceHermano: true,
          })),
          ...adultos.map((adulto, indice) => ({
            quien: `familiar-${indice}` as const, nombre: adulto.nombre, apellidos: apellidosTrasCambio(adulto)?.apellidos ?? '',
            dni: adulto.dni, tipoDocumento: adulto.tipoDocumento ?? tipoPorElNumero(adulto.dni), fechaNacimiento: adulto.fechaNacimiento, seHaceHermano: true,
          })),
        ],
        choques: await Promise.all(choques.map(async (choque) => ({
          quien: choque.quien, motivo: choque.motivo, dni: choque.dni, con: await AltasRetenidasService.conQuien(choque),
        }))),
      };
    }));
  }

  private static async conQuien(choque: ChoqueDeDni): Promise<ConQuien> {
    if (choque.entidad === 'user') {
      const cuenta = await db.user.findUnique({ where: { id: choque.id }, select: { nombre: true, apellidos: true } });
      return cuenta ? { tipo: 'cuenta', ...cuenta } : { tipo: 'ya-no-esta' };
    }
    const ficha = await db.hermano.findUnique({
      where: { id: choque.id },
      select: { id: true, numeroHermano: true, nombre: true, apellidos: true, activo: true, fechaBaja: true },
    });
    if (!ficha) return { tipo: 'ya-no-esta' };
    const { activo, ...resto } = ficha;
    return { tipo: 'ficha', ...resto, situacion: activo ? 'activo' : ficha.fechaBaja ? 'baja' : 'pendiente' };
  }

  /**
   * Tramitarla con los DNI corregidos: se crean la cuenta y las fichas como en
   * cualquier alta y pasa a Solicitudes, donde se aprueba como las demás. Si
   * algún DNI sigue registrado, se dice cuál: quien lo ve es Secretaría.
   */
  static async tramitar(
    id: number,
    correcciones: { adulto?: string; menores?: { indice: number; dni: string }[]; familiares?: { indice: number; dni: string }[] },
    meta: MetaDeAuditoria = {},
  ) {
    const fila = await db.altaRetenida.findUnique({ where: { id } });
    if (!fila) throw new NotFoundError('Esa solicitud retenida ya no está: puede que otra persona la haya tramitado o descartado.');

    const datos = structuredClone(fila.datos as unknown as DatosRetenidos);
    const menores = datos.menores ?? [];
    const adultos = datos.adultos ?? [];
    if (correcciones.adulto) datos.usuario.dni = numeroCorregido(correcciones.adulto, datos.usuario.tipoDocumento);
    for (const { indice, dni } of correcciones.menores ?? []) {
      if (!menores[indice]) throw new HttpError('Ese menor no está en la solicitud.');
      menores[indice].dni = numeroCorregido(dni, menores[indice].tipoDocumento);
    }
    for (const { indice, dni } of correcciones.familiares ?? []) {
      if (!adultos[indice]) throw new HttpError('Ese familiar no está en la solicitud.');
      adultos[indice].dni = numeroCorregido(dni, adultos[indice].tipoDocumento);
    }
    const dnis = [...menores.map((m) => m.dni), ...adultos.map((a) => a.dni)].filter((d): d is string => Boolean(d));
    if (new Set(dnis).size !== dnis.length || dnis.includes(datos.usuario.dni)) {
      throw new HttpError('Hay dos personas de la solicitud con el mismo DNI.');
    }
    // El correo de un adulto pudo pasar a ser de otra cuenta mientras esperaba.
    const deOtra = adultos.length > 0
      ? await db.user.findFirst({ where: { email: { in: adultos.map((a) => a.email) } }, select: { email: true } })
      : null;
    if (deOtra) {
      throw new HttpError(`El correo ${deOtra.email} de un familiar ya es de otra cuenta: descarta la solicitud y que se apunte de nuevo sin él.`, 409);
    }

    if (await db.user.findFirst({ where: { email: datos.usuario.email }, select: { id: true } })) {
      throw new HttpError('El correo de esta solicitud ya es de otra cuenta, así que no se puede tramitar: descártala y ayúdale a entrar con su cuenta.', 409);
    }
    const siguen = await RegistroService.buscarChoquesDeDni(datos);
    if (siguen.length > 0) {
      const de = (c: ChoqueDeDni) => {
        if (c.quien === 'adulto') return 'del adulto';
        const familiar = posicionDeFamiliar(c.quien);
        if (familiar !== null) return `de ${adultos[familiar]?.nombre ?? 'un familiar'}`;
        return `de ${menores[c.quien as number]?.nombre ?? 'un menor'}`;
      };
      const cuales = siguen.map((c) => `${c.dni} (${de(c)}) ${MOTIVOS[c.motivo]}`);
      throw new HttpError(`Sigue registrado: ${cuales.join('; ')}. Corrígelo o descarta la solicitud.`, 409);
    }

    let creada;
    try {
      // Las contraseñas de los adultos que pusieron su acceso, cifradas aparte.
      const contrasenas = await RegistroService.contrasenasDeAdultos(adultos, (fila.passwordsAdultos as (string | null)[] | null) ?? []);
      creada = await RegistroService.crearCuentaYFichas(datos, fila.password, fila.creadaEl, contrasenas);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new HttpError('Otra alta con ese DNI o ese correo acaba de entrar. Vuelve a cargar las solicitudes.', 409);
      }
      throw error;
    }
    // Los documentos pasan a la ficha: se borra la fila, no los ficheros.
    await db.altaRetenida.deleteMany({ where: { id } });
    // Los adultos de la familia reciben ahora su invitación: hasta tramitarla
    // no tenían cuenta en la que completar nada.
    RegistroService.avisarAdultos(creada.adultos);

    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_RETENIDA_TRAMITAR, meta, 'user', creada.user.id, {
      retenida: id,
      corregidos: [
        ...(correcciones.adulto ? ['adulto'] : []),
        ...(correcciones.menores ?? []).map((m) => `menor ${m.indice + 1}`),
        ...(correcciones.familiares ?? []).map((f) => `familiar ${f.indice + 1}`),
      ],
    });
    return { message: 'Tramitada: ya está entre las solicitudes, lista para aprobar.' };
  }

  /**
   * Descartarla: se borra con sus documentos. No se escribe a nadie: el correo
   * del formulario puede ser de quien usó un DNI ajeno, y si era un error,
   * Secretaría ya habrá hablado con la persona.
   */
  static async descartar(id: number, meta: MetaDeAuditoria = {}) {
    const fila = await db.altaRetenida.findUnique({ where: { id }, select: { datos: true } });
    if (!fila) throw new NotFoundError('Esa solicitud retenida ya no está: puede que otra persona la haya tramitado o descartado.');
    await db.altaRetenida.deleteMany({ where: { id } });
    await borrarDocumentosPrivados(documentosDelAlta((fila.datos as unknown as DatosRetenidos).documentos));
    // Solo el id: guardar aquí el nombre desharía el borrado.
    await AuditoriaService.log(ACCIONES_AUDITORIA.ALTA_RETENIDA_DESCARTAR, meta, 'altaRetenida', id, {});
    return { message: 'Solicitud descartada y borrada.' };
  }

  /** Las que llevan más de `DIAS_DE_RETENCION` días sin atender: fuera, con sus documentos. */
  static async borrarCaducadas(ahora = new Date()) {
    const limite = new Date(ahora.getTime() - DIAS_DE_RETENCION * 24 * 60 * 60 * 1000);
    const viejas = await db.altaRetenida.findMany({ where: { creadaEl: { lt: limite } }, select: { id: true, datos: true } });
    for (const vieja of viejas) {
      await db.altaRetenida.deleteMany({ where: { id: vieja.id } });
      await borrarDocumentosPrivados(documentosDelAlta((vieja.datos as unknown as DatosRetenidos).documentos));
    }
    return viejas.length;
  }
}
