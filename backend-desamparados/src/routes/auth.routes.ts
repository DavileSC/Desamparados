import { Router } from 'express';
import { type } from 'arktype';
import { AuthController } from '../controllers/auth.controller';
import { authenticateToken, exigirAreaHermanos, resolverSesiones } from '../middleware/session';
import { checkRole } from '../middleware/checkRole';
import { conModulo } from '../middleware/modulos';
import { avisaAlEscribir } from '../middleware/avisa-cms.js';
import { Role } from '@prisma/client';
import { ROLES_STAFF } from './roles.js';

// 1. Validadores
import { validate } from '../config/validate'; 
import { idParam, password } from '../config/common';
import { authLimiter, limitadorEntrada } from '../config/limiter';
import { recibirAlta, comprobarDocumentosDelAlta } from '../middleware/alta-documentos.middleware';
import { AltaFamiliarController } from '../controllers/alta-familiar.controller';
import { completarAltaInvitadaSchema, testigoAltaInvitadaSchema } from '../schemas/alta-familiar.schema';

// 2. Esquemas blindados
import {
  registerSchema,
  reactivacionSchema,
  loginSchema,
  verify2FASchema,
  enable2FASchema,
  disable2FASchema,
  cambiarContrasenaSchema,
  requestPasswordResetSchema,
  logoutSchema
} from '../schemas/auth.schema';

const authRoutes = Router();

// Auxiliar para validar el :id
const validateId = validate(type({ params: { id: idParam } }));
// El token viaja en la URL, asi que el schema se define aqui. La contrasena usa
// el validador compartido de config/common: antes era "string >= 8" a secas, y
// eso dejaba pasar 12345678 o password1234 justo en el flujo de recuperacion.
// El token va en el cuerpo y no en la ruta: una URL acaba en los registros de
// acceso de nginx y de la API, y ese token abre la cuenta durante una hora.
const resetPasswordRequestSchema = type({
  body: { token: type("string").matching(/^[a-f0-9]{64}$/i), newPassword: password }
});

// El 2FA es exclusivo del personal con acceso al CMS (staff).
// Un hermano normal (USER) de la app familiar no puede activarlo.
// Es la lista de roles.ts, no una copia (ver ahí por qué incluye PERSONALIZADO).
const rolesStaffCMS = ROLES_STAFF;

// ==========================================
//  RUTAS PÚBLICAS (Entrada al sistema)
// ==========================================
// Todas llevan un limitador anti fuerza bruta por IP: el estricto (authLimiter,
// que lo cuenta todo) las que mandan correos o crean filas, y el de la entrada
// (limitadorEntrada, que solo cuenta los fallos) las que abren una sesión.
// Las rutas autenticadas (2FA setup, rescate) NO lo llevan: ya exigen token válido
// y les basta el limitador global.

// Registro (Crea solicitud inactiva)
// El alta llega en multipart cuando trae la foto o el certificado de bautismo
// (ver alta-documentos.middleware), y en JSON cuando no.
// Las altas que entran desde fuera llegan a Solicitudes: los CMS abiertos las ven al momento.
authRoutes.post('/register', conModulo('alta-web'), avisaAlEscribir('hermanos'), authLimiter, recibirAlta, validate(registerSchema), comprobarDocumentosDelAlta, AuthController.register);

// Pedir volver tras una baja: la web lo ofrece cuando el registro topa con un
// DNI que ya está en el censo. Lleva el mismo limitador que el resto, porque es
// justo lo que usaría quien quisiera ir tanteando DNI uno a uno. Y la guarda
// del alta: volver es pedir el alta otra vez, y sin «Alta por la web» la web
// no ofrece ese camino; abierta, dejaba solicitudes en la cola de Secretaría.
authRoutes.post('/reactivacion', conModulo('alta-web'), authLimiter, validate(reactivacionSchema), AuthController.solicitarReactivacion);

// Login 
authRoutes.post('/login', limitadorEntrada, validate(loginSchema), AuthController.login);

// Validación 2FA (objetivo clásico de fuerza bruta de códigos de 6 dígitos)
authRoutes.post('/login/2fa', limitadorEntrada, validate(verify2FASchema), AuthController.loginVerify2FA);

// Cierre de sesion: sin autenticar, para que una sesion caducada pueda limpiarse.
authRoutes.post('/logout', validate(logoutSchema), AuthController.logout);

// Recuperación de contraseña
authRoutes.post('/reset-password', authLimiter, validate(requestPasswordResetSchema), AuthController.requestPasswordReset);
authRoutes.post('/reset-password/confirmar', limitadorEntrada, validate(resetPasswordRequestSchema), AuthController.resetPassword);

// El adulto que otro apuntó en su alta: con el enlace de su invitación ve lo
// que escribieron de él, completa lo suyo (multipart, con la foto y el
// certificado, como el alta) o dice que no quiere. Sin sesión: la cuenta
// sigue bloqueada hasta que Secretaría apruebe. Módulo y limitador del alta.
authRoutes.post('/alta-invitada/datos', conModulo('alta-web'), limitadorEntrada, validate(testigoAltaInvitadaSchema), AltaFamiliarController.datosDeLaInvitacion);
authRoutes.post('/alta-invitada', conModulo('alta-web'), avisaAlEscribir('hermanos'), limitadorEntrada, recibirAlta, validate(completarAltaInvitadaSchema), comprobarDocumentosDelAlta, AltaFamiliarController.completar);
authRoutes.post('/alta-invitada/renunciar', conModulo('alta-web'), avisaAlEscribir('hermanos'), limitadorEntrada, validate(testigoAltaInvitadaSchema), AltaFamiliarController.renunciar);

// ==========================================
//  RUTAS PRIVADAS (Gestión del Perfil)
// ==========================================
// Requieren Header: Authorization: Bearer <TOKEN>

// Sesion actual: el frontend la consulta al arrancar, ya no guarda nada en el
// navegador. Sin authenticateToken a propósito: un invitado sin sesión es el
// caso normal de la web pública, no un error, y /me solo informa de qué
// sesiones hay (puede que ninguna).
authRoutes.get('/me', resolverSesiones, AuthController.me);

// POST y no GET: genera y guarda un secreto nuevo, no es una lectura.
// Las dos únicas rutas del CMS que se abren sin doble factor: es obligatorio
// para el equipo, y sin ellas no habría forma de activarlo.
authRoutes.post('/2fa/generate', authenticateToken, checkRole(rolesStaffCMS, { sinDobleFactor: true, todoElEquipo: true }), AuthController.setup2FAGenerate);
authRoutes.post('/2fa/enable', authenticateToken, checkRole(rolesStaffCMS, { sinDobleFactor: true, todoElEquipo: true }), validate(enable2FASchema), AuthController.setup2FAEnable);
// Con checkRole como las otras dos: sin él, con la contraseña de un cargo se
// entraba por el área de hermanos (que no pide 2FA) y desde esa sesión se
// probaban códigos contra esta ruta. checkRole exige además origen 'cms'.
authRoutes.post('/2fa/disable', authenticateToken, checkRole(rolesStaffCMS, { todoElEquipo: true }), validate(disable2FASchema), AuthController.setup2FADisable);

// Cambiar la contraseña con la sesión abierta (área de hermanos o CMS: es la
// misma cuenta). Con el limitador de la entrada, que solo cuenta los fallos,
// además del bloqueo por cuenta del servicio.
authRoutes.post('/cambiar-contrasena', authenticateToken, limitadorEntrada, validate(cambiarContrasenaSchema), AuthController.cambiarContrasena);

// ==========================================
//  RUTAS ADMIN (Emergencia)
// ==========================================

// Rescate: Resetear el 2FA de un usuario.
// Solo ADMIN: quitar el segundo factor de otra cuenta sin código es el poder
// más delicado del sistema. Con SECRETARIA también, una secretaria podía
// dejar sin 2FA a un ADMIN. Nunca sobre la propia cuenta (lo impide el servicio).
authRoutes.post(
  '/admin/reset-2fa/:id', 
  authenticateToken, 
  checkRole([Role.ADMIN]),
  validateId,
  AuthController.adminReset2FA
);

export { authRoutes };
