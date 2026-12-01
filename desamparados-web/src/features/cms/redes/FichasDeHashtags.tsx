import { useId, useState } from 'react'
import { Box, Checkbox, Chip, FormControlLabel, TextField, Typography } from '@mui/material'
import { limpiarHashtag } from '../../../../../shared/redes.mjs'

const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

interface Props {
  /** Los guardados para otras veces, que se ofrecen siempre. */
  ofrecidos: readonly string[]
  /** Los puestos en esta noticia, en su orden. */
  puestos: readonly string[]
  onCambio: (puestos: string[]) => void
  /** Si se ofrece «Guardarlo para otras veces» y qué hacer al marcarlo. */
  onGuardarParaOtrasVeces?: (hashtag: string) => void
  etiqueta: string
  /** Lo que se dice debajo cuando hay algo que advertir (más de dos en X). */
  aviso?: string | null
}

/**
 * Los hashtags en fichas: un clic los pone o los quita. Los puestos van al
 * final del texto al mandarlo, en el orden en que se pusieron.
 *
 * Los que no están entre los ofrecidos salen con «· nuevo»: se escribieron
 * para esta noticia y, si no se guardaron, no se ofrecerán en la siguiente.
 */
export default function FichasDeHashtags({ ofrecidos, puestos, onCambio, onGuardarParaOtrasVeces, etiqueta, aviso }: Props) {
  const id = useId()
  const [nuevo, setNuevo] = useState('')
  const [guardar, setGuardar] = useState(true)
  const todos = [...ofrecidos, ...puestos.filter((p) => !ofrecidos.some((o) => igual(o, p)))]

  const anadir = () => {
    const hashtag = limpiarHashtag(nuevo)
    setNuevo('')
    if (!hashtag) return
    if (!puestos.some((p) => igual(p, hashtag))) onCambio([...puestos, hashtag])
    if (guardar && onGuardarParaOtrasVeces && !ofrecidos.some((o) => igual(o, hashtag))) onGuardarParaOtrasVeces(hashtag)
  }

  return (
    <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Typography component="legend" variant="body2" sx={{ color: 'text.secondary', mb: 1, p: 0 }}>{etiqueta} · un clic los pone o los quita</Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        {todos.map((h) => {
          const puesto = puestos.some((p) => igual(p, h))
          const propio = !ofrecidos.some((o) => igual(o, h))
          return (
            <Chip
              key={h}
              label={propio ? `${h} · nuevo` : h}
              clickable
              aria-pressed={puesto}
              color={puesto ? 'secondary' : 'default'}
              variant={puesto ? 'filled' : 'outlined'}
              onClick={() => onCambio(puesto ? puestos.filter((p) => !igual(p, h)) : [...puestos, h])}
            />
          )
        })}
        <TextField
          size="small"
          value={nuevo}
          onChange={(e) => setNuevo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); anadir() }
          }}
          onBlur={() => { if (nuevo.trim()) anadir() }}
          placeholder="+ Añadir hashtag"
          slotProps={{ htmlInput: { 'aria-label': `Añadir hashtag en ${etiqueta.toLowerCase()}`, 'aria-describedby': `${id}-ayuda` } }}
          sx={{ width: 200, '& .MuiOutlinedInput-root': { borderRadius: 999 } }}
        />
        {onGuardarParaOtrasVeces && (
          <FormControlLabel
            control={<Checkbox size="small" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} />}
            label="Guardarlo para otras veces"
            slotProps={{ typography: { variant: 'body2', color: 'text.secondary' } }}
          />
        )}
      </Box>
      <Typography id={`${id}-ayuda`} variant="caption" sx={{ display: 'block', mt: 0.75, color: aviso ? 'warning.main' : 'text.secondary', fontWeight: aviso ? 600 : undefined }}>
        {aviso ?? 'Con Intro se añade, sin espacios ni signos y con su # delante.'}
      </Typography>
    </Box>
  )
}
