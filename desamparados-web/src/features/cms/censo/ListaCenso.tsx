import { useEffect, useRef, type ReactNode } from 'react'
import { Box, Paper, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import type { AdminBrother } from '../../../lib/api/hermanos'
import { useTonos } from '../listados/tonos'
import { idDeFila, soloLector } from './estilos'
import { SITUACION, situacionDe } from './situacion'

interface Props {
  hermanos: AdminBrother[]
  /** La ficha abierta a la derecha, marcada en la lista. */
  abierta: number | null
  /** La consulta con `ficha=<id>`: abrir una ficha no pierde la búsqueda, los filtros ni la página. */
  enlace: (id: number) => string
  /** Justo antes de abrir una ficha: la pantalla apunta por dónde iba la lista. */
  onAbrir: () => void
  /** El alto de la columna, con la lista haciendo scroll dentro; `null` si manda el de la página. */
  alto: number | null
  /** Lo que se está listando (página y filtros): al cambiar, la lista vuelve arriba. */
  consulta: string
  /** El paginador, siempre a la vista bajo la lista. */
  pie: ReactNode
}

/**
 * La columna izquierda del censo: una fila por hermano, apellidos delante,
 * con su número, su DNI y un punto con la situación. Cada fila abre su ficha
 * a la derecha sin salir de la pantalla ni mover la lista.
 */
export default function ListaCenso({ hermanos, abierta, enlace, onAbrir, alto, consulta, pie }: Props) {
  const { punto } = useTonos()
  const lista = useRef<HTMLUListElement>(null)
  const conScroll = alto !== null

  const listada = useRef(consulta)
  useEffect(() => {
    if (listada.current === consulta) return
    listada.current = consulta
    if (lista.current) lista.current.scrollTop = 0
  }, [consulta])

  // Al volver de editar, la fila abierta puede quedar fuera de lo que se ve. Solo
  // la primera vez: después, la lista no se mueve sola.
  const colocada = useRef(false)
  useEffect(() => {
    if (!conScroll || colocada.current || !lista.current) return
    colocada.current = true
    const fila = abierta ? document.getElementById(idDeFila(abierta))?.parentElement : null
    if (fila && fila.offsetTop + fila.offsetHeight > lista.current.clientHeight) {
      lista.current.scrollTop = fila.offsetTop - lista.current.clientHeight / 2
    }
  }, [conScroll, abierta])

  return (
    <Paper sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', ...(conScroll && { height: alto }) }}>
      {/* `relative`: sin él, los textos para el lector de pantalla de cada fila alargaban la página. */}
      <Box component="ul" ref={lista} aria-label="Censo de hermanos" sx={{ position: 'relative', m: 0, p: 0, listStyle: 'none', flex: '1 1 auto', minHeight: 0, overflowY: conScroll ? 'auto' : 'visible' }}>
        {hermanos.map((h) => {
          const situacion = SITUACION[situacionDe(h)]
          const marcada = h.id === abierta
          return (
            <Box component="li" key={h.id} sx={{ '& + &': { borderTop: 1, borderColor: 'divider' } }}>
              <Box
                id={idDeFila(h.id)}
                component={Link}
                to={{ search: enlace(h.id) }}
                preventScrollReset
                onClick={onAbrir}
                aria-current={marcada ? 'true' : undefined}
                sx={{
                  display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 56, py: 1, px: 2,
                  color: 'inherit', textDecoration: 'none',
                  backgroundColor: marcada ? 'action.selected' : 'transparent',
                  '&:hover': { backgroundColor: marcada ? 'action.selected' : 'action.hover' },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: -2 },
                }}
              >
                <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                  <Typography sx={{ fontSize: 14.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <Box component="span" sx={{ fontWeight: 600 }}>{h.apellidos}</Box>
                    <Box component="span" sx={{ color: 'text.secondary' }}>, {h.nombre}</Box>
                  </Typography>
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                    {h.numeroHermano ? `N.º ${h.numeroHermano}` : 'Sin número'} · {h.dni ?? 'sin DNI'}
                  </Typography>
                </Box>
                {/* El punto dice la situación a la vista; al lector de pantalla, con palabras. */}
                <Box component="span" aria-hidden="true" sx={{ flexShrink: 0, width: 9, height: 9, borderRadius: '50%', backgroundColor: punto[situacion.tono] }} />
                <Box component="span" sx={soloLector}>{situacion.texto}</Box>
              </Box>
            </Box>
          )
        })}
      </Box>
      {pie}
    </Paper>
  )
}
