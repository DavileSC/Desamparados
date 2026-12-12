// Pruebas del boletín y los avisos (domain/comunicados.ts), sin base: un correo
// por dirección, el HTML del editor pasado a correo y el enlace de baja firmado.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { adaptarAlCorreo, describirSegmento, destinatariosDe, emailDeToken, lineaDeSaludo, tokenDeBaja } from '../src/domain/comunicados.js';

describe('a quién va', () => {
  test('un correo por dirección: la de la ficha, o la de la cuenta si no tiene', () => {
    const { destinatarios, sinCorreo } = destinatariosDe([
      { nombre: 'Ana', apellidos: 'Gil', sexo: 'MUJER', email: 'Ana@Ejemplo.es', emailCuenta: 'familia@ejemplo.es' },
      { nombre: 'Luis', apellidos: 'Gil', sexo: 'HOMBRE', email: null, emailCuenta: 'familia@ejemplo.es' },
      { nombre: 'Eva', apellidos: 'Gil', sexo: 'MUJER', email: null, emailCuenta: 'familia@ejemplo.es' },
      { nombre: 'Pepe', apellidos: 'Gil', sexo: null, email: null, emailCuenta: 'censo-importado@cuentas.invalido' },
    ]);
    assert.deepEqual(destinatarios, [
      { email: 'ana@ejemplo.es', nombre: 'Ana', sexo: 'MUJER', saludo: 'Estimada Ana:' },
      // Dos fichas en la misma dirección: un correo, con los dos nombres.
      { email: 'familia@ejemplo.es', nombre: null, sexo: null, saludo: 'Estimados Luis y Eva:' },
    ]);
    assert.equal(sinCorreo, 1);
  });

  test('describe el segmento en castellano', () => {
    assert.equal(describirSegmento('BOLETIN', {}), 'Hermanos activos suscritos al boletín');
    assert.equal(
      describirSegmento('AVISO', { conPapeleta: 7, conDeuda: true, edad: 'MAYORES', poblacion: ' Málaga ' }, new Map([[7, { nombre: 'Sábado de Pasión', articulo: 'el' }]])),
      'Hermanos activos · con papeleta del Sábado de Pasión · con cuotas pendientes · mayores de edad · de Málaga',
    );
    assert.equal(
      describirSegmento('AVISO', { apuntadosA: 8 }, new Map([[8, { nombre: 'Procesión Magna', articulo: 'la' }]])),
      'Hermanos activos · apuntados a la Procesión Magna',
    );
    assert.equal(describirSegmento('AVISO', { apuntadosA: 9 }), 'Hermanos activos · apuntados a la salida');
  });
});

describe('el saludo de una dirección', () => {
  const f = (nombre: string, apellidos: string, sexo: 'HOMBRE' | 'MUJER' | null = null) => ({ nombre, apellidos, sexo });

  test('una ficha: por su nombre y sexo', () => {
    assert.equal(lineaDeSaludo([f('Pablo', 'Gil', 'HOMBRE')]), 'Estimado Pablo:');
    assert.equal(lineaDeSaludo([f('Ana', 'Gil', 'MUJER')]), 'Estimada Ana:');
    assert.equal(lineaDeSaludo([f('Alex', 'Gil')]), 'Estimado/a Alex:');
  });

  test('de dos a cuatro: los nombres, en femenino solo si todas son mujeres', () => {
    assert.equal(lineaDeSaludo([f('Pablo', 'Gil', 'HOMBRE'), f('Luis', 'Gil', 'HOMBRE')]), 'Estimados Pablo y Luis:');
    assert.equal(lineaDeSaludo([f('Ana', 'Gil', 'MUJER'), f('Eva', 'Gil', 'MUJER'), f('Rosa', 'Gil', 'MUJER')]), 'Estimadas Ana, Eva y Rosa:');
    assert.equal(lineaDeSaludo([f('Pablo', 'Gil', 'HOMBRE'), f('Ana', 'Gil', 'MUJER'), f('Luis', 'Gil', null)]), 'Estimados Pablo, Ana y Luis:');
    assert.equal(lineaDeSaludo([f('Ana', 'Gil', 'MUJER'), f('Eva', 'Gil', null)]), 'Estimados Ana y Eva:');
  });

  test('cinco o más: la familia del apellido más repetido si lo comparte la mitad', () => {
    const cinco = [f('A', 'García Gil'), f('B', 'García Ruiz'), f('C', 'garcía Sanz'), f('D', 'Pérez Gil'), f('E', 'Mora Gil')];
    assert.equal(lineaDeSaludo(cinco), 'Estimada familia García:');
  });

  test('cinco o más sin apellido común: saludo general', () => {
    const cinco = [f('A', 'García'), f('B', 'Pérez'), f('C', 'Mora'), f('D', 'Ruiz'), f('E', 'Sanz')];
    assert.equal(lineaDeSaludo(cinco), 'Queridos hermanos:');
  });

  test('el apellido con partícula va entero', () => {
    const seis = Array.from({ length: 6 }, (_, i) => f(`N${i}`, i < 4 ? 'de la Torre Gil' : 'Pérez'));
    assert.equal(lineaDeSaludo(seis), 'Estimada familia de la Torre:');
    assert.equal(lineaDeSaludo(Array.from({ length: 5 }, (_, i) => f(`N${i}`, 'del Río'))), 'Estimada familia del Río:');
  });

  test('devuelve el texto sin escapar: lo escapa la maqueta', () => {
    assert.equal(lineaDeSaludo([f('<b>Pablo', 'Gil', 'HOMBRE')]), 'Estimado <b>Pablo:');
  });
});

describe('el cuerpo en el correo', () => {
  test('estilos en línea y direcciones absolutas', () => {
    const html = adaptarAlCorreo(
      '<h2>Cultos</h2><p style="color:red">Ver <a href="/agenda">la agenda</a></p><img src="/storage/public/a.webp" alt="">',
      'https://desamparados.es', 'https://desamparados.es',
    );
    assert.match(html, /<h2 style="margin: 26px 0 12px 0;[^"]*">Cultos<\/h2>/);
    assert.ok(!html.includes('color:red'));
    assert.ok(html.includes('href="https://desamparados.es/agenda"'));
    assert.ok(html.includes('src="https://desamparados.es/storage/public/a.webp"'));
    assert.match(html, /<img src="[^"]+" alt="" style="display: block; max-width: 100%;/);
  });

  test('lo que ya es absoluto o un correo se deja igual', () => {
    const html = adaptarAlCorreo('<p><a href="mailto:a@b.es">a</a> <a href="https://otro.es/x">x</a></p>', 'https://w.es', 'https://w.es');
    assert.ok(html.includes('href="mailto:a@b.es"') && html.includes('href="https://otro.es/x"'));
  });
});

describe('la baja del boletín', () => {
  test('el enlace lleva la dirección firmada: cambiarla invalida la firma', () => {
    const token = tokenDeBaja(' Ana@Ejemplo.es ', 'secreto');
    assert.equal(emailDeToken(token, 'secreto'), 'ana@ejemplo.es');
    assert.equal(emailDeToken(token, 'otro secreto'), null);
    const [, firma] = token.split('.');
    assert.equal(emailDeToken(`${Buffer.from('otra@ejemplo.es').toString('base64url')}.${firma}`, 'secreto'), null);
    assert.equal(emailDeToken('basura', 'secreto'), null);
  });
});
