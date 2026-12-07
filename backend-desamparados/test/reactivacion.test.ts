// test/reactivacion.test.ts
//
// Quien se dio de baja y quiere volver. Su ficha conserva la fecha de baja, así
// que no entra en la cola de solicitudes (esa busca las que nunca estuvieron en
// el censo): la petición se marca aparte y Secretaría la ve junto a las altas,
// pero la resuelve reactivando, que le da número nuevo.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomInt } from 'node:crypto';
import db from '../src/config/db.js';
import { RegistroService } from '../src/services/registro.service.js';
import { SolicitudesService } from '../src/services/solicitudes.service.js';
import { CensoService } from '../src/services/censo.service.js';
import { ponerTransporte, type TransporteDeCorreo } from '../src/services/correos/envio.js';
import { SIN_DB } from './fixtures/sin-db.js';
import { conNumerosVisibles } from './fixtures/numero-visible.js';

const enviados: Parameters<TransporteDeCorreo['sendMail']>[0][] = [];


const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';
const dniValido = (n: number) => `${String(n).padStart(8, '0')}${LETRAS[n % 23]}`;

describe('pedir volver tras una baja', () => {
  // Con el ajuste encendido: se prueba el número nuevo. Dentro del describe, y
  // antes que su after(), para que se restaure antes de cerrar la conexión.
  conNumerosVisibles();
  let dbDisponible = false;
  const sufijo = `${Date.now().toString(36)}${randomInt(0, 1e6).toString(36)}`;
  const usuarios: number[] = [];
  const fichas: number[] = [];
  let siguienteDni = 80_000_000 + randomInt(0, 900_000);
  const dniDeBaja = dniValido(siguienteDni++);
  const email = `vuelve-${sufijo}@ejemplo.test`;

  before(async () => {
    ponerTransporte({ sendMail: async (c) => { enviados.push(c); return {}; } });
    const timeout = new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), 3000).unref());
    dbDisponible = (await Promise.race([db.$queryRaw`SELECT 1`.then(() => 'ok' as const).catch(() => 'error' as const), timeout])) === 'ok';
    if (!dbDisponible) return;

    // Un hermano que estuvo en el censo y se dio de baja hace tiempo.
    const user = await db.user.create({
      data: {
        email, dni: dniDeBaja, password: 'x', nombre: 'Antonio', apellidos: 'Vega Ruiz',
        telefono: '600111222', active: false,
      },
    });
    usuarios.push(user.id);
    const ficha = await db.hermano.create({
      data: {
        userId: user.id, nombre: 'Antonio', apellidos: 'Vega Ruiz', dni: dniDeBaja,
        fechaNacimiento: new Date('1980-02-10'), esTitular: true,
        activo: false, fechaBaja: new Date('2024-06-30'), numeroHermano: null,
      },
    });
    fichas.push(ficha.id);
  });

  after(async () => {
    ponerTransporte(undefined);
    if (dbDisponible) {
      await db.auditLog.deleteMany({ where: { entityType: 'hermano', entityId: { in: fichas.map(String) } } });
      await db.hermano.deleteMany({ where: { id: { in: fichas } } });
      await db.user.deleteMany({ where: { id: { in: usuarios } } });
    }
    await db.$disconnect();
  });

  const laFicha = () => db.hermano.findUnique({ where: { id: fichas[0] } });

  test('la petición marca la ficha sin tocar la fecha de baja', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    await RegistroService.solicitarReactivacion({ dni: dniDeBaja, email });

    const ficha = await laFicha();
    assert.ok(ficha!.reactivacionSolicitada, 'queda marcada');
    assert.deepEqual(ficha!.fechaBaja, new Date('2024-06-30'), 'y no se pierde cuándo se fue');
    assert.equal(ficha!.activo, false, 'sigue fuera del censo hasta que Secretaría la mire');
  });

  test('insistir no reescribe desde cuándo espera', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const primera = (await laFicha())!.reactivacionSolicitada;
    await RegistroService.solicitarReactivacion({ dni: dniDeBaja, email });
    assert.deepEqual((await laFicha())!.reactivacionSolicitada, primera);
  });

  test('sale en la cola de Secretaría, aparte de las altas nuevas', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { reactivaciones } = await SolicitudesService.getSolicitudesPendientes();
    const suya = reactivaciones.find((r) => r.id === fichas[0]);
    assert.ok(suya, 'la petición está en la cola');
    assert.equal(suya!.dni, dniDeBaja);
    assert.ok(suya!.fechaBaja, 'y se ve desde cuándo estaba fuera');
  });

  test('responde lo mismo exista o no el DNI: el formulario no delata al censo', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const conFicha = await RegistroService.solicitarReactivacion({ dni: dniDeBaja, email });
    const sinFicha = await RegistroService.solicitarReactivacion({ dni: dniValido(siguienteDni++), email: 'nadie@ejemplo.test' });
    assert.deepEqual(conFicha, sinFicha);
  });

  test('reactivar la atiende: número nuevo y fuera de la cola', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    await CensoService.reactivarHermano(fichas[0], {});

    const ficha = await laFicha();
    assert.equal(ficha!.activo, true);
    assert.equal(ficha!.fechaBaja, null);
    assert.ok(ficha!.numeroHermano, 'vuelve con número');
    assert.equal(ficha!.reactivacionSolicitada, null, 'la petición queda atendida');

    const { reactivaciones } = await SolicitudesService.getSolicitudesPendientes();
    assert.ok(!reactivaciones.some((r) => r.id === fichas[0]));

    // Se le escribe con el número nuevo: el de antes de la baja ya no vale.
    // El correo sale sin que nadie lo espere, así que se le da un momento.
    const suyos = () => enviados.filter((c) => c.to === email);
    for (let i = 0; i < 50 && suyos().length === 0; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(suyos().length, 1, 'un aviso de la vuelta');
    assert.match(suyos()[0].subject, /De nuevo en el censo/);
    assert.match(String(suyos()[0].html), new RegExp(`\\b${ficha!.numeroHermano}\\b`), 'con su número nuevo');
  });

  test('descartarla la saca de la cola y la deja de baja como estaba', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    // Se vuelve a dejar de baja y a pedir, para probar el otro botón.
    await db.hermano.update({
      where: { id: fichas[0] },
      data: { activo: false, fechaBaja: new Date('2024-06-30'), numeroHermano: null },
    });
    await RegistroService.solicitarReactivacion({ dni: dniDeBaja, email });

    await SolicitudesService.descartarReactivacion(fichas[0], {});
    const ficha = await laFicha();
    assert.equal(ficha!.reactivacionSolicitada, null);
    assert.equal(ficha!.activo, false, 'no se reactiva de rebote');
    assert.ok(ficha!.fechaBaja, 'y sigue constando cuándo se fue');

    await assert.rejects(() => SolicitudesService.descartarReactivacion(fichas[0], {}), /ya no está/);
  });

  test('un difunto no «pide volver»; si se dio por fallecido por error, reactivarlo borra la defunción', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    await db.hermano.update({
      where: { id: fichas[0] },
      data: { activo: false, fechaBaja: new Date('2025-03-01'), motivoBaja: 'FALLECIMIENTO', fechaDefuncion: new Date('2025-03-01'), reactivacionSolicitada: null, numeroHermano: null },
    });
    const respuesta = await RegistroService.solicitarReactivacion({ dni: dniDeBaja, email });
    assert.match(respuesta.message, /Si hay una ficha a tu nombre/, 'responde lo mismo que siempre');
    assert.equal((await laFicha())!.reactivacionSolicitada, null, 'no entra en la cola de Secretaría');

    await CensoService.reactivarHermano(fichas[0]);
    const ficha = await laFicha();
    assert.equal(ficha!.activo, true);
    assert.equal(ficha!.fechaDefuncion, null);
    assert.equal(ficha!.motivoBaja, null);
  });
});
