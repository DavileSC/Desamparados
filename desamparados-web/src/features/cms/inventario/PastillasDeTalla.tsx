import { Box, ButtonBase, Typography } from '@mui/material'
import type { TallaConCuenta } from './tallasDelRopero'

interface Props {
  tallas: TallaConCuenta[]
  /** Las marcadas (las que existen en lo que se ve). */
  marcadas: string[]
  onCambiar: (marcadas: string[]) => void
}

const pastilla = (puesta: boolean) => ({
  display: 'inline-flex', alignItems: 'center', gap: 0.75, minHeight: 40, px: 1.75, borderRadius: 20,
  fontSize: 14, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', color: 'text.primary',
  backgroundColor: 'action.hover',
  // Puesta, con un filo del color del texto, como los recuentos de estado: se ve sin depender del tono.
  ...(puesta && { outline: 2, outlineStyle: 'solid', outlineColor: 'text.primary', outlineOffset: -2 }),
  '&.Mui-focusVisible': { outline: 2, outlineStyle: 'solid', outlineColor: 'primary.main', outlineOffset: 2 },
}) as const

/**
 * Filtro de talla del ropero: «Todas» y una pastilla por talla que exista, con
 * su recuento. Se pueden marcar varias; «Todas» las desmarca. Pasa a la línea
 * siguiente en vez de desbordar, así a 390 px no se corta.
 */
export default function PastillasDeTalla({ tallas, marcadas, onCambiar }: Props) {
  if (tallas.length === 0) return null
  const alternar = (talla: string) => onCambiar(marcadas.includes(talla) ? marcadas.filter((t) => t !== talla) : [...marcadas, talla])

  return (
    <Box role="group" aria-label="Talla" sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 2 }}>
      <Typography component="span" sx={{ fontSize: 13, color: 'text.secondary', mr: 0.5 }}>Talla:</Typography>
      <ButtonBase aria-pressed={marcadas.length === 0} onClick={() => onCambiar([])} sx={pastilla(marcadas.length === 0)}>Todas</ButtonBase>
      {tallas.map((t) => (
        <ButtonBase key={t.talla} aria-pressed={marcadas.includes(t.talla)} onClick={() => alternar(t.talla)} sx={pastilla(marcadas.includes(t.talla))}>
          {t.talla}
          <Box component="span" aria-hidden="true" sx={{ opacity: 0.7, fontWeight: 500 }}>{t.total}</Box>
        </ButtonBase>
      ))}
    </Box>
  )
}
