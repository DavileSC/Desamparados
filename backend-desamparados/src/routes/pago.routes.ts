import express, { Router } from 'express';
import { validate } from '../config/validate.js';
import { avisoRedsysSchema } from '../schemas/procesion.schema.js';
import { donativoSchema, estadoDeDonativoSchema } from '../schemas/pago.schema.js';
import { limitadorDonativo } from '../config/limiter.js';
import { conModulo } from '../middleware/modulos.js';
import { PagoController } from '../controllers/pago.controller.js';

const pagoRoutes = Router();

// Sin guarda a propósito: un pago empezado antes de apagar Pago en línea es
// dinero real y el banco avisa una sola vez.
// El aviso del banco: sin sesión (lo manda Redsys, no el hermano) y en
// formulario, no en JSON; por eso trae su propio lector, pequeño. Lo que lo
// protege es la firma, que comprueba el servicio antes de tocar nada.
pagoRoutes.post('/redsys/notificacion',
  express.urlencoded({ extended: false, limit: '16kb' }),
  validate(avisoRedsysSchema),
  PagoController.avisoRedsys,
);

// Lo que la web pública necesita para ofrecer un pago: con qué se paga y si es
// de pruebas. Sin sesión: lo ve cualquiera que abra la página. Solo con la
// pasarela encendida.
pagoRoutes.get('/metodos', conModulo('pago-en-linea'), PagoController.metodos);

// El donativo por la pasarela, desde la web pública y sin cuenta: su módulo y
// la pasarela. Sin pasarela, el bloque enseña el Bizum del Grupo y aquí no se
// llega. Se comprueba contra el bloque «Donativo» de la página desde la
// que se hace (ver DonativoService).
pagoRoutes.post('/donativo', conModulo('donativos'), conModulo('pago-en-linea'), limitadorDonativo, validate(donativoSchema), PagoController.donar);
pagoRoutes.get('/donativo/:pedido', conModulo('donativos'), conModulo('pago-en-linea'), validate(estadoDeDonativoSchema), PagoController.estadoDelDonativo);

export { pagoRoutes };
