// La regla del enlace de Google Maps de la sede (shared/mapa-de-google.mjs):
// qué hosts valen y de dónde salen las coordenadas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { coordenadasDeMapa, esEnlaceDeGoogleMaps } from '../../shared/mapa-de-google.mjs';
import { validarDatosEntidad } from '../../shared/datos-entidad.mjs';

const FICHERO = JSON.parse(readFileSync(new URL('../../shared/datos-entidad.ejemplo.json', import.meta.url), 'utf8'));
const EJEMPLO = 'https://www.google.es/maps/place/Grupo+Parroquial+Nuestra+Se%C3%B1ora+de+los+Desamparados/@36.7122768,-4.4487189,20.95z/data=!4m6!3m5!1s0xd72f7002d34d601:0x7ae852e2c18aaf9f!8m2!3d36.7120727!4d-4.4485608!16s%2Fg%2F11n43kw2b1?entry=ttu&g_ep=EgoyMDI2MTIwNy4wIKXMDSoASAFQAw%3D%3D';

describe('coordenadasDeMapa', () => {
  test('prefiere el punto exacto del sitio (!3d!4d) al centro de la vista (@)', () => {
    assert.deepEqual(coordenadasDeMapa(EJEMPLO), { lat: 36.7120727, lng: -4.4485608 });
  });
  test('sin !3d, usa @lat,lng', () => {
    assert.deepEqual(coordenadasDeMapa('https://www.google.com/maps/@36.7122768,-4.4487189,17z'), { lat: 36.7122768, lng: -4.4487189 });
  });
  test('un enlace corto o fuera de rango no tiene coordenadas', () => {
    assert.equal(coordenadasDeMapa('https://maps.app.goo.gl/abc123'), null);
    assert.equal(coordenadasDeMapa('https://www.google.com/maps/@95.0,-4.4,17z'), null);
    assert.equal(coordenadasDeMapa('https://www.google.com/maps/@36.7,-190.5,17z'), null);
    assert.equal(coordenadasDeMapa(null), null);
  });
});

describe('esEnlaceDeGoogleMaps', () => {
  test('acepta las formas de Google Maps', () => {
    for (const url of [
      EJEMPLO,
      'https://www.google.com/maps?q=36.7,-4.4',
      'https://google.es/maps/place/X',
      'https://maps.google.es/?q=x',
      'https://maps.app.goo.gl/abc123',
      'https://goo.gl/maps/abc123',
    ]) assert.equal(esEnlaceDeGoogleMaps(url), true, url);
  });
  test('rechaza http, hosts ajenos o que lo imitan y esquemas peligrosos', () => {
    for (const url of [
      EJEMPLO.replace('https:', 'http:'),
      'https://evil.com/maps',
      'https://www.google.com.evil.com/maps',
      'https://evil.com/?https://www.google.com/maps',
      'https://www.google.es/search?q=maps',
      'https://usuario@www.google.es/maps',
      'javascript:alert(1)',
      'maps',
      '',
      `https://www.google.es/maps/${'a'.repeat(2000)}`,
    ]) assert.equal(esEnlaceDeGoogleMaps(url), false, url.slice(0, 60));
  });
});

describe('sede.mapa en el fichero de la instalación', () => {
  const con = (mapa: unknown) => validarDatosEntidad({
    ...FICHERO, sede: { nombre: 'X', calle: null, codigoPostal: null, localidad: null, mapa },
  });
  test('vacío o ausente es null; uno ajeno es un error', () => {
    assert.equal(con(undefined).datos!.sede.mapa, null);
    assert.equal(con('  ').datos!.sede.mapa, null);
    assert.equal(con(EJEMPLO).errores.length, 0);
    assert.ok(con('https://evil.com/maps').errores.some((e: string) => e.startsWith('sede.mapa')));
  });
});
