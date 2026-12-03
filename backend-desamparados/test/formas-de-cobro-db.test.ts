// Las formas de cobro de Secretaría, la mesa, la lotería y la caja dependen de
// su módulo (cobro-tarjeta, cobro-transferencia, cobro-bizum; la domiciliación,
// de remesas). Apagado, la API la rechaza aunque la web ya no la ofrezca; el
// efectivo se cobra siempre.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { ModulosService } from '../src/services/modulos.service.js';
import { SIN_DB } from './fixtures/sin-db.js';

const CLAVES = ['cobro-tarjeta', 'cobro-transferencia', 'cobro-bizum', 'remesas', 'tienda', 'loteria', 'procesion'];

let dbDisponible = false;
let foto: { clave: string; activo: boolean }[] = [];
let server: Server;
let baseUrl: string;
let admin: { id: number; cookie: string };

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (!dbDisponible) return;
  await ModulosService.cargar();
  foto = await db.modulo.findMany({ where: { clave: { in: CLAVES } }, select: { clave: true, activo: true } });
  // Los routers de la caja, la lotería y la mesa, encendidos: lo que se prueba es la forma de cobro.
  await poner(['tienda', 'loteria', 'procesion'], true);
  const u = await crearUsuarioPrueba(Role.ADMIN);
  admin = { id: u.id, cookie: `${COOKIE_CMS}=${generateToken(u.id, Role.ADMIN, false, 'cms')}` };
});

after(async () => {
  if (dbDisponible) {
    for (const fila of foto) await db.modulo.update({ where: { clave: fila.clave }, data: { activo: fila.activo } });
    await ModulosService.cargar();
    await borrarUsuarioPrueba(admin.id);
  }
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  await db.$disconnect();
});

async function poner(claves: string[], activo: boolean) {
  await db.modulo.updateMany({ where: { clave: { in: claves } }, data: { activo } });
  await ModulosService.cargar();
}

async function pedir(ruta: string, cuerpo: unknown) {
  const r = await fetch(`${baseUrl}${ruta}`, { method: 'POST', headers: { Cookie: admin.cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  return { status: r.status, cuerpo: (await r.json().catch(() => ({}))) as { error?: string; message?: string } };
}

// Un id que no existe: con la forma permitida, la ruta sigue y falla por otra cosa.
const COBROS = [
  { ruta: '/api/recibos/admin/cobrar', cuerpo: (metodo: string) => ({ ids: [2_000_000_000], metodoPago: metodo }) },
  { ruta: '/api/procesion/admin/mesa/cobrar', cuerpo: (metodo: string) => ({ hermanoId: 2_000_000_000, reciboIds: [], metodoPago: metodo }) },
  { ruta: '/api/loteria/talonarios/2000000000/liquidacion', cuerpo: (metodo: string) => ({ vendidas: 0, metodoPago: metodo }) },
  { ruta: '/api/tienda/admin/caja/ventas', cuerpo: (metodo: string) => ({ lineas: [{ nombre: 'Vela', centimos: 100, cantidad: 1 }], metodo }) },
];

test('con los módulos de cobro apagados, solo se cobra en efectivo', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await poner(['cobro-tarjeta', 'cobro-transferencia', 'cobro-bizum'], false);

  for (const { ruta, cuerpo } of COBROS) {
    const conTarjeta = await pedir(ruta, cuerpo('TARJETA'));
    assert.equal(conTarjeta.status, 400, `${ruta} con tarjeta`);
    assert.equal(conTarjeta.cuerpo.error, 'FORMA_DE_COBRO_APAGADA', ruta);
    assert.match(conTarjeta.cuerpo.message ?? '', /no se cobra con tarjeta/);

    const enEfectivo = await pedir(ruta, cuerpo('EFECTIVO'));
    assert.notEqual(enEfectivo.cuerpo.error, 'FORMA_DE_COBRO_APAGADA', `${ruta} en efectivo`);
  }
  const porBizum = await pedir('/api/recibos/admin/cobrar', COBROS[0].cuerpo('BIZUM'));
  assert.equal(porBizum.cuerpo.error, 'FORMA_DE_COBRO_APAGADA');
  const porTransferencia = await pedir('/api/recibos/admin/cobrar', COBROS[0].cuerpo('TRANSFERENCIA'));
  assert.equal(porTransferencia.cuerpo.error, 'FORMA_DE_COBRO_APAGADA');
});

test('encendido su módulo, la forma vuelve a valer', async (t) => {
  if (!dbDisponible) return t.skip(SIN_DB);
  await poner(['cobro-tarjeta'], true);
  const conTarjeta = await pedir('/api/recibos/admin/cobrar', COBROS[0].cuerpo('TARJETA'));
  assert.notEqual(conTarjeta.cuerpo.error, 'FORMA_DE_COBRO_APAGADA');
});
