import { vi } from 'vitest'

/**
 * El canal en vivo del CMS sin servidor: las pruebas lo abren, mandan avisos
 * con `emitir` y simulan un corte con `caer`. jsdom no trae EventSource.
 */
export class EventSourceFalso {
  static instancias: EventSourceFalso[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: MessageEvent<string>) => void) | null = null
  onerror: (() => void) | null = null
  cerrado = false

  url: string
  init?: EventSourceInit

  constructor(url: string, init?: EventSourceInit) {
    this.url = url
    this.init = init
    EventSourceFalso.instancias.push(this)
  }

  close() { this.cerrado = true }
  abrir() { this.onopen?.() }
  emitir(dato: Record<string, unknown>) { this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(dato) })) }
  caer() { this.onerror?.() }

  /** Los canales abiertos y no cerrados: debe haber uno por pestaña. */
  static abiertos() { return EventSourceFalso.instancias.filter((i) => !i.cerrado) }
}

/** Pone el falso como `EventSource` global; quien llame lo quita con `vi.unstubAllGlobals()`. */
export function instalarEventSourceFalso() {
  EventSourceFalso.instancias = []
  vi.stubGlobal('EventSource', EventSourceFalso)
  return EventSourceFalso
}
