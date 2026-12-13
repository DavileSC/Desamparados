import { useState } from 'react'
import { Box, Button, ButtonBase, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import { visuallyHidden } from '@mui/utils'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import type { EnElProbador } from './useProbador'

interface Props {
  titulo: string
  personas: EnElProbador[]
  abierta: number | null
  /** El alto que queda hasta el pie: la lista baja por dentro, el título y «Añadir» siempre a la vista. */
  alto: number | null
  sinGuardar: (id: number) => boolean
  resumen: (id: number) => string
  onAbrir: (id: number) => void
  onAnadir: () => void
  onQuitar: (id: number) => void
}

/**
 * «En el probador», a lo largo de la columna de Túnicas: los que se están
 * probando a la vez. Cada uno guarda lo que se le lleva escrito; el punto
 * naranja dice que tiene cambios sin dar.
 */
export default function ProbadorLateral({ titulo, personas, abierta, alto, sinGuardar, resumen, onAbrir, onAnadir, onQuitar }: Props) {
  const [quitando, setQuitando] = useState<EnElProbador | null>(null)
  const quitar = (p: EnElProbador) => (sinGuardar(p.id) ? setQuitando(p) : onQuitar(p.id))

  return (
    <Paper component="section" aria-label={titulo} sx={{ p: 1.5, height: alto ?? undefined, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 1, pb: 1 }}>
        <Typography sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'text.secondary' }}>
          {titulo} · {personas.length}
        </Typography>
        <Tooltip title="Buscar a otra persona (F2)" describeChild>
          <Button size="small" startIcon={<AddIcon />} onClick={onAnadir}>Añadir</Button>
        </Tooltip>
      </Stack>
      {personas.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 1 }}>Nadie todavía. Busca a quien llega y se queda aquí hasta que se le dé la ropa.</Typography>
      )}
      <Box role="list" sx={{ display: 'grid', alignContent: 'start', gap: 0.25, flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {personas.map((p) => {
          const sucio = sinGuardar(p.id)
          const detalle = resumen(p.id)
          return (
            <Stack role="listitem" key={p.id} direction="row" sx={{
              alignItems: 'center', borderRadius: 1,
              backgroundColor: p.id === abierta ? 'action.selected' : undefined,
              '&:hover': { backgroundColor: p.id === abierta ? 'action.selected' : 'action.hover' },
            }}>
              <ButtonBase
                onClick={() => onAbrir(p.id)}
                aria-current={p.id === abierta ? 'true' : undefined}
                sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', gap: 1, textAlign: 'left', pl: 1, py: 0.9, borderRadius: 1, '&:focus-visible': { outline: 2, outlineColor: 'primary.main' } }}
              >
                <Box aria-hidden sx={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', bgcolor: sucio ? 'warning.main' : 'transparent' }} />
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: p.id === abierta ? 700 : 600, fontSize: 14.5, overflowWrap: 'anywhere' }}>
                    {p.nombre} {p.apellidos}
                    {sucio && <Box component="span" sx={visuallyHidden}> (sin guardar)</Box>}
                  </Typography>
                  {detalle && <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>{detalle}</Typography>}
                </Box>
              </ButtonBase>
              <IconButton size="small" aria-label={`Quitar a ${p.nombre} ${p.apellidos} del probador`} onClick={() => quitar(p)} sx={{ mr: 0.5 }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
          )
        })}
      </Box>
      <DialogoConfirmacion
        abierto={quitando !== null}
        titulo={quitando ? `¿Quitar a ${quitando.nombre} del probador?` : ''}
        mensaje="Tiene cambios sin dar: lo que se le había escrito se pierde."
        textoConfirmar="Quitar"
        peligro
        onConfirmar={() => { if (quitando) onQuitar(quitando.id); setQuitando(null) }}
        onCancelar={() => setQuitando(null)}
      />
    </Paper>
  )
}
