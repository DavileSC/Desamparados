import db from '../../config/db';
import { AuthService } from '../auth.service';
import { EmailService } from '../email.service';

/** Lo que vale el enlace: lo mismo que la invitación del primer acceso. */
export const VALIDEZ_INVITACION_FAMILIAR_HORAS = 14 * 24;

/** Una cuenta que espera a que su dueño complete el alta que otro le pidió. */
export const ESPERANDO_SUS_DATOS = { active: false, altaFamiliarDeId: { not: null }, altaCompletadaEn: null } as const;

/**
 * Manda la invitación a un adulto apuntado por otro. El enlace se guarda solo
 * si el correo sale (como en el primer acceso): si no, el anterior, que sí
 * llegó, sigue valiendo y Solicitudes no la da por enviada.
 *
 * Devuelve si salió. No hace nada si ya la completó o ya no espera.
 */
export async function invitarAdulto(userId: number): Promise<boolean> {
  const cuenta = await db.user.findFirst({
    where: { id: userId, ...ESPERANDO_SUS_DATOS },
    select: { email: true, nombre: true, altaFamiliarDe: { select: { nombre: true, apellidos: true } } },
  });
  if (!cuenta) return false;
  const { token, datos } = AuthService.enlaceSinGuardar(VALIDEZ_INVITACION_FAMILIAR_HORAS, { invitacion: true });
  const quien = cuenta.altaFamiliarDe ? `${cuenta.altaFamiliarDe.nombre} ${cuenta.altaFamiliarDe.apellidos}`.trim() : 'Un familiar';
  const ok = await EmailService.enviarInvitacionAltaFamiliar(cuenta.email, cuenta.nombre, token, {
    horas: VALIDEZ_INVITACION_FAMILIAR_HORAS, quien,
  });
  if (ok) await db.user.update({ where: { id: userId }, data: { ...datos, invitadoEn: new Date() } });
  return ok;
}

/**
 * Las invitaciones de un alta, una tras otra y fuera del tiempo de respuesta:
 * un correo que falla no tumba la solicitud, que ya está guardada, y
 * Secretaría ve en Solicitudes a quién reenviársela.
 */
export function invitarAdultos(ids: number[]): void {
  if (ids.length === 0) return;
  // En fila detrás de las anteriores: así hay una sola cosa que esperar.
  enMarcha = enMarcha.then(async () => {
    for (const id of ids) {
      try {
        await invitarAdulto(id);
      } catch (error) {
        console.error(`❌ [Error Email] Fallo al invitar a completar el alta (cuenta ${id}):`, error instanceof Error ? error.message : error);
      }
    }
  });
}

/**
 * El aviso a los adultos que pusieron su acceso en el mismo envío: su cuenta
 * ya existe y no tienen nada que completar. Por la misma fila que las
 * invitaciones, y por lo mismo: un correo que falla no tumba la solicitud.
 */
export function avisarCuentasCreadas(ids: number[]): void {
  if (ids.length === 0) return;
  enMarcha = enMarcha.then(async () => {
    for (const id of ids) {
      try {
        const cuenta = await db.user.findUnique({
          where: { id },
          select: {
            email: true, nombre: true,
            altaFamiliarDe: { select: { nombre: true, apellidos: true } },
            hermanos: { where: { esTitular: true }, select: { sexo: true }, take: 1 },
          },
        });
        if (!cuenta) continue;
        const quien = cuenta.altaFamiliarDe ? `${cuenta.altaFamiliarDe.nombre} ${cuenta.altaFamiliarDe.apellidos}`.trim() : 'Un familiar';
        await EmailService.enviarCuentaCreadaEnElAltaFamiliar(cuenta.email, cuenta.nombre, { quien, sexo: cuenta.hermanos[0]?.sexo ?? undefined });
      } catch (error) {
        console.error(`❌ [Error Email] Fallo al avisar de la cuenta creada (cuenta ${id}):`, error instanceof Error ? error.message : error);
      }
    }
  });
}

let enMarcha: Promise<void> = Promise.resolve();

/** Para las pruebas: espera a que salgan las invitaciones encoladas. */
export const esperarInvitaciones = () => enMarcha;
