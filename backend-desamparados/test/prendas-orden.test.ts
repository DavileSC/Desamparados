// Orden natural del ropero: tallas de menor a mayor y números como números.
// La parte pura no necesita base de datos; el listado, sí (MariaDB).

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomInt } from 'node:crypto';
import db from '../src/config/db.js';
import { compararNumerosDePrenda, compararTallas } from '../src/domain/prendas.js';
import { ultimasPorTalla } from '../src/domain/ropero-alta.js';
import { InventarioService } from '../src/services/inventario.service.js';
import { SIN_DB } from './fixtures/sin-db.js';

describe('orden natural de tallas y números (sin base de datos)', () => {
  test('números: talla y número', () => {
    const ordenadas = ['XL-1', 'M-10', 'M-2', 'L-3', '150', 'S-9', '3XL-1', 'XXL-1'].sort(compararNumerosDePrenda);
    assert.deepEqual(ordenadas, ['150', 'S-9', 'M-2', 'M-10', 'L-3', 'XL-1', 'XXL-1', '3XL-1']);
  });

  test('tallas: de XS a 4XL, las desconocidas detrás y alfabéticas', () => {
    const ordenadas = ['4XL', 'L', 'ZZ', '3XL', 'M', 'AA', 'XS', 'XL', 'S', 'XXL'].sort(compararTallas);
    assert.deepEqual(ordenadas, ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', 'AA', 'ZZ']);
  });

  test('«Añadir varias» enseña las tallas en ese orden', () => {
    const r = ultimasPorTalla(['3XL-1', 'L-1', 'XS-1', 'M-1', 'S-1']);
    assert.deepEqual(r.map((t) => t.talla), ['XS', 'S', 'M', 'L', '3XL']);
  });
});

describe('listado del ropero en orden natural', () => {
  let dbDisponible = false;
  // Prendas de tipo OTRO con una marca en las observaciones: se buscan solo las nuestras.
  const marca = `Zord${Date.now().toString(36)}${randomInt(0, 1e6).toString(36)}`;
  const ids: number[] = [];
  const esperadoPorNumero = ['S-1', 'S-2', 'S-10', 'M-1', 'M-2', 'M-9', 'M-10', 'M-11', 'M-100', 'L-1', 'XL-5', '3XL-1', 'ZQ-1'];

  before(async () => {
    const timeout = new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), 3000).unref());
    dbDisponible = (await Promise.race([db.$queryRaw`SELECT 1`.then(() => 'ok' as const).catch(() => 'error' as const), timeout])) === 'ok';
    if (!dbDisponible) return;
    // Se crean desordenadas a propósito.
    for (const numero of [...esperadoPorNumero].reverse()) {
      const talla = numero.split('-')[0];
      ids.push((await db.prenda.create({ data: { numero, talla, tipo: 'OTRO', observaciones: marca } })).id);
    }
    ids.push((await db.prenda.create({ data: { numero: '77', tipo: 'OTRO', observaciones: marca } })).id);
  });

  after(async () => {
    if (dbDisponible) await db.prenda.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  const numeros = async (consulta: object) => (await InventarioService.getAllPrendas({ q: marca, ...consulta })).data.map((p) => p.numero);

  test('por número: M-2 antes que M-10, y el número sin talla donde le toca', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    assert.deepEqual(await numeros({ limit: '100' }), ['77', ...esperadoPorNumero]);
  });

  test('por talla: XS..4XL, las desconocidas detrás y sin talla al final; dentro, por número', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    assert.deepEqual(await numeros({ orden: 'talla', limit: '100' }), [...esperadoPorNumero, '77']);
  });

  test('la paginación es coherente: las páginas juntas dan el listado entero, sin repetir', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    for (const orden of ['numero', 'talla', 'tipo', 'estado']) {
      const entero = await numeros({ orden, limit: '100' });
      const juntas: string[] = [];
      for (let page = 1; page <= 4; page++) juntas.push(...(await numeros({ orden, limit: '4', page: String(page) })));
      assert.deepEqual(juntas, entero, `orden ${orden}`);
      const respuesta = await InventarioService.getAllPrendas({ q: marca, orden, limit: '4', page: '2' });
      assert.equal(respuesta.meta.total, entero.length);
      assert.equal(entero.length, esperadoPorNumero.length + 1);
    }
  });

  test('los filtros siguen funcionando', async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    // Talla exacta: «L» no trae XL ni 3XL, y varias a la vez van separadas por comas.
    assert.deepEqual(await numeros({ talla: 'XL', limit: '100' }), ['XL-5']);
    assert.deepEqual(await numeros({ talla: 'L', limit: '100' }), ['L-1']);
    assert.deepEqual(await numeros({ talla: 'S, XL,3XL', limit: '100' }), ['S-1', 'S-2', 'S-10', 'XL-5', '3XL-1']);
    assert.deepEqual(await numeros({ numero: 'M-1', limit: '100' }), ['M-1', 'M-10', 'M-11', 'M-100']);
    assert.deepEqual(await numeros({ tipo: 'CAPIROTE', limit: '100' }), []);
    assert.equal((await numeros({ estado: 'DISPONIBLE', limit: '100' })).length, esperadoPorNumero.length + 1);
  });
});
