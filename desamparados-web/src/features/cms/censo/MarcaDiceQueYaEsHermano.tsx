import { Chip } from '@mui/material'

/**
 * «Dice que ya es hermano»: lo marcó quien rellenó el alta por «Ya soy
 * hermano». Es lo que dice él, no un dato comprobado: Secretaría lo coteja con
 * el censo. Azul oscuro con letra blanca (el azul de `info` a este tamaño no
 * llega al contraste de texto).
 */
export default function MarcaDiceQueYaEsHermano() {
  return (
    <Chip
      component="span"
      size="small"
      label="Dice que ya es hermano"
      sx={{ backgroundColor: 'info.dark', color: '#fff', fontWeight: 600, verticalAlign: 'middle' }}
    />
  )
}
