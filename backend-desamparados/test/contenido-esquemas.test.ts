import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ArkErrors } from 'arktype';
import topes from '../../shared/topes-contenido.json' with { type: 'json' };
import { esquemaDeSlug } from '../src/schemas/contenido.schema.js';
import { mezclarConDefectos, porDefecto, type SlugContenido } from '../src/domain/contenido.js';

const valida = (slug: SlugContenido, datos: unknown) =>
  !(esquemaDeSlug(slug)(datos) instanceof ArkErrors);

test('los valores por defecto pasan su propio esquema', () => {
  // Si no pasaran, la siembra escribiría algo que el CMS no podría volver a guardar.
  assert.ok(valida('portada', porDefecto('portada')));
  // El recorrido dejó de tener forma propia: ahora es una página de bloques, y
  // sus paradas y su plano los validan el bloque de itinerario y el de foto
  // (`bloques-esquemas.test.ts`). Aquí se comprueba que el documento entero
  // sigue pasando, que es lo que la siembra escribe.
  assert.ok(valida('recorrido', porDefecto('recorrido')));
  // La galería del Sábado de Pasión es la que siembra fotos de partida.
  assert.ok(valida('sabado-de-pasion', porDefecto('sabado-de-pasion')));
});

test('un título que no es texto se rechaza', () => {
  const datos = porDefecto('portada') as any;
  datos.hero.titulo = 42;
  assert.ok(!valida('portada', datos));
});

test('el texto no puede llevar etiquetas HTML', () => {
  // Acaba dentro de un <Typography>: sin esto, un <img onerror> guardado desde
  // el CMS sería XSS almacenado el día que alguien lo pinte con dangerouslySetInnerHTML.
  const datos = porDefecto('portada') as any;
  datos.hero.titulo = '<img src=x onerror=alert(1)>';
  assert.ok(!valida('portada', datos));
});

test('el enlace de la escena de la salida lleva a una página que exista', () => {
  const datos = porDefecto('portada') as any;
  datos.sabadoDePasion.destino = '/historia';
  assert.ok(valida('portada', datos));
  datos.sabadoDePasion.destino = '/una-que-no-existe';
  assert.ok(!valida('portada', datos), 'sería un enlace a la 404 en la portada');
});

test('la foto tiene que ser una ruta del propio sitio', () => {
  const datos = porDefecto('portada') as any;
  datos.sabadoDePasion.imagenUrl = 'https://otro-sitio.example/foto.jpg';
  assert.ok(!valida('portada', datos), 'una URL externa acabaría en el src de una <img> de la portada');

  datos.sabadoDePasion.imagenUrl = '/storage/public/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6.webp';
  assert.ok(valida('portada', datos));
  // Y vacía, como en el contenido de partida (neutro, sin foto de nadie).
  datos.sabadoDePasion.imagenUrl = '';
  assert.ok(valida('portada', datos));

  // El fondo de «Agenda y Cultos», con las mismas reglas, y además puede ir sin foto.
  datos.agenda.imagenUrl = 'https://otro-sitio.example/foto.jpg';
  assert.ok(!valida('portada', datos));
  datos.agenda.imagenUrl = '/storage/public/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6.webp';
  assert.ok(valida('portada', datos));
  datos.agenda.imagenUrl = '';
  assert.ok(valida('portada', datos));
});

test('cada clase de texto acepta su tope justo y rechaza un carácter más', () => {
  // Los topes de `shared/topes-contenido.json` los repiten a mano los ~33
  // `maxLength` de las pantallas del CMS, que es lo único que avisa mientras se
  // escribe. Que el servidor corte de verdad en el límite no lo comprobaba
  // nada: se daba por hecho leyendo el esquema, y el esquema es justo lo que
  // este test tiene que vigilar.
  const casos: [keyof typeof topes, (datos: any, valor: string) => void][] = [
    ['etiqueta', (d, v) => { d.hero.ceja = v; }],
    ['titulo', (d, v) => { d.hero.titulo = v; }],
    ['parrafo', (d, v) => { d.hero.parrafo = v; }],
    ['descripcion', (d, v) => { d.sabadoDePasion.imagenAlt = v; }],
  ];

  for (const [clase, poner] of casos) {
    const tope = topes[clase];

    const justo = porDefecto('portada') as any;
    poner(justo, 'a'.repeat(tope));
    assert.ok(valida('portada', justo), `${clase}: ${tope} caracteres son el tope y tienen que pasar`);

    const pasado = porDefecto('portada') as any;
    poner(pasado, 'a'.repeat(tope + 1));
    assert.ok(!valida('portada', pasado), `${clase}: ${tope + 1} caracteres se pasan del tope y tienen que caer`);
  }
});

/**
 * Historia pasó a ser una página de bloques: sus hitos los valida el bloque de
 * cronología (`bloques-esquemas.test.ts`). Aquí queda lo que es del documento
 * entero: que los valores de partida pasan, y la foto de su cabecera.
 */
const cronologiaDe = (datos: any) => datos.bloques.find((b: any) => b.tipo === 'cronologia');

test('los valores por defecto de la historia pasan su esquema', () => {
  assert.ok(valida('historia', porDefecto('historia')));
});

test('una foto de hito sin descripción no se guarda', () => {
  const datos = porDefecto('historia') as any;
  cronologiaDe(datos).hitos[1].foto = { url: '/storage/public/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6.webp', alt: '', pie: '' };
  assert.ok(!valida('historia', datos), 'una foto sin alt deja el hito a medias para quien use lector de pantalla');

  cronologiaDe(datos).hitos[1].foto.alt = 'Los hermanos en la misa de la parroquia';
  assert.ok(valida('historia', datos));
});

test('la foto de cabecera puede no estar, y si está es del propio sitio', () => {
  const datos = porDefecto('historia') as any;
  datos.cabecera.foto = '';
  assert.ok(valida('historia', datos), 'sin foto, la banda queda en granate');

  datos.cabecera.foto = 'https://otro-sitio.example/foto.jpg';
  assert.ok(!valida('historia', datos));
});

// WP12: el aviso de retransmisión se quitó. Una portada guardada antes, con
// sus dos textos, se sigue pudiendo guardar, y al leerla ya no los trae.
test('una portada guardada con los textos del directo sigue valiendo y se depura al leer', () => {
  const portada = porDefecto('portada') as { agenda: Record<string, unknown> };
  assert.ok(!('directoTitulo' in portada.agenda), 'el contenido de partida ya no los trae');
  const vieja = { ...portada, agenda: { ...portada.agenda, directoTitulo: 'Ver en directo', directoTexto: 'Desde la sede' } };
  assert.ok(!(esquemaDeSlug('portada')(vieja) instanceof ArkErrors));
  const leida = mezclarConDefectos('portada', vieja) as { agenda: Record<string, unknown> };
  assert.ok(!('directoTitulo' in leida.agenda) && !('directoTexto' in leida.agenda));
});

// Auditoría antislop: Noticias, Agenda y la placa ya no llevan ceja. Una
// portada guardada antes, con ellas, se sigue pudiendo guardar, y al leerla ya
// no las trae.
test('una portada guardada con las cejas retiradas sigue valiendo y se depura al leer', () => {
  type Portada = { actualidad: Record<string, unknown>; agenda: Record<string, unknown>; accesos: { placa: Record<string, unknown> } };
  const portada = porDefecto('portada') as Portada;
  assert.ok(!('ceja' in portada.actualidad) && !('ceja' in portada.agenda) && !('ceja' in portada.accesos.placa), 'el contenido de partida ya no las trae');
  const vieja = {
    ...portada,
    actualidad: { ...portada.actualidad, ceja: 'Actualidad' },
    agenda: { ...portada.agenda, ceja: 'Cultos' },
    accesos: { ...portada.accesos, placa: { ...portada.accesos.placa, ceja: 'Hazte hermano' } },
  };
  assert.ok(!(esquemaDeSlug('portada')(vieja) instanceof ArkErrors));
  const leida = mezclarConDefectos('portada', vieja) as Portada;
  assert.ok(!('ceja' in leida.actualidad) && !('ceja' in leida.agenda) && !('ceja' in leida.accesos.placa));
});

// La opacidad del menú del móvil: de 40 a 100 y entera. Por debajo, las letras
// del menú se pierden sobre una foto clara.
test('la opacidad del menú del móvil va de 40 a 100, entera, y sin ella se pone la de partida', () => {
  const portada = porDefecto('portada') as { menuMovil: { opacidad: unknown } };
  assert.equal(portada.menuMovil.opacidad, 97);
  for (const buena of [40, 97, 100]) assert.ok(valida('portada', { ...portada, menuMovil: { opacidad: buena } }), String(buena));
  for (const mala of [39, 101, 85.5, '90']) assert.ok(!valida('portada', { ...portada, menuMovil: { opacidad: mala } }), String(mala));
  const { menuMovil: _, ...vieja } = portada;
  assert.equal((mezclarConDefectos('portada', vieja) as typeof portada).menuMovil.opacidad, 97, 'una portada guardada antes, con la de partida');
});

// La foto fija del menú y su encuadre: opcionales (las portadas de antes no los
// llevan) y, si están, una ruta pública y un punto de 0 a 100.
test('la foto del menú del móvil admite vacía o una ruta pública, y su encuadre va de 0 a 100', () => {
  const portada = porDefecto('portada') as { menuMovil: Record<string, unknown> };
  const con = (menuMovil: unknown) => valida('portada', { ...portada, menuMovil });
  const foto = '/storage/public/0123456789abcdef0123456789abcdef.webp';
  assert.ok(con({ opacidad: 97 }), 'sin foto ni encuadre, como las portadas de antes');
  assert.ok(con({ opacidad: 97, foto: '', encuadre: { x: 50, y: 50 } }), 'los valores por defecto');
  assert.ok(con({ opacidad: 80, foto, encuadre: { x: 0, y: 100 } }));
  for (const mala of ['https://ejemplo.org/a.webp', 'javascript:alert(1)', '/etc/passwd', '/storage/privado/a.webp']) {
    assert.ok(!con({ opacidad: 97, foto: mala }), mala);
  }
  for (const mal of [{ x: -1, y: 50 }, { x: 50, y: 101 }, { x: 50.5, y: 50 }, { x: 50 }]) {
    assert.ok(!con({ opacidad: 97, foto, encuadre: mal }), JSON.stringify(mal));
  }
});

test('al leer, los valores por defecto conservan la foto y el encuadre del menú del móvil', () => {
  // Si faltaran en los valores por defecto, `mezclar` los tiraría al guardar.
  const portada = porDefecto('portada') as { menuMovil: Record<string, unknown> };
  const foto = '/storage/public/0123456789abcdef0123456789abcdef.webp';
  const guardada = { ...portada, menuMovil: { opacidad: 70, foto, encuadre: { x: 20, y: 80 } } };
  const leida = mezclarConDefectos('portada', guardada) as typeof portada;
  assert.deepEqual(leida.menuMovil, guardada.menuMovil);
  const { menuMovil: _, ...vieja } = portada;
  assert.deepEqual((mezclarConDefectos('portada', vieja) as typeof portada).menuMovil, { opacidad: 97, foto: '', encuadre: { x: 50, y: 50 } });
});
