// test/contacto.test.ts
//
// C6: el formulario de contacto.
//  - Campo trampa y tiempo mínimo: al robot se le responde como si hubiera ido
//    bien, pero no se envía nada (ni se gasta la cuota de la cuenta de correo).
//  - Cuenta de envío propia (CONTACT_EMAIL_USER/PASS) con respaldo a EMAIL_*.
//  - Teléfono opcional con formato internacional.
//  - El email del visitante va al Reply-To: sin comas, espacios ni <>.
//  - Los asuntos de los correos van sin escapar para HTML («O'Brien»).
//
// Ninguna prueba envía correo de verdad: se sustituye el transporte.

import 'dotenv/config';
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, mock, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { ArkErrors } from 'arktype';
import nodemailer from 'nodemailer';
import app from '../src/app.js';
import db from '../src/config/db.js';
import { contactoSchema } from '../src/schemas/contacto.schema.js';
import { motivoDescarte, MIN_MS_RELLENO } from '../src/domain/senales-de-robot.js';
import { EmailService } from '../src/services/email.service.js';
import { opcionesDelServidor, ponerCuentaDeContacto, ponerTransporte } from '../src/services/correos/envio.js';

const valido = { nombre: 'Ana', email: 'ana@example.es', asunto: 'Besapiés', mensaje: 'Quería preguntar por el horario.' };
const validar = (cambios: Record<string, unknown>) => contactoSchema({ body: { ...valido, ...cambios } });
const esError = (resultado: unknown) => resultado instanceof ArkErrors;

describe('validación del formulario', () => {
  test('el teléfono es opcional y admite formato internacional', () => {
    for (const telefono of [undefined, '', '600123456', '+34 600 12 34 56', '+44 (0) 20 7946 0958', '951-234-567', '0034.951.234.567']) {
      assert.ok(!esError(validar(telefono === undefined ? {} : { telefono })), `debería aceptar ${telefono}`);
    }
    for (const telefono of ['123', 'no tengo', '+34 600 123 456 789 012 345', '600<b>', '++34600123456']) {
      assert.ok(esError(validar({ telefono })), `debería rechazar ${telefono}`);
    }
  });

  test('el email no admite lo que nodemailer leería como otra dirección en el Reply-To', () => {
    for (const email of ['"x"<ana@example.es>', 'ana,otro@example.es', 'ana@example.es,otro@example.es', 'ana@example.es;otro@example.es', 'ana maria@example.es', '<ana@example.es>', 'ana@example']) {
      assert.ok(esError(validar({ email })), `debería rechazar ${email}`);
    }
    for (const email of ["o'brien@example.ie", 'nombre.apellido+grupo@gmail.com', 'ana@sub.dominio-parroquia.es']) {
      assert.ok(!esError(validar({ email })), `debería aceptar ${email}`);
    }
  });
});

describe('el mensaje', () => {
  test('los espacios de los bordes no cuentan para el mínimo de 10 y se recortan', () => {
    assert.ok(esError(validar({ mensaje: '   hola           ' })), 'cuatro letras con relleno no son un mensaje');
    assert.ok(esError(validar({ mensaje: ' '.repeat(40) })));
    const bueno = validar({ mensaje: '  Quería preguntar por el horario.  ' });
    assert.ok(!esError(bueno));
    assert.equal((bueno as { body: { mensaje: string } }).body.mensaje, 'Quería preguntar por el horario.');
  });
});

describe('señales de robot', () => {
  test('campo trampa relleno o demasiado rápido: descartado', () => {
    assert.ok(motivoDescarte({ comentarioAdicional: 'https://spam.example', tiempoRelleno: 60_000 }));
    assert.ok(motivoDescarte({ tiempoRelleno: MIN_MS_RELLENO - 1 }));
    assert.equal(motivoDescarte({ comentarioAdicional: '', tiempoRelleno: MIN_MS_RELLENO }), null);
    assert.equal(motivoDescarte({ tiempoRelleno: 45_000 }), null);
  });

  test('sin tiempo de relleno NO se descarta: es la web antigua en caché durante un despliegue', () => {
    assert.equal(motivoDescarte({ comentarioAdicional: '', tiempoRelleno: undefined }), null);
    assert.equal(motivoDescarte({}), null);
  });
});

// =================================================================
//  Contra el servidor (sin base de datos: /api/contact no la usa)
// =================================================================

let server: Server;
let baseUrl: string;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

// Los correos leen de la base su plantilla en uso: sin cerrar la conexión, el proceso no termina.
after(async () => { server.close(); await db.$disconnect(); });

afterEach(() => { mock.restoreAll(); });

// El limitador de contacto deja 5 envíos por IP cada 15 minutos: estas pruebas
// hacen 5, las justas.
const enviar = (cuerpo: Record<string, unknown>) =>
  fetch(`${baseUrl}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });

describe('POST /api/contact', () => {
  test('con el campo trampa relleno responde 200 y no envía nada', async () => {
    const envio = mock.method(EmailService, 'enviarContacto', async () => true);
    const res = await enviar({ ...valido, comentarioAdicional: 'https://spam.example', tiempoRelleno: 20_000 });
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { message: string }).message, 'Mensaje enviado correctamente.');
    assert.equal(envio.mock.callCount(), 0);
  });

  test('rellenado en menos de 3 segundos responde 200 y no envía nada', async () => {
    const envio = mock.method(EmailService, 'enviarContacto', async () => true);
    const res = await enviar({ ...valido, comentarioAdicional: '', tiempoRelleno: 800 });
    assert.equal(res.status, 200);
    assert.equal(envio.mock.callCount(), 0);
  });

  test('una persona sí envía, y sin las señales antispam en los datos del correo', async () => {
    const envio = mock.method(EmailService, 'enviarContacto', async () => true);
    const res = await enviar({ ...valido, telefono: '', comentarioAdicional: '', tiempoRelleno: 25_000 });
    assert.equal(res.status, 200);
    assert.equal(envio.mock.callCount(), 1);
    assert.deepEqual(envio.mock.calls[0].arguments[0], { ...valido, telefono: '' });
  });

  test('sin tiempo de relleno (la web antigua) se envía igual y queda anotado en el log', async () => {
    const envio = mock.method(EmailService, 'enviarContacto', async () => true);
    const aviso = mock.method(console, 'warn', () => {});
    const res = await enviar({ ...valido, telefono: '' });
    assert.equal(res.status, 200);
    assert.equal(envio.mock.callCount(), 1);
    assert.ok(aviso.mock.calls.some((c) => String(c.arguments[0]).includes('sin tiempo de relleno')));
  });

  test('un email con ángulos se rechaza con 400', async () => {
    const envio = mock.method(EmailService, 'enviarContacto', async () => true);
    const res = await enviar({ ...valido, email: '"x"<ana@example.es>', tiempoRelleno: 25_000 });
    assert.equal(res.status, 400);
    assert.equal(envio.mock.callCount(), 0);
  });
});

// =================================================================
//  El correo que sale
// =================================================================

interface Enviado { from: string; to: string; subject: string; html: string; text?: string; replyTo?: string; attachments?: ({ cid: string } | { filename: string; content: Buffer })[] }

function transporteFalso() {
  const enviados: Enviado[] = [];
  return { enviados, sendMail: async (opciones: Enviado) => { enviados.push(opciones); return {}; } };
}

describe('EmailService', () => {
  const entorno = { EMAIL_USER: process.env.EMAIL_USER, EMAIL_SMTP_HOST: process.env.EMAIL_SMTP_HOST, EMAIL_SMTP_PORT: process.env.EMAIL_SMTP_PORT, EMAIL_FROM: process.env.EMAIL_FROM, EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME, CONTACT_EMAIL_USER: process.env.CONTACT_EMAIL_USER, CONTACT_EMAIL_PASS: process.env.CONTACT_EMAIL_PASS, CONTACT_EMAIL_TO: process.env.CONTACT_EMAIL_TO };

  afterEach(() => {
    ponerTransporte(undefined);
    ponerCuentaDeContacto(undefined);
    for (const [clave, valor] of Object.entries(entorno)) {
      if (valor === undefined) delete process.env[clave];
      else process.env[clave] = valor;
    }
  });

  test('los asuntos llevan el nombre tal cual y el cuerpo lo lleva escapado', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = 'secretaria@example.es';

    await EmailService.enviarConfirmacionRegistro('hermano@example.es', "Seán O'Brien <b>");

    const [registro] = general.enviados;
    assert.equal(registro.subject, 'Hemos recibido su solicitud de ingreso');
    assert.match(registro.html, /Seán O&#39;Brien &lt;b&gt;/);
    assert.doesNotMatch(registro.html, /O'Brien <b>/);
  });

  test('el acuse de la solicitud lleva el recuadro de Secretaría salvo a quien llega por «Ya soy hermano»', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = 'secretaria@example.es';

    await EmailService.enviarConfirmacionRegistro('hermano@example.es', 'Ana');
    await EmailService.enviarConfirmacionRegistro('hermano@example.es', 'Ana', { yaEsHermano: true });

    const [nuevo, yaHermano] = general.enviados;
    assert.match(nuevo.html, /Próximo paso: pasar por Secretaría/);
    assert.doesNotMatch(yaHermano.html, /Próximo paso|DNI original/);
    assert.match(yaHermano.html, /Hemos recibido su solicitud/, 'el resto del correo sale igual');
  });

  test('con EMAIL_FROM, el remitente es ella y no el usuario de entrada, y se responde a Secretaría', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = '9a1b2c001@smtp.ejemplo.test';
    process.env.EMAIL_FROM = 'noreply@example.es';
    process.env.CONTACT_EMAIL_TO = 'secretaria@example.es';
    delete process.env.EMAIL_FROM_NAME;

    await EmailService.enviarConfirmacionRegistro('hermano@example.es', 'Ana');

    // Sin EMAIL_FROM_NAME, el nombre corto de la instalación y la Secretaría: «Secretaría» a secas no decía de quién.
    assert.match(general.enviados[0].from, /^"[^"]+ · Secretaría" <noreply@example\.es>$/);
    assert.equal(general.enviados[0].replyTo, 'secretaria@example.es');
  });

  test('el servidor de envío: Gmail sin EMAIL_SMTP_HOST; con él, SSL en el 465 (OVH) y TLS obligatorio en el 587', () => {
    assert.deepEqual(opcionesDelServidor({ EMAIL_USER: 'a@gmail.com', EMAIL_PASS: 'x' }), { service: 'gmail', auth: { user: 'a@gmail.com', pass: 'x' } });
    assert.deepEqual(opcionesDelServidor({ EMAIL_SMTP_HOST: 'ssl0.ovh.net', EMAIL_SMTP_PORT: '465', EMAIL_USER: 'noreply@example.es', EMAIL_PASS: 'p' }), {
      host: 'ssl0.ovh.net', port: 465, secure: true, requireTLS: false, auth: { user: 'noreply@example.es', pass: 'p' },
    });
    assert.partialDeepStrictEqual(opcionesDelServidor({ EMAIL_SMTP_HOST: 'smtp.x.es' }), { port: 587, secure: false, requireTLS: true });
  });

  test('con OVH, el remitente es el propio buzón: no hace falta EMAIL_FROM', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = 'noreply@example.es';
    delete process.env.EMAIL_FROM;
    await EmailService.enviarConfirmacionRegistro('hermano@example.es', 'Ana');
    assert.match(general.enviados[0].from, /<noreply@example\.es>$/);
  });

  test('las indicaciones de la salida conservan sus saltos de línea en los correos', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = 'secretaria@example.es';
    const salida = { nombre: 'Rosario vespertino', cobro: 'DONATIVO' as const, conRopa: false, indicaciones: 'Puntualidad.\nMedalla <b>visible</b>.', articulo: 'el' as const };

    await EmailService.enviarAperturaPapeletas('hermano@example.es', 'Ana', ['Ana'], ['lunes, 4 de octubre'], 2027, 'MUJER', salida);

    for (const correo of general.enviados) {
      assert.match(correo.html, /Puntualidad\.<br>Medalla &lt;b&gt;visible&lt;\/b&gt;\./, correo.subject);
    }
  });

  test('el recordatorio de ausencia nombra su salida y no habla de Estación de Penitencia', async () => {
    const correo = await EmailService.correoRecordatorioAusencia('Ana', 'lunes, 4 de octubre', { nombre: 'Rosario vespertino', articulo: 'el' }, 'MUJER');

    assert.doesNotMatch(correo.html, /Estación de Penitencia|papeleta de sitio/);
    assert.doesNotMatch(correo.asunto, /papeleta de sitio/);
    assert.match(correo.html, /papeleta del Rosario vespertino/);
  });

  test('el recordatorio de la cita junta las fichas de la cuenta y dice el día y la hora', async () => {
    const correo = await EmailService.correoRecordatorioCita('Ana', 'MUJER', {
      fichas: ['Ana Ruiz', 'Pablo Ruiz'], fechaCita: 'lunes, 8 de marzo', horario: 'de 19:00 a 21:00',
      salida: { nombre: 'Procesión Magna', articulo: 'la' },
    });

    assert.equal(correo.asunto, 'Mañana, recogida de la papeleta de la Procesión Magna');
    assert.match(correo.html, /mañana, lunes, 8 de marzo<\/strong>, de 19:00 a 21:00/);
    assert.match(correo.html, /Tienen cita:/);
    assert.match(correo.html, /Ana Ruiz[\s\S]*Pablo Ruiz/);
    // El aviso del móvil: sin el saludo, va directo a lo que importa.
    assert.match(correo.resumen, /^Le recordamos que mañana, lunes, 8 de marzo/);
  });

  // Con la marca de partida (la de las pruebas) no hay imagen de cabecera: la
  // del correo a un hermano con una marca completa, en marca-imprenta.test.ts.
  test('el escudo va dentro del correo, en el de un hermano y en el aviso interno', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = 'secretaria@example.es';

    await EmailService.enviarConfirmacionRegistro('hermano@example.es', 'Ana', { sexo: 'MUJER' });
    await EmailService.enviarAvisoSolicitud({ nombre: 'Ana', email: 'ana@example.es' });

    const [alHermano, interno] = general.enviados;
    const cids = (c: Enviado) => (c.attachments ?? []).flatMap((a) => ('cid' in a ? [a.cid] : [])).sort();
    assert.deepEqual(cids(alHermano), ['escudo@marca']);
    assert.match(alHermano.html, /src="cid:escudo@marca"/);
    assert.deepEqual(cids(interno), ['escudo@marca']);
  });

  test('cada correo lleva también su versión en texto, sin etiquetas y con el nombre tal cual', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = 'secretaria@example.es';

    await EmailService.enviarRecuperacionContrasena('hermano@example.es', "Seán O'Brien", 'abc', { sexo: 'HOMBRE' });

    const [correo] = general.enviados;
    assert.ok(correo.text, 'sin versión en texto, los filtros de spam desconfían');
    assert.doesNotMatch(correo.text!, /<[a-z/]/i);
    assert.match(correo.text!, /Estimado Seán O'Brien:/);
    assert.match(correo.text!, /reset-password\?token=abc/, 'el enlace tiene que poder copiarse');
    assert.doesNotMatch(correo.text!, /Para completar/, 'el resumen oculto de la bandeja no va en el texto');
  });

  test('el enlace de recuperación vuelve al acceso desde el que se pidió, y el correo no habla del área de hermanos', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    process.env.EMAIL_USER = 'secretaria@example.es';

    await EmailService.enviarRecuperacionContrasena('cargo@example.es', 'Ana', 'abc', { area: 'cms' });
    await EmailService.enviarRecuperacionContrasena('hermano@example.es', 'Juan', 'abc');

    const [alCargo, alHermano] = general.enviados;
    assert.match(alCargo.text!, /reset-password\?token=abc&area=cms/);
    assert.match(alHermano.text!, /reset-password\?token=abc(?!&)/);
    // La misma plantilla vale para los dos: a un cargo no le puede hablar del área de hermanos.
    assert.doesNotMatch(alCargo.subject, /hermanos/i);
    assert.doesNotMatch(alCargo.text!, /área de hermanos/i);
  });

  test('con CONTACT_EMAIL_USER y CONTACT_EMAIL_PASS, el contacto sale por su propia cuenta', async () => {
    const general = transporteFalso();
    const contacto = transporteFalso();
    ponerTransporte(general);
    const crear = mock.method(nodemailer, 'createTransport', () => contacto);
    process.env.EMAIL_USER = 'secretaria@example.es';
    delete process.env.EMAIL_SMTP_HOST;
    process.env.CONTACT_EMAIL_USER = 'contacto@example.es';
    process.env.CONTACT_EMAIL_PASS = 'clave-de-aplicacion';
    process.env.CONTACT_EMAIL_TO = 'buzon@example.es';

    assert.equal(await EmailService.enviarContacto({ ...valido, telefono: '' }), true);

    assert.equal(general.enviados.length, 0, 'la cuenta de las contraseñas no gasta cuota en el contacto');
    assert.equal(contacto.enviados.length, 1);
    const [correo] = contacto.enviados;
    assert.match(correo.from, /<contacto@example\.es>$/);
    assert.equal(correo.to, 'buzon@example.es');
    assert.equal(correo.replyTo, valido.email);
    assert.match(correo.html, /No indicado/);
    assert.deepEqual(crear.mock.calls[0].arguments[0], { service: 'gmail', auth: { user: 'contacto@example.es', pass: 'clave-de-aplicacion' } });
  });

  test('la cuenta del contacto sale por el mismo servidor que las demás (OVH)', async () => {
    const contacto = transporteFalso();
    ponerTransporte(transporteFalso());
    const crear = mock.method(nodemailer, 'createTransport', () => contacto);
    process.env.EMAIL_SMTP_HOST = 'ssl0.ovh.net';
    process.env.EMAIL_SMTP_PORT = '465';
    process.env.CONTACT_EMAIL_USER = 'contacto@example.es';
    process.env.CONTACT_EMAIL_PASS = 'clave';
    // Sin destino, enviarContacto devuelve false: en local lo ponía el .env y en el CI no hay.
    process.env.CONTACT_EMAIL_TO = 'info@example.es';

    assert.equal(await EmailService.enviarContacto({ ...valido, telefono: '' }), true);
    assert.partialDeepStrictEqual(crear.mock.calls[0].arguments[0], { host: 'ssl0.ovh.net', port: 465, secure: true, auth: { user: 'contacto@example.es', pass: 'clave' } });
  });

  test('sin cuenta propia (o a medias), el contacto sale por EMAIL_USER como antes', async () => {
    const general = transporteFalso();
    ponerTransporte(general);
    const crear = mock.method(nodemailer, 'createTransport', () => transporteFalso());
    const aviso = mock.method(console, 'warn', () => {});
    process.env.EMAIL_USER = 'secretaria@example.es';
    // Sin remitente aparte (el .env de quien prueba puede tenerlo, si envía por Brevo).
    delete process.env.EMAIL_FROM;
    delete process.env.CONTACT_EMAIL_TO;
    process.env.CONTACT_EMAIL_USER = 'contacto@example.es';
    delete process.env.CONTACT_EMAIL_PASS;

    assert.equal(await EmailService.enviarContacto({ ...valido, telefono: '+34 600 12 34 56' }), true);
    assert.equal(crear.mock.callCount(), 0);
    assert.equal(general.enviados.length, 1);
    assert.match(general.enviados[0].from, /<secretaria@example\.es>$/);
    assert.match(general.enviados[0].html, /\+34 600 12 34 56/);
    assert.ok(aviso.mock.calls.some((c) => String(c.arguments[0]).includes('CONTACT_EMAIL_PASS')));
  });
});
