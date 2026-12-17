import { Router } from 'express';
import { Role } from '@prisma/client';
import { type } from 'arktype';
import { authenticateToken } from '../middleware/session.js';
import { checkRole } from '../middleware/checkRole.js';
import { validate } from '../config/validate.js';
import { manejar } from '../utils/manejar.js';
import { AuditoriaService, ACCIONES_AUDITORIA } from '../services/auditoria.service.js';
import { EMOJIS_FRECUENTES_MAXIMOS, HASHTAGS_DEL_GRUPO_MAXIMOS, ListasDeRedesService, esEmoji } from '../services/redes/listas.service.js';
import { HASHTAG_VALIDO, limpiarHashtag } from '../domain/redes.js';

/**
 * Lo común a las dos redes en la ficha de la noticia: los hashtags y los
 * emojis que se ofrecen en fichas. Los mismos roles que las noticias.
 */
const redesRoutes = Router();

redesRoutes.use(authenticateToken);
redesRoutes.use(checkRole([Role.ADMIN, Role.REDES, Role.HERMANO_MAYOR], { secciones: ['noticias'] }));

// Llega como se escribió y se limpia igual que en la ficha, por si no viene de ella.
const guardarHashtagSchema = type({
  body: {
    hashtag: type('string <= 200').pipe((h: string) => limpiarHashtag(h), type('string').matching(HASHTAG_VALIDO))
      .describe('un hashtag con letras o números'),
  },
});

// Las dos listas enteras, desde Web → Plantillas de noticias.
const guardarListasSchema = type({
  body: {
    hashtags: type(type('string').matching(HASHTAG_VALIDO).describe('un hashtag con # y sin espacios ni signos'))
      .array().atMostLength(HASHTAGS_DEL_GRUPO_MAXIMOS),
    emojis: type('string').narrow((e, ctx) => esEmoji(e) || ctx.reject({ expected: 'un emoji' }))
      .array().atMostLength(EMOJIS_FRECUENTES_MAXIMOS),
  },
});

redesRoutes.get('/listas', manejar('Error leyendo los hashtags', async (_req, res) => {
  res.json(await ListasDeRedesService.listas());
}));

redesRoutes.put('/listas', validate(guardarListasSchema), manejar('Error guardando los hashtags y los emojis', async (req, res) => {
  const listas = await ListasDeRedesService.guardarListas(req.body);
  AuditoriaService.log(ACCIONES_AUDITORIA.REDES_LISTAS, AuditoriaService.metaFromReq(req), 'redes');
  res.json(listas);
}));

redesRoutes.post('/hashtags', validate(guardarHashtagSchema), manejar('Error guardando el hashtag', async (req, res) => {
  res.json(await ListasDeRedesService.guardarHashtag(req.body.hashtag));
}));

export { redesRoutes };
