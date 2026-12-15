/**
 * Lo que un puesto de la mesa cuenta a los demás: Inscripción apunta a
 * alguien y Tesorería lo ve en su cola; Tesorería cobra y Túnicas sabe que ya
 * puede darle la ropa. Van por el canal de eventos del CMS (SSE) que
 * cada ordenador de la mesa tiene abierto.
 *
 * Solo dicen quién ha cambiado: cada puesto vuelve a leer lo que necesita.
 * Así un aviso perdido (la WiFi se corta) no deja nada mal: al reconectar, la
 * mesa recarga todo.
 */
import { avisar } from '../avisos-cms.js';

type QueCambia = 'inscrito' | 'cobrado' | 'perdonado' | 'entregado' | 'corregido' | 'anulado' | 'alta' | 'devuelto' | 'lista';

interface AvisoDeMesa {
  que: QueCambia;
  hermanoId: number;
  /** De qué salida, si es de una en concreto. */
  salidaId?: number;
  /** Quién lo hizo, para no avisarse a sí mismo de lo que acaba de hacer. */
  puesto?: string;
  /** Solo con `que: 'lista'`: qué lista compartida cambió. */
  zona?: 'INSCRIPCION' | 'TUNICAS';
}

/** Es el tema `mesa` del canal común del CMS (ver `services/avisos-cms.ts`). */
export function avisarALaMesa(aviso: AvisoDeMesa) {
  avisar('mesa', { ...aviso });
}
