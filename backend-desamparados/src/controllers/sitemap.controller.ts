import { SitemapService } from '../services/sitemap.service.js';
import { WebAbiertaService } from '../services/web-abierta.service.js';
import { manejar } from '../utils/manejar.js';

/**
 * Cuánto tiempo se pide a los buscadores que esperen con la web cerrada. Es
 * una pista: Google vuelve cuando quiere, y lo que importa es el 503, que le
 * dice que el cierre es temporal. El mismo valor que en
 * docker/nginx/ubicaciones.conf.
 */
export const REINTENTAR_SEGUNDOS = 3600;

export class SitemapController {
  static xml = manejar('Error preparando el sitemap', async (_req, res) => {
    // Cerrada, como las páginas (nginx): un sitemap vacío con 200 le diría a
    // Google que ya no hay nada que anunciar.
    if (!(await WebAbiertaService.leer()).abierta) {
      res.status(503).setHeader('Retry-After', String(REINTENTAR_SEGUNDOS)).setHeader('Cache-Control', 'no-store')
        .type('text/plain; charset=utf-8').send('La web está cerrada por unos días.');
      return;
    }
    res
      .status(200)
      .type('application/xml; charset=utf-8')
      // Lo leen los buscadores, no el CMS: una hora de caché no esconde nada
      // a quien edita y ahorra rearmarlo en cada visita de un robot.
      .setHeader('Cache-Control', 'public, max-age=3600')
      .send(await SitemapService.xml());
  });
}
