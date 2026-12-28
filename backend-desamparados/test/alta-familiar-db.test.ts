// test/alta-familiar-db.test.ts
//
// El alta familiar: una familia entera en una solicitud. Los menores cuelgan
// de quien los apunta; cada adulto tiene su propia cuenta, ligada a la de
// quien lo apuntó, y completa él lo suyo con su invitación. Secretaría ve la
// familia junta y no aprueba a nadie que no haya completado.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomInt } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { ponerTransporte } from '../src/services/correos/envio.js';
import { RegistroService } from '../src/services/registro.service.js';
import { AltasRetenidasService } from '../src/services/altas-retenidas.service.js';
import { SolicitudesService } from '../src/services/solicitudes.service.js';
import { AltaFamiliarService, type CompletarAltaDto } from '../src/services/alta-familiar.service.js';
import { AuthService } from '../src/services/auth.service.js';
import { esperarInvitaciones } from '../src/services/alta-familiar/invitacion.js';
import type { AdultoAltaDto, RegisterDto } from '../src/dtos/auth.dto.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import type { CorreoParaBuzon } from '../src/utils/buzon-pruebas.js';
import { verified as compare } from '../src/utils/bcrypt.handle.js';
import { SIN_DB } from './fixtures/sin-db.js';
import { encenderModulos } from './fixtures/modulos.js';
import { conNumerosVisibles } from './fixtures/numero-visible.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';

// Aquí se prueba cómo se reparten los números: con el ajuste encendido.
conNumerosVisibles();

// Lo que estas pruebas necesitan encendido: la base local puede tenerlo apagado.
const MODULOS = ['remesas'] as const;
let restaurarModulos: (() => Promise<void>) | undefined;

const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';
const dniValido = (n: number) => `${String(n).padStart(8, '0')}${LETRAS[n % 23]}`;
const sufijo = `${Date.now().toString(36)}${randomInt(0, 1e6).toString(36)}`;
let siguienteDni = 60_000_000 + randomInt(0, 900_000);
const nuevoDni = () => dniValido(siguienteDni++);
const correos: string[] = [];
let contador = 0;
const nuevoCorreo = (quien: string) => {
  contador += 1;
  const email = `${quien}-${contador}-${sufijo}@ejemplo.test`;
  correos.push(email);
  return email;
};

const titular = { sexo: 'HOMBRE', estadoCivil: 'CASADO', fechaBautismo: '1979-08-12' } as RegisterDto['titular'];
const adulto = (datos: Partial<AdultoAltaDto> = {}): AdultoAltaDto => ({
  nombre: 'María', primerApellido: 'Martín', segundoApellido: 'López', dni: nuevoDni(),
  email: nuevoCorreo('maria'), parentesco: 'CONYUGE', fechaNacimiento: '1982-03-14', ...datos,
});
const alta = (extra: Partial<RegisterDto> = {}): RegisterDto => ({
  usuario: {
    email: nuevoCorreo('antonio'), dni: nuevoDni(), password: 'Trono-Alameda-84-Verde', nombre: 'Antonio', apellidos: 'Ruiz Gómez',
    fechaNacimiento: '1979-07-05', aceptarPolitica: true,
    telefono: '661223344', direccion: 'Calle Alameda 84', poblacion: 'Málaga', codigoPostal: '29013',
  },
  titular,
  ...extra,
});
const completo = (token: string, extra: Partial<CompletarAltaDto> = {}): CompletarAltaDto => ({
  token, nombre: 'María', primerApellido: 'Martín', segundoApellido: 'López', fechaNacimiento: '1982-03-14',
  sexo: 'MUJER', estadoCivil: 'CASADO', fechaBautismo: '1982-05-22', password: 'Cirio-Verde-Plaza-27', aceptarPolitica: true,
  autorizaImagen: true, ...extra,
});

const enviados: CorreoParaBuzon[] = [];
let dbDisponible = false;
let server: Server;
let baseUrl: string;
const usuariosDePrueba: number[] = [];

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), 3000).unref());
  dbDisponible = (await Promise.race([db.$queryRaw`SELECT 1`.then(() => 'ok' as const).catch(() => 'error' as const), timeout])) === 'ok';
  if (dbDisponible) restaurarModulos = await encenderModulos([...MODULOS]);
  ponerTransporte({ sendMail: async (correo) => { enviados.push(correo); } });
});

after(async () => {
  await restaurarModulos?.();
  server.close();
  ponerTransporte(undefined);
  if (dbDisponible) {
    await esperarInvitaciones();
    const usuarios = await db.user.findMany({ where: { email: { in: correos } }, select: { id: true } });
    const ids = [...usuarios.map((u) => u.id), ...usuariosDePrueba];
    await db.auditLog.deleteMany({ where: { OR: [{ userId: { in: ids } }, { entityType: 'user', entityId: { in: ids.map(String) } }] } });
    await db.user.updateMany({ where: { id: { in: ids } }, data: { altaFamiliarDeId: null } });
    await db.hermano.deleteMany({ where: { userId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: usuarios.map((u) => u.id) } } });
    for (const id of usuariosDePrueba) await borrarUsuarioPrueba(id);
    const retenidas = await db.altaRetenida.findMany({ select: { id: true, datos: true } });
    for (const r of retenidas) {
      if (correos.includes((r.datos as { usuario: { email: string } }).usuario.email)) await db.altaRetenida.delete({ where: { id: r.id } });
    }
  }
  await db.$disconnect();
});

/** Un enlace de invitación conocido para la cuenta de un invitado (el del correo no se ve). */
async function enlaceDe(email: string) {
  await esperarInvitaciones();
  const cuenta = await db.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  return AuthService.crearEnlaceDeContrasena(cuenta.id, 24, { invitacion: true });
}

const familiaDe = async (email: string) => {
  const { data } = await SolicitudesService.getSolicitudesPendientes({ limit: '100' });
  return { familia: data.find((s) => s.email === email), data };
};

describe('el alta con adultos de la familia', () => {
  test('cada adulto tiene su cuenta, bloqueada y ligada; Solicitudes enseña la familia junta', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const pedida = alta({ menores: [{ nombre: 'Pablo', fechaNacimiento: '2015-04-11', parentesco: 'HIJO' }], adultos: [adulto()] });
    const r = await RegistroService.registerUser(pedida);
    assert.equal(r.creada, true);
    assert.equal(r.fichas, 3);

    const cabeza = await db.user.findUniqueOrThrow({ where: { email: pedida.usuario.email }, select: { id: true } });
    const invitado = await db.user.findUniqueOrThrow({
      where: { email: pedida.adultos![0].email },
      select: { id: true, active: true, altaFamiliarDeId: true, altaFamiliarParentesco: true, altaCompletadaEn: true, telefono: true, hermanos: { select: { esTitular: true, activo: true, dni: true } } },
    });
    assert.equal(invitado.active, false);
    assert.equal(invitado.altaFamiliarDeId, cabeza.id);
    assert.equal(invitado.altaFamiliarParentesco, 'CONYUGE');
    assert.equal(invitado.altaCompletadaEn, null);
    assert.equal(invitado.telefono, '661223344', 'hereda el teléfono de casa');
    assert.deepEqual(invitado.hermanos, [{ esTitular: true, activo: false, dni: pedida.adultos![0].dni }]);

    await esperarInvitaciones();
    const conInvitacion = await db.user.findUniqueOrThrow({ where: { id: invitado.id }, select: { invitadoEn: true, invitacionCaducaEn: true } });
    assert.ok(conInvitacion.invitadoEn, 'le sale la invitación');
    assert.ok(conInvitacion.invitacionCaducaEn! > new Date(Date.now() + 13 * 86_400_000), 'con 14 días');

    const { familia, data } = await familiaDe(pedida.usuario.email);
    assert.ok(familia);
    assert.equal(familia.hermanos.length, 2, 'el titular y el menor');
    assert.equal(familia.familiares.length, 1);
    assert.equal(familia.familiares[0].estado, 'esperando');
    assert.ok(!data.some((s) => s.id === invitado.id), 'el invitado no sale suelto');
  });

  test('las reglas del propio formulario: edades, DNI y correos sin repetir, y nunca solo adultos', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    await assert.rejects(RegistroService.registerUser(alta({ adultos: [adulto({ fechaNacimiento: '2012-01-01' })] })), /apúntalo como menor/);
    const comun = nuevoDni();
    await assert.rejects(RegistroService.registerUser(alta({ adultos: [adulto({ dni: comun }), adulto({ dni: comun })] })), /mismo DNI/);
    const pedida = alta();
    await assert.rejects(RegistroService.registerUser({ ...pedida, adultos: [adulto({ email: pedida.usuario.email })] }), /propio correo/);
    await assert.rejects(RegistroService.registerUser({ ...alta(), titular: undefined, adultos: [adulto()] }), /apuntarte tú también/);
  });

  test('un adulto con el correo de otra cuenta se queda fuera sin decirlo; el resto sigue', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const ocupado = alta();
    await RegistroService.registerUser(ocupado);
    const pedida = alta({ adultos: [adulto({ email: ocupado.usuario.email })] });
    const r = await RegistroService.registerUser(pedida);
    assert.equal(r.creada, true);
    const cabeza = await db.user.findUniqueOrThrow({ where: { email: pedida.usuario.email }, select: { id: true } });
    assert.equal(await db.user.count({ where: { altaFamiliarDeId: cabeza.id } }), 0);
  });

  test('un adulto con un DNI registrado retiene el alta, y se tramita con el DNI corregido', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const ocupado = alta();
    await RegistroService.registerUser(ocupado);
    const pedida = alta({ adultos: [adulto({ dni: ocupado.usuario.dni })] });
    const r = await RegistroService.registerUser(pedida);
    assert.equal(r.retenida, true);

    const { retenidas } = await SolicitudesService.getSolicitudesPendientes();
    const vista = retenidas.find((v) => v.email === pedida.usuario.email)!;
    assert.deepEqual(vista.choques.map((c) => [c.quien, c.motivo]), [['familiar-0', 'dni_de_adulto_de_la_familia']]);
    assert.ok(vista.personas.some((p) => p.quien === 'familiar-0' && p.nombre === 'María'));

    await AltasRetenidasService.tramitar(vista.id, { familiares: [{ indice: 0, dni: nuevoDni() }] });
    const cabeza = await db.user.findUniqueOrThrow({ where: { email: pedida.usuario.email }, select: { id: true } });
    assert.equal(await db.user.count({ where: { altaFamiliarDeId: cabeza.id, email: pedida.adultos![0].email } }), 1);
  });

  const ACCESO = { password: 'Cirio-Verde-Plaza-27', aceptarPolitica: true as const, boletin: true, autorizaImagen: true };

  test('el adulto que pone su acceso en el formulario tiene la cuenta lista: sin invitación, con aviso', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    enviados.length = 0;
    const pedida = alta({ adultos: [adulto({ sexo: 'MUJER', estadoCivil: 'CASADO', telefono: '622334455', acceso: ACCESO }), adulto()] });
    await RegistroService.registerUser(pedida);
    await esperarInvitaciones();

    const [conAcceso, sinAcceso] = await Promise.all(pedida.adultos!.map((a) => db.user.findUniqueOrThrow({
      where: { email: a.email },
      select: { password: true, active: true, altaCompletadaEn: true, contrasenaPuestaEn: true, invitadoEn: true, telefono: true, hermanos: { select: { sexo: true, estadoCivil: true, boletin: true, autorizaImagen: true } } },
    })));
    assert.ok(conAcceso.altaCompletadaEn, 'ya ha completado: no hay nada que esperar de él');
    assert.ok(conAcceso.contrasenaPuestaEn);
    assert.equal(conAcceso.invitadoEn, null, 'ni invitación ni enlace');
    assert.equal(conAcceso.active, false, 'pero no entra hasta que Secretaría apruebe');
    assert.ok(await compare(ACCESO.password, conAcceso.password), 'con la contraseña que escribió');
    assert.equal(conAcceso.telefono, '622334455', 'su teléfono, no el de casa');
    assert.deepEqual(conAcceso.hermanos, [{ sexo: 'MUJER', estadoCivil: 'CASADO', boletin: true, autorizaImagen: true }]);

    assert.equal(sinAcceso.altaCompletadaEn, null);
    assert.ok(sinAcceso.invitadoEn, 'quien no estaba delante recibe su invitación');

    const aEl = enviados.filter((c) => c.to === pedida.adultos![0].email);
    assert.equal(aEl.length, 1, 'un solo correo: el aviso de que se ha creado su cuenta');
    assert.match(aEl[0].subject, /Se ha creado tu cuenta/);
  });

  test('retenida con un adulto que puso su acceso: su contraseña no queda en claro y vale al tramitar', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const ocupado = alta();
    await RegistroService.registerUser(ocupado);
    const pedida = alta({ adultos: [adulto({ dni: ocupado.usuario.dni, sexo: 'MUJER', estadoCivil: 'CASADO', acceso: ACCESO })] });
    assert.equal((await RegistroService.registerUser(pedida)).retenida, true);

    const fila = (await db.altaRetenida.findMany()).find((r) => (r.datos as { usuario: { email: string } }).usuario.email === pedida.usuario.email)!;
    assert.ok(!JSON.stringify(fila.datos).includes(ACCESO.password), 'ni rastro de la contraseña en los datos');
    const cifradas = fila.passwordsAdultos as (string | null)[];
    assert.equal(cifradas.length, 1);
    assert.ok(await compare(ACCESO.password, cifradas[0]!));

    await AltasRetenidasService.tramitar(fila.id, { familiares: [{ indice: 0, dni: nuevoDni() }] });
    const cuenta = await db.user.findUniqueOrThrow({ where: { email: pedida.adultos![0].email }, select: { password: true, altaCompletadaEn: true } });
    assert.ok(cuenta.altaCompletadaEn);
    assert.ok(await compare(ACCESO.password, cuenta.password), 'entra con la que escribió, no con otra');
  });

  test('al tramitar, el número corregido se comprueba según el tipo de documento de esa persona', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const ocupado = alta();
    await RegistroService.registerUser(ocupado);
    const pedida = alta({ adultos: [adulto({ dni: ocupado.usuario.dni })] });
    await RegistroService.registerUser(pedida);
    const fila = (await db.altaRetenida.findMany()).find((r) => (r.datos as { usuario: { email: string } }).usuario.email === pedida.usuario.email)!;
    await assert.rejects(AltasRetenidasService.tramitar(fila.id, { familiares: [{ indice: 0, dni: '12345678A' }] }), /no es un DNI/);
    await assert.rejects(AltasRetenidasService.tramitar(fila.id, { familiares: [{ indice: 0, dni: 'PA1234567' }] }), /no es un DNI/, 'un pasaporte donde iba un DNI tampoco');
    await AltasRetenidasService.descartar(fila.id);
  });
});

describe('el invitado con su enlace', () => {
  test('ve lo que escribieron de él, completa lo suyo una sola vez y espera a Secretaría', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const pedida = alta({ adultos: [adulto()] });
    await RegistroService.registerUser(pedida);
    const token = await enlaceDe(pedida.adultos![0].email);

    const datos = await AltaFamiliarService.datosDeLaInvitacion(token);
    assert.equal(datos.nombre, 'María');
    assert.equal(datos.fechaNacimiento, '1982-03-14');
    assert.equal(datos.quien, 'Antonio Ruiz Gómez');

    await assert.rejects(AltaFamiliarService.completar(completo(token, { fechaBautismo: '1980-01-01' }), {}), /fecha de bautismo/);
    await AltaFamiliarService.completar(completo(token, { nombre: 'María José' }), {});
    const cuenta = await db.user.findUniqueOrThrow({
      where: { email: pedida.adultos![0].email },
      select: { active: true, altaCompletadaEn: true, nombre: true, hermanos: { select: { nombre: true, sexo: true, autorizaImagen: true, fechaBautismo: true } } },
    });
    assert.equal(cuenta.active, false, 'sigue bloqueada hasta que se apruebe');
    assert.ok(cuenta.altaCompletadaEn);
    assert.equal(cuenta.nombre, 'María José');
    assert.equal(cuenta.hermanos[0].sexo, 'MUJER');
    assert.equal(cuenta.hermanos[0].autorizaImagen, true);

    await assert.rejects(AltaFamiliarService.completar(completo(token), {}), /no es válido o ha caducado/, 'el enlace ya está gastado');
    const { familia } = await familiaDe(pedida.usuario.email);
    assert.equal(familia!.familiares[0].estado, 'lista');
  });

  test('si no quiere, se borran su cuenta y su ficha; la familia sigue', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const pedida = alta({ adultos: [adulto()] });
    await RegistroService.registerUser(pedida);
    await AltaFamiliarService.renunciar(await enlaceDe(pedida.adultos![0].email));
    assert.equal(await db.user.count({ where: { email: pedida.adultos![0].email } }), 0);
    assert.equal(await db.user.count({ where: { email: pedida.usuario.email } }), 1);
  });

  test('las rutas: un enlace malo no dice nada y el alta desde la cuenta pide sesión', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const datos = await fetch(`${baseUrl}/api/auth/alta-invitada/datos`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'a'.repeat(64) }),
    });
    assert.equal(datos.status, 400);
    const sinSesion = await fetch(`${baseUrl}/api/hermanos/mi-familia/alta`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ menores: [] }),
    });
    assert.equal(sinSesion.status, 401);
  });
});

describe('Secretaría con la familia', () => {
  test('no aprueba a un invitado sin completar; «solo los listos» aprueba al resto', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const pedida = alta({ adultos: [adulto()] });
    await RegistroService.registerUser(pedida);
    const cabeza = await db.user.findUniqueOrThrow({ where: { email: pedida.usuario.email }, select: { id: true } });
    const invitado = await db.user.findUniqueOrThrow({ where: { email: pedida.adultos![0].email }, select: { id: true } });

    await assert.rejects(SolicitudesService.aprobarFamilia(cabeza.id), /Falta que complete sus datos: María/);
    await assert.rejects(SolicitudesService.aprobarSolicitud(invitado.id), /aún no ha completado/);

    const r = await SolicitudesService.aprobarFamilia(cabeza.id, { soloListas: true });
    assert.match(r.message, /Siguen esperando sus datos: María/);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: cabeza.id } })).active, true);

    // La familia sigue en Solicitudes por el invitado, aunque la cuenta ya esté dentro.
    const { familia } = await familiaDe(pedida.usuario.email);
    assert.equal(familia?.hermanos.length, 0);
    assert.equal(familia?.familiares.length, 1);

    await AltaFamiliarService.completar(completo(await enlaceDe(pedida.adultos![0].email)), {});
    await SolicitudesService.aprobarFamilia(cabeza.id);
    const dentro = await db.user.findUniqueOrThrow({ where: { id: invitado.id }, select: { active: true, hermanos: { select: { activo: true, numeroHermano: true } } } });
    assert.equal(dentro.active, true);
    assert.equal(dentro.hermanos[0].activo, true);
    assert.ok(dentro.hermanos[0].numeroHermano);
    assert.equal((await familiaDe(pedida.usuario.email)).familia, undefined, 'y la familia sale de Solicitudes');
  });

  test('rechazar a una persona: el invitado se borra entero, un menor solo su ficha', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const pedida = alta({ menores: [{ nombre: 'Pablo', fechaNacimiento: '2015-04-11' }, { nombre: 'Lucía', fechaNacimiento: '2019-09-02' }], adultos: [adulto()] });
    await RegistroService.registerUser(pedida);
    const cabeza = await db.user.findUniqueOrThrow({ where: { email: pedida.usuario.email }, select: { id: true, hermanos: { where: { nombre: 'Lucía' }, select: { id: true } } } });
    const invitado = await db.user.findUniqueOrThrow({ where: { email: pedida.adultos![0].email }, select: { id: true, hermanos: { select: { id: true } } } });

    await SolicitudesService.rechazarPersona(invitado.hermanos[0].id);
    assert.equal(await db.user.count({ where: { id: invitado.id } }), 0);

    await SolicitudesService.rechazarPersona(cabeza.hermanos[0].id);
    assert.equal(await db.hermano.count({ where: { userId: cabeza.id } }), 2, 'quedan el titular y Pablo');
    assert.equal(await db.user.count({ where: { id: cabeza.id } }), 1);
  });
});

describe('«Finalizar en Secretaría»', () => {
  test('apartarla la cambia de lista sin aprobarla, deja de contar y se puede devolver', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const pedida = alta();
    await RegistroService.registerUser(pedida);
    const { id } = await db.user.findUniqueOrThrow({ where: { email: pedida.usuario.email }, select: { id: true } });
    const secretaria = await crearUsuarioPrueba(Role.SECRETARIA);
    usuariosDePrueba.push(secretaria.id);
    const raso = await crearUsuarioPrueba(Role.USER);
    usuariosDePrueba.push(raso.id);
    const pedir = (quien: number, rol: Role, method: string) => fetch(`${baseUrl}/api/hermanos/admin/solicitudes/${id}/secretaria`, {
      method, headers: { Cookie: `${COOKIE_CMS}=${generateToken(quien, rol)}` },
    });
    const esta = async (lista: string) => (await SolicitudesService.getSolicitudesPendientes({ limit: '100', lista })).data.some((s) => s.id === id);

    assert.equal(await esta('atender'), true);
    assert.equal(await esta('secretaria'), false);
    assert.ok([401, 403].includes((await pedir(raso.id, Role.USER, 'POST')).status), 'un hermano raso no puede');

    const correosAntes = enviados.length;
    assert.equal((await pedir(secretaria.id, Role.SECRETARIA, 'POST')).status, 200);
    assert.equal(await esta('atender'), false);
    assert.equal(await esta('secretaria'), true);
    assert.equal(enviados.length, correosAntes, 'no escribe a nadie');
    assert.equal((await db.user.findUniqueOrThrow({ where: { id }, select: { active: true } })).active, false, 'sigue sin aprobar');
    const cifras = await SolicitudesService.getSolicitudesPendientes();
    assert.equal(await SolicitudesService.contarPendientes(), cifras.porAtender + cifras.retenidas.length);
    assert.equal(cifras.meta.total, cifras.porAtender + cifras.enSecretaria);

    assert.equal((await pedir(secretaria.id, Role.SECRETARIA, 'DELETE')).status, 200);
    assert.equal(await esta('atender'), true);

    await SolicitudesService.finalizarEnSecretaria(id, true);
    await SolicitudesService.aprobarFamilia(id);
    assert.equal(await esta('secretaria'), false, 'aprobada, sale de la lista');
    await assert.rejects(SolicitudesService.finalizarEnSecretaria(id, true), /ya no está pendiente/);
  });

  test('si la cuenta apunta a alguien más, vuelve a estar por atender', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const pedida = alta();
    await RegistroService.registerUser(pedida);
    const { id } = await db.user.findUniqueOrThrow({ where: { email: pedida.usuario.email }, select: { id: true } });
    await SolicitudesService.finalizarEnSecretaria(id, true);
    await AltaFamiliarService.altaDesdeLaCuenta(id, { menores: [{ nombre: 'Carmen', fechaNacimiento: '2020-11-18', parentesco: 'HIJO' }] });
    const { data } = await SolicitudesService.getSolicitudesPendientes({ limit: '100', lista: 'atender' });
    assert.ok(data.some((s) => s.id === id));
  });
});

describe('el alta desde la cuenta de un hermano', () => {
  test('los menores, pendientes en su cuenta; los adultos, con la suya; y sale como familia', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const hermano = await crearUsuarioPrueba(Role.USER);
    usuariosDePrueba.push(hermano.id);
    await db.user.update({ where: { id: hermano.id }, data: { apellidos: 'Ruiz Martín' } });
    await db.hermano.create({ data: { userId: hermano.id, esTitular: true, nombre: 'Prueba', apellidos: 'Ruiz Martín', fechaNacimiento: new Date('1980-01-01'), activo: true, numeroHermano: null } });

    const nueva = adulto();
    const r = await AltaFamiliarService.altaDesdeLaCuenta(hermano.id, {
      menores: [{ nombre: 'Carmen', fechaNacimiento: '2026-11-18', parentesco: 'HIJO' }],
      adultos: [nueva],
      pago: { forma: 'DOMICILIACION', iban: 'ES9121000418450200051332', titularidad: 'PROPIA' },
    });
    assert.equal(r.menores, 1);
    assert.equal(r.adultos, 1);

    const carmen = await db.hermano.findFirstOrThrow({ where: { userId: hermano.id, nombre: 'Carmen' } });
    assert.equal(carmen.activo, false);
    assert.equal(carmen.apellidos, 'Ruiz Martín', 'hereda los apellidos de la cuenta');
    assert.equal(carmen.titularidadCuenta, 'FAMILIAR_HERMANO');
    const suya = await db.user.findUniqueOrThrow({ where: { email: nueva.email }, select: { altaFamiliarDeId: true, active: true } });
    assert.deepEqual(suya, { altaFamiliarDeId: hermano.id, active: false });

    const { data } = await SolicitudesService.getSolicitudesPendientes({ limit: '100' });
    const familia = data.find((s) => s.id === hermano.id);
    assert.equal(familia?.hermanos.length, 1);
    assert.equal(familia?.familiares.length, 1);

    await assert.rejects(AltaFamiliarService.altaDesdeLaCuenta(hermano.id, {}), /al menos a un familiar/);
  });
});
