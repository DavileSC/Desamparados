import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { miProcesion, type FichaEnLaProcesion, type MiProcesion } from '../../../lib/api/procesion'
import { useModulos } from '../../../hooks/useModulos'
import { useAuthStore } from '../../altas/auth/store'

export const CLAVE_AVISO_PAPELETAS = ['aviso-papeletas'] as const

export interface AvisoDePapeletas {
  /** El slug y el año de la salida por la que se avisa. */
  salida: string
  year: number
  /** Las fichas activas de la cuenta, con si ya está pedida. */
  fichas: { ficha: FichaEnLaProcesion; pedida: boolean }[]
  /** Las activas sin pedir: lo que dice la franja. */
  sinPedir: FichaEnLaProcesion[]
}

/**
 * Si hay que avisar y de qué salida. La API trae también las fichas dadas de
 * baja: no cuentan. Pedirla basta (la solicitud pendiente); la cancelada no
 * llega, así que cuenta como sin pedir. Con varias salidas abiertas se usa la
 * primera que tenga a alguien sin pedir.
 */
export function calcularAviso(estado: MiProcesion | undefined): AvisoDePapeletas | null {
  if (!estado) return null
  const activas = estado.fichas.filter((f) => f.activo)
  for (const salida of estado.salidas.filter((s) => s.abierto)) {
    const fichas = activas.map((ficha) => {
      const de = ficha.porSalida[salida.salida]
      return { ficha, pedida: !!(de?.solicitud || de?.papeleta) }
    })
    const sinPedir = fichas.filter((f) => !f.pedida).map((f) => f.ficha)
    if (sinPedir.length > 0) return { salida: salida.salida, year: salida.year, fichas, sinPedir }
  }
  return null
}

/** Con el plazo de alguna salida abierto, esté todo pedido o no: es lo que enciende la etiqueta del menú. */
export const hayPlazoAbierto = (estado: MiProcesion | undefined) => !!estado?.salidas.some((s) => s.abierto)

/**
 * Lo que el marco del área necesita para avisar de las papeletas. Clave propia
 * y se vuelve a pedir en cada cambio de página: así la franja y la ventana
 * desaparecen al volver de Procesión con todo pedido.
 */
export function useAvisoPapeletas() {
  const { activo } = useModulos()
  const usuarioId = useAuthStore((s) => s.hermano?.id ?? null)
  const habilitado = activo('procesion') && usuarioId !== null
  const { data } = useQuery({ queryKey: CLAVE_AVISO_PAPELETAS, queryFn: miProcesion, enabled: habilitado, staleTime: 0, retry: false })
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: CLAVE_AVISO_PAPELETAS }, { cancelRefetch: false })
  }, [pathname, queryClient])
  return {
    usuarioId,
    aviso: habilitado ? calcularAviso(data) : null,
    plazoAbierto: habilitado && hayPlazoAbierto(data),
  }
}

const unir = (partes: string[]) => (partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`)

/** «la tuya y la de Pablo»: el titular va como «la tuya», los familiares por su nombre de pila. */
export function fraseDeLaFranja(sinPedir: FichaEnLaProcesion[]) {
  const titular = sinPedir.some((f) => f.esTitular)
  const familiares = sinPedir.filter((f) => !f.esTitular).map((f) => `la de ${f.nombre}`)
  return `Falta por pedir ${unir([...(titular ? ['la tuya'] : []), ...familiares])}.`
}
