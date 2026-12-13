import { Link } from 'react-router-dom'
import { Box, Typography } from '@mui/material'
import type { FichaEnLaProcesion } from '../../../lib/api/procesion'
import { MARCA, alfa } from '../../../theme/marca'
import { fraseDeLaFranja } from './useAvisoPapeletas'

/** Arriba de todas las páginas del área mientras falte alguien; sin cerrar, porque solo se quita pidiéndolas. */
export default function FranjaPapeletas({ sinPedir }: { sinPedir: FichaEnLaProcesion[] }) {
  return (
    <Box
      role="status"
      sx={{
        mb: 3, px: 2.5, py: 1.5, borderRadius: 1,
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 3, rowGap: 0.5,
        backgroundColor: alfa(MARCA.acento, 0.12), border: `1px solid ${alfa(MARCA.acento, 0.4)}`,
      }}
    >
      <Typography sx={{ flex: '1 1 260px', minWidth: 0, fontSize: 15 }}>
        <strong>Está abierta la solicitud de papeletas.</strong> {fraseDeLaFranja(sinPedir)}
      </Typography>
      <Box
        component={Link}
        to="/area-hermano/procesion"
        sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, color: MARCA.acento, fontWeight: 600, fontSize: 15 }}
      >
        Pedir las papeletas →
      </Box>
    </Box>
  )
}
