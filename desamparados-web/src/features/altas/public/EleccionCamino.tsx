import { Box, Typography } from '@mui/material'
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined'
import FamilyRestroomIcon from '@mui/icons-material/FamilyRestroom'
import EscalatorWarningIcon from '@mui/icons-material/EscalatorWarning'
import { GOLD, SERIF } from '../../inicio/estilos'
import { FILETE_TARJETA } from './temaTarjeta'
import type { Camino } from './schema'
import { MARCA, alfa } from '../../../theme/marca'

/**
 * Lo primero que pregunta el alta: quién se apunta.
 *
 * Antes el formulario entraba directo en «Datos personales» y solo servía para
 * un adulto con DNI; a quien venía a apuntar a un niño se le mandaba a escribir
 * un correo. Los tres caminos son los que el servidor sabe atender, y la
 * elección decide qué se pregunta después.
 */
const OPCIONES: { camino: Camino; titulo: string; descripcion: string; icono: typeof PersonOutlineIcon }[] = [
  {
    camino: 'HERMANO',
    titulo: 'Solo yo',
    descripcion: 'Tu alta, con tu documento y tu correo.',
    icono: PersonOutlineIcon,
  },
  {
    camino: 'HERMANO_Y_MENORES',
    titulo: 'Yo y mi familia',
    descripcion: 'Tu alta y la de los tuyos en un solo envío: los menores a tu cargo y los adultos de casa, cada uno con su cuenta.',
    icono: FamilyRestroomIcon,
  },
  {
    camino: 'SOLO_MENORES',
    titulo: 'Un menor a mi cargo',
    descripcion: 'Su alta, sin hacerte tú hermano. Llevarás su ficha desde tu cuenta.',
    icono: EscalatorWarningIcon,
  },
]

/** Lo mismo, para quien llegó por «Ya soy hermano»: ya lo es, y lo que se crea es su cuenta. */
const DESCRIPCION_YA_SOY_HERMANO: Record<Camino, string> = {
  HERMANO: 'Tu cuenta, con tu documento y tu correo.',
  HERMANO_Y_MENORES: 'Tú y los de casa que también son hermanos, cada adulto con su cuenta.',
  SOLO_MENORES: 'Es hermano y llevarás su ficha desde tu cuenta.',
}

export default function EleccionCamino({ valor, onElegir, yaSoyHermano = false }: { valor: Camino | null; onElegir: (camino: Camino) => void; yaSoyHermano?: boolean }) {
  return (
    <Box role="radiogroup" aria-labelledby="paso-titulo" sx={{ display: 'grid', gap: 1.5 }}>
      {OPCIONES.map(({ camino, titulo, descripcion: descripcionDeSiempre, icono: Icono }) => {
        const descripcion = yaSoyHermano ? DESCRIPCION_YA_SOY_HERMANO[camino] : descripcionDeSiempre
        const elegido = valor === camino
        return (
          <Box
            key={camino}
            component="button"
            type="button"
            role="radio"
            // La descripción va dentro del botón, así que sin esto el nombre
            // que oye un lector es el título y el párrafo seguidos.
            aria-label={titulo}
            aria-describedby={`${camino}-explicacion`}
            aria-checked={elegido}
            onClick={() => onElegir(camino)}
            sx={{
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              alignItems: 'center',
              gap: 2,
              width: '100%',
              textAlign: 'left',
              p: { xs: 2, md: 2.25 },
              borderRadius: '3px',
              cursor: 'pointer',
              color: 'inherit',
              font: 'inherit',
              border: '1px solid',
              borderColor: elegido ? GOLD : FILETE_TARJETA,
              backgroundColor: elegido ? alfa(MARCA.acento, 0.08) : 'transparent',
              transition: 'border-color .2s ease, background-color .2s ease',
              '&:hover': { borderColor: elegido ? GOLD : MARCA.principal },
              '& svg': { fontSize: 26, color: elegido ? GOLD : 'text.secondary' },
            }}
          >
            <Icono aria-hidden="true" />
            <Box>
              <Typography sx={{ fontFamily: SERIF, fontSize: { xs: 17, md: 18 }, lineHeight: 1.3 }}>{titulo}</Typography>
              <Typography id={`${camino}-explicacion`} sx={{ fontSize: 13.5, lineHeight: 1.5, color: 'text.secondary', mt: 0.25 }}>{descripcion}</Typography>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}
