// test/mis-fichas-dni.test.ts
//
// «Mi familia» y «Mi perfil» no dicen si un DNI está en el censo. Antes
// respondían «Ese DNI ya está registrado» y servían para averiguar quién es
// hermano probando DNI. Ahora el mensaje es genérico, el choque queda en la
// auditoría para Secretaría y cada cuenta tiene un cupo de DNI por día.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomInt } from 'node:crypto';
import db from '../src/config/db.js';
import { MENSAJE_DNI_NO_GUARDADO, MisFichasService } from '../src/services/mis-fichas.service.js';
import { HttpError } from '../src/utils/error.handle.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba, crearMenorPendiente } from './fixtures/usuarios.js';
import { SIN_DB } from './fixtures/sin-db.js';
import { ponerTransporte, type TransporteDeCorreo } from '../src/services/correos/envio.js';
import { encenderModulos } from './fixtures/modulos.js';

// Lo que estas pruebas necesitan encendido: la base local puede tenerlo apagado.
const MODULOS = ['remesas'] as const;
let restaurarModulos: (() => Promise<void>) | undefined;

const enviados: Parameters<TransporteDeCorreo['sendMail']>[0][] = [];
const BUZON = 'secretaria@grupoparroquial.test';
const buzonAntes = process.env.CONTACT_EMAIL_TO;

const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';
const dniValido = (n: number) => `${String(n).padStart(8, '0')}${LETRAS[n % 23]}`;
let siguiente = 60_000_000 + randomInt(0, 900_000);
const nuevoDni = () => dniValido(siguiente++);

let dbDisponible = false;
const usuarios: number[] = [];

before(async () => {
  ponerTransporte({ sendMail: async (c) => { enviados.push(c); return {}; } });
  process.env.CONTACT_EMAIL_TO = BUZON;
  const timeout = new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), 3000).unref());
  dbDisponible = (await Promise.race([db.$queryRaw`SELECT 1`.then(() => 'ok' as const).catch(() => 'error' as const), timeout])) === 'ok';
  if (dbDisponible) restaurarModulos = await encenderModulos([...MODULOS]);
});

after(async () => {
  await restaurarModulos?.();
  ponerTransporte(undefined);
  if (buzonAntes === undefined) delete process.env.CONTACT_EMAIL_TO; else process.env.CONTACT_EMAIL_TO = buzonAntes;
  for (const id of usuarios) {
    const fichas = await db.hermano.findMany({ where: { userId: id }, select: { id: true } });
    await db.auditLog.deleteMany({ where: { entityType: 'hermano', entityId: { in: fichas.map((f) => String(f.id)) } } });
    await db.auditLog.deleteMany({ where: { action: 'FAMILIAR_DNI_OCUPADO', userId: id } });
    await db.hermano.deleteMany({ where: { userId: id } });
    await borrarUsuarioPrueba(id);
  }
  await db.$disconnect();
});

async function cuenta() {
  const u = await crearUsuarioPrueba();
  usuarios.push(u.id);
  return u;
}

const menor = (dni?: string) => ({ nombre: 'Lucía', apellidos: 'Prueba', fechaNacimiento: '2015-04-12', ...(dni ? { dni } : {}) });
const propia = (dni: string) => ({
  nombre: 'Prueba', primerApellido: 'Automatica', fechaNacimiento: '1980-01-01', dni,
  sexo: 'MUJER' as const, estadoCivil: 'CASADO' as const, fechaBautismo: '1980-06-01', parroquiaBautismo: 'San Juan',
  aceptarPolitica: true as const, autorizaImagen: true,
});
const noDelata = (e: unknown) => e instanceof HttpError && e.status === 400 && e.message === MENSAJE_DNI_NO_GUARDADO;

describe('un DNI de otra ficha no se confirma', () => {
  test('ni al hacerse hermano desde la cuenta ni al cambiar el DNI de una ficha; Secretaría lo ve en la auditoría', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const yo = await cuenta();
    const ocupado = yo.dni!;
    // Otra cuenta tiene a su cargo una ficha con el DNI de la mía.
    const ajena = await cuenta();
    const fichaAjena = await crearMenorPendiente(ajena.id, menor(ocupado));

    const meta = { userId: yo.id };
    await assert.rejects(MisFichasService.crearFichaPropia(yo.id, propia(ocupado), {}, meta), noDelata);

    const mia = await crearMenorPendiente(yo.id, menor(nuevoDni()));
    await assert.rejects(MisFichasService.updateProfileIfOwned(mia.id, yo.id, { dni: ocupado }, meta), noDelata);

    const rastros = await db.auditLog.findMany({ where: { action: 'FAMILIAR_DNI_OCUPADO', userId: yo.id } });
    assert.equal(rastros.length, 2);
    for (const r of rastros) {
      assert.deepEqual(r.detalles, { fichaConEseDni: fichaAjena.id });
      assert.ok(!JSON.stringify(r.detalles).includes(ocupado), 'sin el DNI en claro');
    }
  });

  test('cada cuenta escribe como mucho diez DNI al día, salgan bien o mal', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const yo = await cuenta();
    const mia = await crearMenorPendiente(yo.id, menor(nuevoDni()));
    for (let i = 0; i < 10; i++) await MisFichasService.updateProfileIfOwned(mia.id, yo.id, { dni: nuevoDni() });
    await assert.rejects(
      MisFichasService.updateProfileIfOwned(mia.id, yo.id, { dni: nuevoDni() }),
      (e: unknown) => e instanceof HttpError && e.status === 429,
    );
    // Lo que no toca el DNI sigue funcionando.
    assert.ok(await MisFichasService.updateProfileIfOwned(mia.id, yo.id, { nombre: 'Lucía María' }));
  });
});

describe('hacerse hermano desde la cuenta', () => {
  test('solo con el DNI de la cuenta y una sola vez; la ficha nace de titular y pendiente', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const yo = await cuenta();
    // Con otro DNI sería apuntar a otra persona, y eso va por el alta familiar.
    await assert.rejects(
      MisFichasService.crearFichaPropia(yo.id, propia(nuevoDni())),
      (e: unknown) => e instanceof HttpError && e.status === 400 && /DNI, el mismo de la cuenta/.test(e.message),
    );
    const ficha = await MisFichasService.crearFichaPropia(yo.id, propia(yo.dni!));
    assert.equal(ficha.esTitular, true);
    assert.equal(ficha.activo, false);
    assert.equal(ficha.parentesco, null);
    assert.equal(ficha.email, yo.email);
    await assert.rejects(
      MisFichasService.crearFichaPropia(yo.id, propia(yo.dni!)),
      (e: unknown) => e instanceof HttpError && e.status === 409,
    );
  });

  // Antes llegaba a Solicitudes «Lista» sin bautismo ni nada, y Secretaría
  // solo se enteraba si entraba a mirar.
  test('guarda lo mismo que el alta pública y avisa a Secretaría', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const yo = await cuenta();
    const ficha = await MisFichasService.crearFichaPropia(yo.id, {
      ...propia(yo.dni!),
      pago: { forma: 'DOMICILIACION', iban: 'ES9121000418450200051332', titularidad: 'PROPIA' },
    });
    assert.equal(ficha.sexo, 'MUJER');
    assert.equal(ficha.estadoCivil, 'CASADO');
    assert.ok(ficha.fechaBautismo, 'con su bautismo');
    assert.equal(ficha.parroquiaBautismo, 'San Juan');
    assert.equal(ficha.autorizaImagen, true);
    assert.equal(ficha.formaPagoPref, 'DOMICILIACION');
    assert.equal(ficha.titularidadCuenta, 'PROPIA');
    assert.ok(ficha.fechaMandato, 'dar la cuenta es autorizar el adeudo');

    const alBuzon = () => enviados.filter((c) => c.to === BUZON && String(c.html).includes(yo.email));
    for (let i = 0; i < 50 && alBuzon().length === 0; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(alBuzon().length, 1, 'Secretaría recibe el aviso');
    assert.match(String(alBuzon()[0].html), /desde el área de hermanos/);
  });

  test('el bautismo no puede ser anterior al nacimiento', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const yo = await cuenta();
    await assert.rejects(MisFichasService.crearFichaPropia(yo.id, { ...propia(yo.dni!), fechaBautismo: '1979-01-01' }), /anterior a la de nacimiento/);
  });

  test('un menor no se hace hermano por aquí', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const yo = await cuenta();
    await assert.rejects(MisFichasService.crearFichaPropia(yo.id, { ...propia(yo.dni!), fechaNacimiento: '2015-04-12' }), HttpError);
  });
});
