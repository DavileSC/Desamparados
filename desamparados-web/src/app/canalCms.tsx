import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { URL_EVENTOS_CMS } from '../lib/api/eventos'
import { CLAVE_PANEL_HOY } from './usePanelDeHoy'

/** Los temas que manda el servidor (`docs/tiempo-real.md`): cada sesión recibe solo los de su cargo. */
export type TemaCms = 'hermanos' | 'inventario' | 'noticias' | 'mesa'

/** Cuánto se espera para juntar una ráfaga de avisos (cobrar tres cuotas seguidas) en una sola recarga. */
const ESPERA_DE_RAFAGA_MS = 150

/** Los temas que mueven un número del menú: el panel se vuelve a leer con ellos. */
const TEMAS_QUE_MUEVEN_EL_MENU: readonly TemaCms[] = ['hermanos', 'noticias']

interface Canal {
  conectado: boolean
  suscribir: (tema: TemaCms, alCambiar: () => void) => () => void
}

const CanalCmsContext = createContext<Canal | null>(null)

const TEMAS: readonly string[] = ['hermanos', 'inventario', 'noticias', 'mesa']

/**
 * Una sola conexión en vivo por pestaña, abierta por el marco del CMS: las
 * pantallas no abren la suya, se suscriben a su tema con `useAlCambiar`. Los
 * avisos no llevan datos, solo el tema: cada pantalla vuelve a pedir lo suyo
 * por su ruta de siempre, con sus permisos.
 *
 * El navegador reconecta solo; al volver tras un corte se avisa a todas las
 * suscritas una vez, por si se perdió algún aviso mientras tanto.
 */
export function CanalCmsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [conectado, setConectado] = useState(true)
  const oyentes = useRef(new Map<TemaCms, Set<() => void>>())

  // Estable aunque cambie `conectado`: las pantallas no se resuscriben por un corte de red.
  const suscribir = useCallback<Canal['suscribir']>((tema, alCambiar) => {
    const de = oyentes.current.get(tema) ?? new Set()
    de.add(alCambiar)
    oyentes.current.set(tema, de)
    return () => { de.delete(alCambiar) }
  }, [])
  const canal = useMemo<Canal>(() => ({ conectado, suscribir }), [conectado, suscribir])

  useEffect(() => {
    if (typeof EventSource === 'undefined') return
    const pendientes = new Set<TemaCms>()
    let espera: number | null = null

    const avisar = () => {
      espera = null
      const temas = [...pendientes]
      pendientes.clear()
      // Cada tema, una vez por ráfaga, aunque llegaran diez avisos.
      for (const tema of temas) for (const oyente of [...(oyentes.current.get(tema) ?? [])]) oyente()
      if (temas.some((t) => TEMAS_QUE_MUEVEN_EL_MENU.includes(t))) void queryClient.invalidateQueries({ queryKey: CLAVE_PANEL_HOY })
    }
    const encolar = (temas: Iterable<TemaCms>) => {
      for (const t of temas) pendientes.add(t)
      if (espera === null) espera = window.setTimeout(avisar, ESPERA_DE_RAFAGA_MS)
    }

    const origen = new EventSource(URL_EVENTOS_CMS, { withCredentials: true })
    let caido = false
    origen.onopen = () => {
      setConectado(true)
      if (caido) encolar(TEMAS as TemaCms[])
      caido = false
    }
    origen.onmessage = (e: MessageEvent<string>) => {
      let tema: unknown
      try { tema = (JSON.parse(e.data) as { tema?: unknown }).tema } catch { return }
      if (typeof tema === 'string' && TEMAS.includes(tema)) encolar([tema as TemaCms])
    }
    origen.onerror = () => { caido = true; setConectado(false) }

    return () => {
      origen.close()
      if (espera !== null) window.clearTimeout(espera)
    }
  }, [queryClient])

  return <CanalCmsContext.Provider value={canal}>{children}</CanalCmsContext.Provider>
}

/**
 * Llama a `alCambiar` cuando otro puesto cambia algo de ese tema (y una vez al
 * reconectar tras un corte). Fuera del marco del CMS no hace nada. Va por
 * referencia: se puede pasar una función nueva en cada pintado sin
 * resuscribirse.
 */
export function useAlCambiar(tema: TemaCms, alCambiar: () => void) {
  const suscribir = useContext(CanalCmsContext)?.suscribir
  const ultima = useRef(alCambiar)
  useEffect(() => { ultima.current = alCambiar })
  useEffect(() => suscribir?.(tema, () => ultima.current()), [suscribir, tema])
}

/**
 * La recarga silenciosa de una pantalla que carga con `useState` + `cargar()`:
 * sin spinner, sin tocar página, filtros ni diálogos. `cargar` recibe la guarda
 * `vigente` de siempre; aquí deja de valer si, mientras llegaba la respuesta,
 * la pantalla cambió de página o de filtro (entonces `cargar` es otra) y el
 * resultado viejo pisaría al nuevo. Un fallo no se enseña: el listado en
 * pantalla sigue valiendo y la próxima recarga lo arregla.
 */
export function useRecargaSilenciosa(tema: TemaCms, cargar: (vigente: () => boolean) => Promise<unknown>) {
  const ultima = useRef(cargar)
  useEffect(() => { ultima.current = cargar })
  useAlCambiar(tema, () => {
    const lanzada = ultima.current
    void lanzada(() => ultima.current === lanzada).catch(() => undefined)
  })
}

/** Si el canal está conectado; sin canal (fuera del marco del CMS), sí. */
export function useCanalConectado(): boolean {
  return useContext(CanalCmsContext)?.conectado ?? true
}
