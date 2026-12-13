import { useCallback, useEffect, useState } from 'react'
import type { TipoRopa } from '../../../lib/api/mesa'
import { numerosDelBorrador, type BorradorTunicas } from './borradorTunicas'

export interface EnElProbador {
  id: number
  nombre: string
  apellidos: string
}

/** El borrador va atado a su solicitud: si se cancela y se vuelve a apuntar, lo de antes ya no vale. */
interface Guardado {
  solicitudId: number
  datos: BorradorTunicas
  sucio: boolean
}

interface Estado {
  personas: EnElProbador[]
  borradores: Record<string, Guardado>
}

/** Un número que ya está puesto a otro del probador. */
export interface Repetido {
  tipo: TipoRopa
  numero: string
  otro: EnElProbador
}

const VACIO: Estado = { personas: [], borradores: {} }
const claveDe = (salida: string) => `mesa.probador.${salida}`

function leer(salida: string): Estado {
  try {
    const guardado = JSON.parse(localStorage.getItem(claveDe(salida)) ?? 'null') as Estado | null
    if (!guardado || !Array.isArray(guardado.personas)) return VACIO
    // Quien ya recogió también deja borrador al abrirse, sin entrar: se tira al leer, para que no se acumule.
    const dentro = new Set(guardado.personas.map((p) => String(p.id)))
    const borradores = Object.fromEntries(Object.entries(guardado.borradores ?? {}).filter(([id]) => dentro.has(id)))
    return { personas: guardado.personas, borradores }
  } catch { return VACIO }
}

/**
 * «En el probador», en Túnicas: se prueban varios a la vez, y cada uno guarda
 * lo que se le lleva escrito hasta que se le da la ropa. Se recuerda en este
 * ordenador y por salida: una recarga o un corte no hace empezar de nuevo.
 */
export function useProbador(salida: string) {
  const [estado, setEstado] = useState<{ salida: string; datos: Estado }>(() => ({ salida, datos: leer(salida) }))
  // Al cambiar de salida, el probador es el de esa salida (sin un efecto que lo cargue después de pintar el otro).
  const datos = estado.salida === salida ? estado.datos : leer(salida)
  if (estado.salida !== salida) setEstado({ salida, datos })

  useEffect(() => {
    try { localStorage.setItem(claveDe(estado.salida), JSON.stringify(estado.datos)) } catch { /* sin almacenamiento: dura lo que la pestaña */ }
  }, [estado])

  const cambiar = useCallback((f: (d: Estado) => Estado) => setEstado((e) => ({ salida: e.salida, datos: f(e.datos) })), [])

  const entrar = useCallback((p: EnElProbador) => cambiar((d) => (d.personas.some((q) => q.id === p.id) ? d : { ...d, personas: [...d.personas, p] })), [cambiar])
  const salir = useCallback((id: number) => cambiar((d) => {
    const { [id]: _fuera, ...borradores } = d.borradores
    return { personas: d.personas.filter((p) => p.id !== id), borradores }
  }), [cambiar])
  // Sin mirar si ya está dentro: la ficha avisa de su borrador antes de que la página la meta en el probador.
  const guardar = useCallback((id: number, solicitudId: number, b: BorradorTunicas, sucio: boolean) => cambiar((d) => (
    { ...d, borradores: { ...d.borradores, [id]: { solicitudId, datos: b, sucio } } }
  )), [cambiar])

  const borrador = (id: number, solicitudId: number) => {
    const g = datos.borradores[id]
    return g && g.solicitudId === solicitudId ? g.datos : undefined
  }
  const sinGuardar = (id: number) => Boolean(datos.borradores[id]?.sucio)

  /** Los números de este que ya lleva otro del probador: se avisa, no se bloquea (puede ser el otro el equivocado). */
  const repetidos = (id: number): Repetido[] => {
    const mios = datos.borradores[id] ? numerosDelBorrador(datos.borradores[id].datos) : []
    const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
    if (!datos.personas.some((p) => p.id === id)) return []
    return datos.personas.flatMap((otro) => {
      const suyo = otro.id === id ? undefined : datos.borradores[otro.id]
      if (!suyo) return []
      const suyos = numerosDelBorrador(suyo.datos)
      return mios.filter((m) => suyos.some((s) => s.tipo === m.tipo && igual(s.numero, m.numero))).map((m) => ({ ...m, otro }))
    })
  }

  /** Lo que se ve bajo el nombre: el puesto y la túnica que lleva puestos. */
  const resumen = (id: number) => {
    const b = datos.borradores[id]?.datos
    if (!b) return ''
    return [b.puesto, b.origen === 'ROPERO' && b.tunica.trim() ? `túnica ${b.tunica.trim()}` : b.origen === 'PROPIA' ? 'túnica propia' : '']
      .filter(Boolean).join(' · ')
  }

  return { personas: datos.personas, entrar, salir, guardar, borrador, sinGuardar, repetidos, resumen }
}
