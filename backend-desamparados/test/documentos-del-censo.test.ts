// test/documentos-del-censo.test.ts
//
// La foto y la partida de bautismo que sube Secretaría desde la ficha del
// censo: quién puede, que no quede ningún fichero suelto y que la auditoría
// diga quién lo hizo sin guardar el nombre del fichero.
//
// El primer import aísla storage/ en una carpeta temporal.

import './fixtures/almacen-temporal.js';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import sharp from 'sharp';
import { Role } from '@prisma/client';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { CensoService } from '../src/services/censo.service.js';
import { ACCIONES_AUDITORIA } from '../src/services/auditoria.service.js';
import { generateToken } from '../src/utils/jwt.handle.js';
import { COOKIE_CMS } from '../src/utils/cookies.js';
import { privateStorageDir } from '../src/middleware/upload.middleware.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba } from './fixtures/usuarios.js';
import { SIN_DB } from './fixtures/sin-db.js';

const DOCUMENTOS = [['foto', 'foto'], ['certificado-bautismo', 'certificadoBautismo']] as const;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const enDisco = () => new Set(fs.readdirSync(privateStorageDir));

let dbDisponible = false;
let server: Server;
let baseUrl: string;
const cuentas = new Map<Role, number>();
const fichas: number[] = [];

before(async () => {
  fs.mkdirSync(privateStorageDir, { recursive: true });
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
  if (!dbDisponible) return;
  for (const rol of [Role.SECRETARIA, Role.ADMIN, Role.HERMANO_MAYOR, Role.TESORERIA, Role.ALBACERIA, Role.REDES, Role.USER]) {
    cuentas.set(rol, (await crearUsuarioPrueba(rol)).id);
  }
});

after(async () => {
  if (dbDisponible) {
    await db.auditLog.deleteMany({ where: { OR: [{ userId: { in: [...cuentas.values()] } }, { entityType: 'hermano', entityId: { in: fichas.map(String) } }] } });
    await db.hermano.deleteMany({ where: { id: { in: fichas } } });
    for (const id of cuentas.values()) await borrarUsuarioPrueba(id);
  }
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  await db.$disconnect();
});

const jpg = (color = '#a03d44') => sharp({ create: { width: 40, height: 40, channels: 3, background: color } }).jpeg().toBuffer();
const subir = (rol: Role | null, id: number, ruta: string, campo: string, contenido: Buffer, nombre: string) => {
  const formulario = new FormData();
  formulario.append(campo, new Blob([new Uint8Array(contenido)]), nombre);
  return fetch(`${baseUrl}/api/hermanos/admin/${id}/${ruta}`, {
    method: 'PUT', body: formulario,
    headers: rol ? { Cookie: `${COOKIE_CMS}=${generateToken(cuentas.get(rol)!, rol)}` } : {},
  });
};
const leer = (id: number) => db.hermano.findUniqueOrThrow({ where: { id } });

async function crearFicha() {
  const ficha = await db.hermano.create({
    data: { userId: cuentas.get(Role.USER)!, nombre: 'Rocío', apellidos: `Censo${Date.now().toString(36)}`, fechaNacimiento: new Date(Date.UTC(1980, 3, 2)), activo: true },
  });
  fichas.push(ficha.id);
  return ficha;
}

describe('la foto y la partida, desde Secretaría', () => {
  test('sin sesión, 401', async () => {
    for (const [ruta, campo] of DOCUMENTOS) assert.equal((await subir(null, 1, ruta, campo, PDF, 'x.pdf')).status, 401);
  });

  test('las suben los cargos del censo', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    for (const rol of [Role.SECRETARIA, Role.ADMIN, Role.HERMANO_MAYOR]) {
      const { id } = await crearFicha();
      const foto = await subir(rol, id, 'foto', 'foto', await jpg(), 'yo.jpg');
      assert.equal(foto.status, 200, await foto.clone().text());
      assert.equal((await subir(rol, id, 'certificado-bautismo', 'certificadoBautismo', PDF, 'partida.pdf')).status, 200);
      const guardada = await leer(id);
      assert.match(guardada.foto ?? '', /^[a-f0-9]{32}\.webp$/);
      assert.match(guardada.certificadoBautismo ?? '', /^[a-f0-9]{32}\.pdf$/);
      assert.deepEqual((await foto.json() as { data: unknown }).data, { foto: guardada.foto });
    }
  });

  test('un cargo sin censo y un hermano raso, 403 y nada en el disco', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { id } = await crearFicha();
    const antes = enDisco();
    for (const rol of [Role.TESORERIA, Role.ALBACERIA, Role.REDES, Role.USER]) {
      for (const [ruta, campo] of DOCUMENTOS) {
        assert.equal((await subir(rol, id, ruta, campo, await jpg(), 'x.jpg')).status, 403, `${rol} ${ruta}`);
      }
    }
    assert.deepEqual(enDisco(), antes);
    assert.equal((await leer(id)).foto, null);
  });

  test('una ficha que no existe, 404; un id que no es número, 400; sin recibir el fichero', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const antes = enDisco();
    assert.equal((await subir(Role.SECRETARIA, 999999999, 'foto', 'foto', await jpg(), 'x.jpg')).status, 404);
    assert.equal((await subir(Role.SECRETARIA, 'abc' as unknown as number, 'foto', 'foto', await jpg(), 'x.jpg')).status, 400);
    assert.deepEqual(enDisco(), antes);
  });

  test('un fichero que no vale se rechaza y no cambia el que había', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { id } = await crearFicha();
    await subir(Role.SECRETARIA, id, 'foto', 'foto', await jpg(), 'a.jpg');
    const { foto } = await leer(id);
    const antes = enDisco();
    assert.equal((await subir(Role.SECRETARIA, id, 'foto', 'foto', Buffer.from('no es una foto'), 'b.jpg')).status, 400);
    assert.equal((await subir(Role.SECRETARIA, id, 'foto', 'foto', PDF, 'b.pdf')).status, 400);
    assert.deepEqual(enDisco(), antes);
    assert.equal((await leer(id)).foto, foto);
  });

  test('al cambiarla se borra la anterior, y la auditoría dice quién sin el nombre del fichero', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { id } = await crearFicha();
    await subir(Role.SECRETARIA, id, 'certificado-bautismo', 'certificadoBautismo', PDF, 'a.pdf');
    const primero = (await leer(id)).certificadoBautismo!;
    await subir(Role.SECRETARIA, id, 'certificado-bautismo', 'certificadoBautismo', await jpg(), 'b.jpg');
    const segundo = (await leer(id)).certificadoBautismo!;
    assert.ok(!enDisco().has(primero), 'la anterior sigue en el disco');
    assert.ok(enDisco().has(segundo));

    const registros = await db.auditLog.findMany({ where: { action: ACCIONES_AUDITORIA.HERMANO_DOCUMENTO, entityId: String(id) }, orderBy: { id: 'asc' } });
    assert.deepEqual(registros.map((r) => r.detalles), [
      { documento: 'certificadoBautismo', sustituye: false }, { documento: 'certificadoBautismo', sustituye: true },
    ]);
    assert.ok(registros.every((r) => r.userId === cuentas.get(Role.SECRETARIA)));
  });

  test('si no llega a guardarse, el fichero nuevo se borra', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const { id } = await crearFicha();
    const antes = enDisco();
    const original = CensoService.ponerDocumento;
    t.after(() => { CensoService.ponerDocumento = original; });
    CensoService.ponerDocumento = async () => { throw new Error('la base no responde'); };
    assert.equal((await subir(Role.SECRETARIA, id, 'foto', 'foto', await jpg(), 'x.jpg')).status, 500);
    assert.deepEqual(enDisco(), antes);
  });
});
