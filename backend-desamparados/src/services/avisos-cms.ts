/**
 * El canal por el que las pantallas del CMS se enteran de que otra persona ha
 * cambiado algo (hermanos, inventario, noticias, mesa de reparto). Es un
 * `EventEmitter` en memoria: solo funciona con UN proceso de la API. Con dos,
 * un aviso emitido en uno no llegaría a las sesiones del otro; harían falta
 * Redis o similar (ver `docs/notas-del-proyecto.md`, «El CMS en directo»).
 *
 * Los avisos no llevan datos: dicen qué tema ha cambiado y cada pantalla
 * vuelve a pedir lo suyo por su ruta normal, con sus permisos. Aun así, cada
 * sesión solo recibe los temas de las secciones que su cargo puede abrir.
 *
 * Para añadir un tema nuevo: ampliar `TemaCms` y `CARGOS_DEL_TEMA` (con la
 * misma lista de cargos que ya usan las rutas admin de esa sección) y emitir
 * con `avisar` tras la escritura, o con `avisaAlEscribir` en el router.
 */
import { EventEmitter } from 'node:events';
import type { Role } from '@prisma/client';
import { puede, type SujetoDePermiso } from '../domain/permisos.js';
import { ROLES_CENSO, ROLES_MESA_REPARTO, ROLES_NOTICIAS, ROLES_PATRIMONIO } from '../routes/roles.js';

export type TemaCms = 'hermanos' | 'inventario' | 'noticias' | 'mesa';

/** Los mismos cargos que las rutas admin de cada sección: no se inventan aquí. */
export const CARGOS_DEL_TEMA: Record<TemaCms, readonly Role[]> = {
  hermanos: ROLES_CENSO,
  inventario: ROLES_PATRIMONIO,
  noticias: ROLES_NOTICIAS,
  mesa: ROLES_MESA_REPARTO,
};

export type AvisoCms = { tema: TemaCms } & Record<string, unknown>;

const canal = new EventEmitter();
// Cada pestaña abierta del CMS es un oyente: con muchas, Node avisaría de una fuga que no es tal.
canal.setMaxListeners(0);

export function avisar(tema: TemaCms, datos: Record<string, unknown> = {}) {
  canal.emit('aviso', { ...datos, tema } satisfies AvisoCms);
}

/** Si ese cargo puede recibir ese tema. */
export function puedeVerElTema(sesion: SujetoDePermiso | string | null | undefined, tema: TemaCms): boolean {
  // Cada tema se llama como su sección del catálogo (hermanos, inventario, noticias, mesa).
  return puede(sesion, CARGOS_DEL_TEMA[tema], tema);
}

/** Escucha los avisos; devuelve cómo dejar de escucharlos. */
export function escucharCms(oyente: (aviso: AvisoCms) => void): () => void {
  canal.on('aviso', oyente);
  return () => { canal.off('aviso', oyente); };
}
