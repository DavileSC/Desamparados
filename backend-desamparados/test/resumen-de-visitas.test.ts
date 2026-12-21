// El analizador del registro de visitas y los periodos del resumen: puros, sin base.
// Fija qué es «una persona», qué se descarta y cómo se compara una semana con la pasada.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RUTA_DE_OTRAS, TOPE_DE_RUTAS_POR_DIA, leerLinea, normalizarRuta, origenDe, resumirLineas } from '../src/domain/resumen-de-visitas.js';
import { acortarHito, diasDelRango, hitosDelAnio, rangoDelPeriodo } from '../src/domain/periodos-de-visitas.js';

const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1';
const linea = (ip: string, ruta: string, ua = PC, ref = '-', cuando = '21/Dec/2026:10:00:00 +0100') =>
  `${ip} - - [${cuando}] "GET ${ruta} HTTP/1.1" 200 0 "${ref}" "${ua}"`;

test('una línea se lee entera y se pasa al día de Madrid', () => {
  const l = leerLinea(linea('80.1.2.0', '/historia/?x=1', PC, 'https://www.google.com/', '21/Dec/2026:23:30:00 +0000'));
  assert.ok(l);
  // 23:30 en UTC es la 00:30 del día siguiente en Madrid.
  assert.equal(l.dia, '2026-12-22');
  assert.equal(l.ruta, '/historia');
  assert.equal(l.procedencia, 'https://www.google.com/');
  assert.equal(l.movil, false);
  assert.equal(l.robot, false);
});

test('una línea rota se salta sin romper las demás', () => {
  assert.equal(leerLinea('esto no es una línea'), null);
  assert.equal(leerLinea(linea('1.1.1.0', '/').replace('Dec', 'Xyz')), null);
  const dias = resumirLineas(['basura', '', linea('1.1.1.0', '/'), '"GET']);
  assert.equal(dias.length, 1);
  assert.equal(dias[0].paginas, 1);
});

test('los robots no cuentan', () => {
  const dias = resumirLineas([
    linea('1.1.1.0', '/', 'Googlebot/2.1'),
    linea('1.1.1.1', '/', 'Mozilla/5.0 (compatible; bingbot) crawler'),
    linea('1.1.1.2', '/', 'WhatsApp link preview'),
    linea('1.1.1.3', '/', 'HeadlessChrome/120'),
    linea('1.1.1.4', '/', ''),
    linea('1.1.1.5', '/', PC),
  ]);
  assert.equal(dias[0].personas, 1);
  assert.equal(dias[0].paginas, 1);
});

test('una persona al día es IP y navegador: dos páginas suyas son una persona y dos páginas', () => {
  const dias = resumirLineas([
    linea('1.1.1.0', '/'), linea('1.1.1.0', '/historia'), linea('1.1.1.0', '/'),
    linea('1.1.1.0', '/', IPHONE), // mismo IP, otro navegador: otra persona
    linea('2.2.2.0', '/', PC, '-', '22/Dec/2026:10:00:00 +0100'), // otro día: se cuenta otra vez
  ]);
  assert.deepEqual(dias.map((d) => [d.dia, d.personas, d.paginas]), [['2026-12-21', 2, 4], ['2026-12-22', 1, 1]]);
  const inicio = dias[0].rutas.find((r) => r.ruta === '/');
  assert.deepEqual(inicio, { ruta: '/', personas: 2, paginas: 3 });
});

test('móvil: Mobi, Android o iPhone; la tableta no', () => {
  const dias = resumirLineas([
    linea('1.1.1.0', '/', IPHONE),
    linea('1.1.1.1', '/', 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari'),
    linea('1.1.1.2', '/', IPAD),
    linea('1.1.1.3', '/', PC),
  ]);
  assert.equal(dias[0].personasMovil, 2);
  assert.equal(dias[0].personas, 4);
});

test('el origen es la primera procedencia de la persona; sin ninguna, directo', () => {
  const dias = resumirLineas([
    linea('1.1.1.0', '/', PC, '-'),
    linea('1.1.1.0', '/historia', PC, 'https://l.instagram.com/'),
    linea('1.1.1.0', '/agenda', PC, 'https://www.google.com/'),
    linea('1.1.1.1', '/', PC, 'https://wa.me/'),
    linea('1.1.1.2', '/', PC),
  ]);
  const origenes = Object.fromEntries(dias[0].origenes.map((o) => [o.origen, o.personas]));
  assert.deepEqual(origenes, { Instagram: 1, WhatsApp: 1, Directamente: 1 });
});

test('origenDe reparte por el host', () => {
  const caso = (url: string | null) => origenDe(url);
  assert.equal(caso('https://www.google.es/'), 'Google');
  assert.equal(caso('https://m.facebook.com/'), 'Facebook');
  assert.equal(caso('https://fb.me/'), 'Facebook');
  assert.equal(caso('https://t.co/'), 'X');
  assert.equal(caso('https://x.com/'), 'X');
  assert.equal(caso('https://www.tiktok.com/'), 'TikTok');
  assert.equal(caso('https://duckduckgo.com/'), 'Otros buscadores');
  assert.equal(caso('https://www.diocesismalaga.es/'), 'Otras webs');
  assert.equal(caso('no es una url'), 'Otras webs');
  assert.equal(caso(null), 'Directamente');
});

test('las rutas: sin consulta ni barra final, decodificadas y las de token juntas', () => {
  assert.equal(normalizarRuta('/'), '/');
  assert.equal(normalizarRuta('/historia/'), '/historia');
  assert.equal(normalizarRuta('/nuestros-fines/caridad?x=1#a'), '/nuestros-fines/caridad');
  assert.equal(normalizarRuta('/noticias/misa-de-gracias-%C3%B1'), '/noticias/misa-de-gracias-ñ');
  assert.equal(normalizarRuta('/noticias/escape-%E0%A4%A'), '/noticias/escape-%E0%A4%A');
  assert.equal(normalizarRuta('/apadrina/gracias/abc123secreto'), '/apadrina/gracias/:token');
  assert.equal(normalizarRuta('/tienda/pedido/otro-token/'), '/tienda/pedido/:token');
  assert.equal(normalizarRuta('/tienda/producto/42'), '/tienda/producto/:id');
  assert.equal(normalizarRuta(`/${'a'.repeat(900)}`), RUTA_DE_OTRAS);
  // Lo que no es una página de la web no se guarda con su nombre: cualquiera puede inventarlo.
  assert.equal(normalizarRuta('/<script>alert(1)</script>'), RUTA_DE_OTRAS);
  assert.equal(normalizarRuta('/historia/de/mentira'), RUTA_DE_OTRAS);
});

test('semana: del lunes a hoy contra la pasada hasta el mismo día', () => {
  // 2026-12-23 es miércoles.
  assert.deepEqual(rangoDelPeriodo('semana', '2026-12-23', 2026), {
    desde: '2026-12-21', hasta: '2026-12-23', antes: { desde: '2026-12-14', hasta: '2026-12-16' },
  });
  assert.equal(rangoDelPeriodo('semana', '2026-12-21', 2026).desde, '2026-12-21'); // un lunes
  assert.equal(rangoDelPeriodo('semana', '2026-12-27', 2026).desde, '2026-12-21'); // un domingo
});

test('mes: del 1 a hoy contra el mes anterior hasta el mismo día, sin pasarse de su final', () => {
  assert.deepEqual(rangoDelPeriodo('mes', '2026-12-21', 2026).antes, { desde: '2026-11-01', hasta: '2026-11-21' });
  assert.deepEqual(rangoDelPeriodo('mes', '2027-03-30', 2027).antes, { desde: '2027-02-01', hasta: '2027-02-28' });
  assert.deepEqual(rangoDelPeriodo('mes', '2027-01-10', 2027).antes, { desde: '2026-12-01', hasta: '2026-12-10' });
});

test('año: entero y sin comparación', () => {
  assert.deepEqual(rangoDelPeriodo('anio', '2026-12-21', 2025), { desde: '2025-01-01', hasta: '2025-12-31', antes: null });
  assert.equal(diasDelRango('2026-12-21', '2026-12-23').length, 3);
});

test('hitos: solo los meses por encima de la media, con el acto más cercano antes del día fuerte', () => {
  const meses = [1, 2, 3, 4].map((mes, i) => ({ mes, personas: [100, 100, 1000, 100][i] }));
  const fuerte = (mes: number) => (mes === 3 ? '2026-03-20' : '2026-0' + mes + '-10');
  const actos = [
    { dia: '2026-03-02', titulo: 'Cabildo' },
    { dia: '2026-03-15', titulo: 'Reparto de papeletas de la Semana Santa' },
    { dia: '2026-03-25', titulo: 'Posterior al día fuerte' },
    { dia: '2026-02-12', titulo: 'No es de marzo' },
  ];
  const hitos = hitosDelAnio(meses, fuerte, actos);
  assert.deepEqual([...hitos.entries()], [[3, 'Reparto de papele…']]);
  assert.equal(acortarHito('Corto'), 'Corto');
  assert.ok(acortarHito('Un título larguísimo de un acto').length <= 18);
  // Sin acto antes del día fuerte, sin hito.
  assert.equal(hitosDelAnio(meses, fuerte, [{ dia: '2026-03-25', titulo: 'Tarde' }]).size, 0);
});

test('un día guarda como mucho el tope de rutas; el resto va a «otras» sin contar dos veces a nadie', () => {
  const lineas = Array.from({ length: TOPE_DE_RUTAS_POR_DIA + 50 }, (_, i) =>
    `10.0.0.0 - - [21/Dec/2026:10:00:00 +0100] "GET /noticias/n${i} HTTP/1.1" 200 0 "-" "Mozilla/5.0"`);
  const [dia] = resumirLineas(lineas);
  assert.equal(dia.rutas.length, TOPE_DE_RUTAS_POR_DIA);
  const otras = dia.rutas.find((r) => r.ruta === RUTA_DE_OTRAS);
  assert.equal(otras?.personas, 1);
  assert.equal(otras?.paginas, 51);
});
