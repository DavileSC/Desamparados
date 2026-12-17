import { useEffect, useMemo, useState } from 'react'
import { Autocomplete, Box, TextField, Typography } from '@mui/material'
import { prendasDelRopero, type PrendaDelRopero, type TipoRopa } from '../../../lib/api/mesa'

interface Props {
  tipo: TipoRopa
  etiqueta: string
  valor: string
  onCambiar: (valor: string) => void
  /** De quién es la ficha: una prenda que ya tiene esa persona está bien. */
  hermanoId: number
  /** El slug de la salida: en qué papeleta va cada prenda depende de la salida. */
  salida: string
  /** Si la prenda no se puede prestar (la tiene otro, está arreglando…). */
  onBloqueo?: (bloqueada: boolean) => void
  autoFocus?: boolean
  /**
   * El número que ya tiene la papeleta que se corrige. Ese no se mira en el
   * ropero: la salida pudo pasar y la prenda estar ya devuelta o prestada a
   * otro; solo se comprueba si se cambia por otro.
   */
  asignada?: string | null
}

/** Cómo está una prenda para esta persona: lo que dice su opción en la lista y si se puede elegir. */
type Situacion =
  | { tipo: 'libre'; texto: string }
  | { tipo: 'suya'; texto: string }
  | { tipo: 'ocupada'; texto: string; mensaje: string }

type Estado =
  | { tipo: 'vacio' }
  | { tipo: 'asignada' }
  | { tipo: 'buscando' }
  | { tipo: 'hallada'; prenda: PrendaDelRopero; situacion: Situacion }
  | { tipo: 'falta'; hayOpciones: boolean }
  | { tipo: 'error' }

const ESPERA_MS = 300
const normalizar = (texto: string) => texto.trim().replace(/\s+/g, '').toUpperCase()
const quien = (p: { nombre: string; apellidos: string }) => `${p.nombre} ${p.apellidos}`

function situacionDe(p: PrendaDelRopero, hermanoId: number): Situacion {
  if (p.enPapeleta && p.enPapeleta.id !== hermanoId) {
    return { tipo: 'ocupada', texto: `Va en la papeleta de ${quien(p.enPapeleta)}`, mensaje: `Va en la papeleta de ${quien(p.enPapeleta)} de este año` }
  }
  if (p.estado === 'PRESTADA' && p.hermano?.id === hermanoId) return { tipo: 'suya', texto: 'Ya la tiene esta persona' }
  if (p.estado === 'PRESTADA') {
    const quienLaTiene = p.hermano ? quien(p.hermano) : 'otra persona'
    return { tipo: 'ocupada', texto: `Prestada · ${quienLaTiene}`, mensaje: `La tiene ${quienLaTiene}` }
  }
  if (p.estado === 'ARREGLANDO') return { tipo: 'ocupada', texto: 'Arreglando', mensaje: 'Está arreglando' }
  return { tipo: 'libre', texto: 'Libre' }
}

/**
 * El número de una prenda, elegido del ropero mientras se escribe: salen las
 * que casan («M2» → M-2, M-20…) con su estado al lado, y solo se pueden elegir
 * las libres y las que ya tiene esta persona. Debajo del campo, el mensaje de
 * la elegida. No es un campo libre: un número que no está en el ropero deja la
 * ropa sin dar: se da de alta antes en el ropero (decidido el 17-12-2026).
 */
export default function CampoPrenda({ tipo, etiqueta, valor, onCambiar, hermanoId, salida, onBloqueo, autoFocus, asignada }: Props) {
  const numero = normalizar(valor)
  const esLaAsignada = Boolean(asignada) && numero === normalizar(asignada ?? '')
  // La respuesta del ropero, con la pregunta a la que responde. Vacío, asignada
  // y «buscando» se deducen al pintar: guardados en el efecto, cada tecla
  // pintaba dos veces y un instante con el estado del número anterior.
  const clave = JSON.stringify([tipo, numero, hermanoId, salida])
  const [hallado, setHallado] = useState<{ clave: string; prendas: PrendaDelRopero[] | null } | null>(null)
  const respuesta = hallado?.clave === clave ? hallado : null
  const prendas = useMemo(() => respuesta?.prendas ?? [], [respuesta])

  useEffect(() => {
    if (!numero || esLaAsignada) return
    let cancelado = false
    const espera = window.setTimeout(() => {
      prendasDelRopero(tipo, numero, salida)
        .then((encontradas) => { if (!cancelado) setHallado({ clave, prendas: encontradas }) })
        .catch(() => { if (!cancelado) setHallado({ clave, prendas: null }) })
    }, ESPERA_MS)
    return () => { cancelado = true; window.clearTimeout(espera) }
  }, [numero, tipo, salida, esLaAsignada, clave])

  const estado: Estado = useMemo(() => {
    if (!numero) return { tipo: 'vacio' }
    if (esLaAsignada) return { tipo: 'asignada' }
    if (!respuesta) return { tipo: 'buscando' }
    if (!respuesta.prendas) return { tipo: 'error' }
    const exacta = respuesta.prendas.find((p) => p.numero === numero)
    return exacta ? { tipo: 'hallada', prenda: exacta, situacion: situacionDe(exacta, hermanoId) } : { tipo: 'falta', hayOpciones: respuesta.prendas.length > 0 }
  }, [numero, esLaAsignada, respuesta, hermanoId])

  // Lo que no se puede prestar, o no está en el ropero, bloquea el botón de apuntar.
  const bloqueada = (estado.tipo === 'hallada' && estado.situacion.tipo === 'ocupada') || estado.tipo === 'falta'
  useEffect(() => { onBloqueo?.(bloqueada) }, [bloqueada, onBloqueo])

  const talla = (p: PrendaDelRopero) => (p.talla ? ` · talla ${p.talla}` : '')
  const ayuda = (() => {
    switch (estado.tipo) {
      case 'asignada': return 'Asignada en esta papeleta'
      case 'buscando': return 'Mirando en el ropero…'
      case 'hallada':
        return estado.situacion.tipo === 'libre' ? `Libre en el ropero${talla(estado.prenda)}`
          : estado.situacion.tipo === 'suya' ? `Ya la tiene esta persona${talla(estado.prenda)}`
            : estado.situacion.mensaje
      case 'falta': return estado.hayOpciones ? 'Elige una de la lista' : 'No está en el ropero'
      case 'error': return 'No se ha podido mirar en el ropero'
      default: return ' '
    }
  })()

  // El servidor ya filtra: se enseña tal cual, sin que el campo vuelva a filtrar por el texto.
  // El número escrito va también en `options` (MUI avisa si el valor no está) pero no se ofrece.
  const opciones = prendas
  const elegido = valor.trim() ? (opciones.find((p) => p.numero === numero) ?? { id: -1, numero: valor, talla: null, estado: 'DISPONIBLE' as const, hermano: null }) : null

  return (
    <Box>
      <Autocomplete
        size="small"
        fullWidth
        autoHighlight
        autoSelect
        options={elegido && !opciones.includes(elegido) ? [...opciones, elegido] : opciones}
        filterOptions={() => opciones}
        value={elegido}
        inputValue={valor}
        getOptionLabel={(o) => o.numero}
        isOptionEqualToValue={(a, b) => a.numero === b.numero}
        getOptionDisabled={(o) => situacionDe(o, hermanoId).tipo === 'ocupada'}
        onInputChange={(_e, texto) => onCambiar(texto)}
        onChange={(_e, o) => { if (o) onCambiar(o.numero) }}
        noOptionsText={numero ? (respuesta ? 'No hay nada así en el ropero' : 'Mirando en el ropero…') : 'Escribe el número'}
        forcePopupIcon={false}
        renderOption={({ key, ...props }, o) => {
          const s = situacionDe(o, hermanoId)
          return (
            <Box component="li" key={key} {...props} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <span>{o.numero}</span>
              <Typography component="span" variant="body2" sx={{ color: s.tipo === 'libre' || s.tipo === 'suya' ? 'success.main' : 'text.secondary' }}>{s.texto}</Typography>
            </Box>
          )
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            autoFocus={autoFocus}
            placeholder={etiqueta}
            error={estado.tipo === 'hallada' && estado.situacion.tipo === 'ocupada'}
            helperText={ayuda}
            slotProps={{
              ...params.slotProps,
              htmlInput: { ...params.slotProps.htmlInput, 'aria-label': etiqueta, autoComplete: 'off', spellCheck: false },
              formHelperText: { sx: { color: estado.tipo === 'hallada' && estado.situacion.tipo !== 'ocupada' ? 'success.main' : undefined } },
            }}
          />
        )}
      />
    </Box>
  )
}
