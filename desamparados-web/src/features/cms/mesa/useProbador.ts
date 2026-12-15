import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { anadirALista, atenderEnLista, listaDeMesa, quitarDeLista, type PersonaEnLista, type TipoRopa, type ZonaDeLista } from '../../../lib/api/mesa'
import { useAuthStore } from '../../altas/auth/store'
import { numerosDelBorrador, type BorradorTunicas } from './borradorTunicas'
import { CLAVE_MESA } from './enVivo'

/** Una persona de una lista de la mesa, tal como la ven las pantallas. */
export interface EnElProbador {
  id: number
  nombre: string
  apellidos: string
  /** El nombre de quien la atiende, solo si es otro usuario: para uno mismo no hace falta decirlo. */
  atiendeOtro?: string | null
}

/**
 * Una lista compartida de la mesa («En Inscripción», «En el probador»): vive
 * en el servidor y la ven todos los aparatos; el canal en vivo la refresca.
 * Añadir, atender y quitar se pintan al momento y el servidor confirma
 * después: si falla, la lectura siguiente devuelve la lista como estaba.
 */
export function useListaDeMesa(salidaId: number | undefined, zona: ZonaDeLista) {
  const queryClient = useQueryClient()
  const miId = useAuthStore((s) => s.cms?.id)
  const clave = useMemo(() => [...CLAVE_MESA, 'lista', salidaId, zona] as const, [salidaId, zona])
  const consulta = useQuery({
    queryKey: clave,
    queryFn: () => listaDeMesa(salidaId!, zona),
    enabled: salidaId !== undefined,
  })

  const personas = useMemo<EnElProbador[]>(
    () => (consulta.data ?? []).map((p) => ({
      id: p.hermanoId, nombre: p.nombre, apellidos: p.apellidos,
      atiendeOtro: p.atiende && p.atiende.id !== miId ? p.atiende.nombre : null,
    })),
    [consulta.data, miId],
  )

  const pintar = useCallback((cambio: (lista: PersonaEnLista[]) => PersonaEnLista[]) => {
    // Sin la lista leída aún no hay nada que retocar: la lectura que sigue a la orden la trae ya hecha.
    queryClient.setQueryData<PersonaEnLista[]>(clave, (lista) => (lista ? cambio(lista) : lista))
  }, [queryClient, clave])
  const confirmar = useCallback(async (orden: Promise<unknown>) => {
    try { await orden } catch { /* sin red: la lectura de abajo deja la lista como la tiene el servidor */ }
    void queryClient.invalidateQueries({ queryKey: clave })
  }, [queryClient, clave])

  /**
   * Quien se abre entra en la lista y pasa a atenderlo quien lo abre. Si ya
   * lo atiende uno mismo, no se hace nada (así se puede llamar en un efecto).
   */
  const entrar = useCallback((p: { id: number; nombre: string; apellidos: string }) => {
    if (salidaId === undefined) return
    const actual = queryClient.getQueryData<PersonaEnLista[]>(clave)
    const en = actual?.find((x) => x.hermanoId === p.id)
    if (en && miId !== undefined && en.atiende?.id === miId) return
    const yo = miId === undefined ? null : { id: miId, nombre: '' }
    pintar((lista) => (en
      ? lista.map((x) => (x.hermanoId === p.id ? { ...x, atiende: yo } : x))
      : [...lista, { hermanoId: p.id, nombre: p.nombre, apellidos: p.apellidos, atiende: yo, desde: new Date().toISOString() }]))
    void confirmar(en ? atenderEnLista(salidaId, zona, p.id) : anadirALista(salidaId, zona, p.id))
  }, [salidaId, zona, miId, clave, queryClient, pintar, confirmar])

  const salir = useCallback((id: number) => {
    if (salidaId === undefined) return
    pintar((lista) => lista.filter((x) => x.hermanoId !== id))
    void confirmar(quitarDeLista(salidaId, zona, id))
  }, [salidaId, zona, pintar, confirmar])

  return { personas, cargada: consulta.isSuccess, entrar, salir }
}

/** El borrador va atado a su solicitud: si se cancela y se vuelve a apuntar, lo de antes ya no vale. */
interface Guardado {
  solicitudId: number
  datos: BorradorTunicas
  sucio: boolean
}

type Borradores = Record<string, Guardado>

/** Un número que ya está puesto a otro del probador. */
export interface Repetido {
  tipo: TipoRopa
  numero: string
  otro: EnElProbador
}

// Solo los borradores se quedan en el aparato: lo escrito sin dar no se comparte.
const claveDe = (salida: string) => `mesa.borradores.${salida}`

function leer(salida: string): Borradores {
  try {
    const guardado = JSON.parse(localStorage.getItem(claveDe(salida)) ?? 'null') as Borradores | null
    return guardado && typeof guardado === 'object' && !Array.isArray(guardado) ? guardado : {}
  } catch { return {} }
}

/**
 * «En el probador», en Túnicas: se prueban varios a la vez, y cada uno guarda
 * lo que se le lleva escrito hasta que se le da la ropa. La lista de personas
 * es del servidor (la ven todos los aparatos de la mesa); los borradores, de
 * este ordenador y por salida: una recarga o un corte no hace empezar de nuevo.
 */
export function useProbador(salida: string, salidaId: number | undefined) {
  const lista = useListaDeMesa(salidaId, 'TUNICAS')
  const [estado, setEstado] = useState<{ salida: string; borradores: Borradores }>(() => ({ salida, borradores: leer(salida) }))
  // Al cambiar de salida, los borradores son los de esa salida (sin un efecto que los cargue después de pintar los otros).
  const borradores = estado.salida === salida ? estado.borradores : leer(salida)
  if (estado.salida !== salida) setEstado({ salida, borradores })

  useEffect(() => {
    try { localStorage.setItem(claveDe(estado.salida), JSON.stringify(estado.borradores)) } catch { /* sin almacenamiento: dura lo que la pestaña */ }
  }, [estado])

  const cambiar = useCallback((f: (b: Borradores) => Borradores) => setEstado((e) => ({ salida: e.salida, borradores: f(e.borradores) })), [])
  const { personas, entrar, salir: salirDeLaLista } = lista

  const salir = useCallback((id: number) => {
    cambiar((b) => {
      const { [id]: _fuera, ...resto } = b
      return resto
    })
    salirDeLaLista(id)
  }, [cambiar, salirDeLaLista])
  // Sin mirar si ya está dentro: la ficha avisa de su borrador antes de que la página la meta en el probador.
  const guardar = useCallback((id: number, solicitudId: number, b: BorradorTunicas, sucio: boolean) => cambiar((d) => (
    { ...d, [id]: { solicitudId, datos: b, sucio } }
  )), [cambiar])

  const borrador = (id: number, solicitudId: number) => {
    const g = borradores[id]
    return g && g.solicitudId === solicitudId ? g.datos : undefined
  }
  const sinGuardar = (id: number) => Boolean(borradores[id]?.sucio)

  /** Los números de este que ya lleva otro del probador: se avisa, no se bloquea (puede ser el otro el equivocado). */
  const repetidos = (id: number): Repetido[] => {
    const mios = borradores[id] ? numerosDelBorrador(borradores[id].datos) : []
    const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
    if (!personas.some((p) => p.id === id)) return []
    return personas.flatMap((otro) => {
      const suyo = otro.id === id ? undefined : borradores[otro.id]
      if (!suyo) return []
      const suyos = numerosDelBorrador(suyo.datos)
      return mios.filter((m) => suyos.some((s) => s.tipo === m.tipo && igual(s.numero, m.numero))).map((m) => ({ ...m, otro }))
    })
  }

  /** Lo que se ve bajo el nombre: el puesto y la túnica que lleva puestos. */
  const resumen = (id: number) => {
    const b = borradores[id]?.datos
    if (!b) return ''
    return [b.puesto, b.origen === 'ROPERO' && b.tunica.trim() ? `túnica ${b.tunica.trim()}` : b.origen === 'PROPIA' ? 'túnica propia' : '']
      .filter(Boolean).join(' · ')
  }

  return { personas, entrar, salir, guardar, borrador, sinGuardar, repetidos, resumen }
}
