import { Fragment, type Ref } from 'react'
import { Box, TextField } from '@mui/material'
import { huecosEn } from '../../../../../shared/redes.mjs'
import { estiloDeHueco } from '../huecos'

interface Props {
  valor: string
  onCambio: (valor: string) => void
  etiqueta: string
  filas: number
  campoRef?: Ref<HTMLTextAreaElement>
}

// La letra y el margen del campo: el fondo de detrás tiene que llevar los
// mismos para que cada hueco caiga bajo su texto.
const LETRA = { fontSize: 14.5, lineHeight: 1.6 } as const
const MARGEN = { px: 2, py: 1.5 } as const

/**
 * El texto de una red, con los huecos de la plantilla («[lugar]») en dorado.
 *
 * Un `textarea` no pinta trozos de otro color, así que debajo va una copia
 * del texto, invisible salvo por el fondo de cada hueco, con la misma letra,
 * margen y forma de partir las líneas. El campo crece con el texto y no
 * desplaza, así que no hay que seguirle el scroll.
 */
export default function TextoConHuecos({ valor, onCambio, etiqueta, filas, campoRef }: Props) {
  const huecos = new Set(huecosEn(valor))
  // Partir por los huecos deja el texto en trozos alternos: los impares son huecos.
  const trozos = huecos.size > 0 ? valor.split(/(\[[^[\]\n]{1,80}\])/u) : [valor]

  return (
    <Box sx={{ position: 'relative' }}>
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute', inset: 0, ...MARGEN, ...LETRA, color: 'transparent', pointerEvents: 'none',
          whiteSpace: 'pre-wrap', overflowWrap: 'break-word', overflow: 'hidden',
        }}
      >
        {trozos.map((trozo, i) => (
          <Fragment key={i}>{i % 2 === 1 && huecos.has(trozo) ? <Box component="mark" sx={estiloDeHueco}>{trozo}</Box> : trozo}</Fragment>
        ))}
        {/* Un salto al final del campo ocupa una línea que el texto solo no tendría. */}
        {'\n'}
      </Box>
      <TextField
        inputRef={campoRef}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        multiline
        minRows={filas}
        fullWidth
        variant="standard"
        slotProps={{
          htmlInput: { 'aria-label': etiqueta, spellCheck: true, lang: 'es' },
          input: { disableUnderline: true, sx: { ...MARGEN, ...LETRA, position: 'relative' } },
        }}
      />
    </Box>
  )
}
