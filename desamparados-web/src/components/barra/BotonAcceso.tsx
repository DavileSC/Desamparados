import { Link } from 'react-router-dom'
import { Button } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { BOTON } from '../estiloDeBoton'
import { NOMBRE_DEL_ACCESO } from '../../config/navegacion'
import { compactMq } from './estilos'

/**
 * El botón «Acceso hermanos»: el mismo en la barra de escritorio y en el cajón
 * del móvil, para que el visitante lo reconozca en los dos. `sx` solo debe
 * tocar medidas (el cajón lo alarga para el dedo), nunca el aspecto.
 */
export default function BotonAcceso({ alPulsar, reemplaza = false, sx }: {
  alPulsar?: () => void
  /** Dentro del cajón, el enlace sustituye la entrada que el cajón apunta en el historial. */
  reemplaza?: boolean
  sx?: SxProps<Theme>
}) {
  return (
    <Button
      component={Link}
      to="/acceso"
      replace={reemplaza}
      onClick={alPulsar}
      variant="contained"
      disableElevation
      sx={[
        BOTON.principal,
        {
          // Mini: cabe en la franja fina con aire arriba y abajo.
          px: 1.75,
          minHeight: 30,
          height: 30,
          flexShrink: 0,
          fontSize: '13px',
          whiteSpace: 'nowrap',
          [compactMq]: { px: 1.5, fontSize: '12.5px' },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {NOMBRE_DEL_ACCESO}
    </Button>
  )
}
