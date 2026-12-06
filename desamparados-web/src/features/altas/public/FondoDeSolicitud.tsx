/**
 * El decorado de la solicitud: la Virgen velada detrás del formulario y los
 * dos degradados que la funden con el fondo de página.
 *
 * Es la foto de siempre del hero, a su alto completo para que corona y rostro
 * entren enteros en cualquier ventana: a sangre y ampliada, en una pantalla
 * apaisada solo cabía la mitad de arriba y los ojos quedaban en el borde. En
 * escritorio ocupa la columna del texto y se funde al fondo antes de la
 * tarjeta; en móvil va a todo el ancho y la tarjeta tinta el resto. Arriba y
 * abajo se funde al fondo de página, para que no se note el corte con la barra
 * ni con el pie.
 *
 * Está aparte porque es solo eso, decorado: la pantalla del alta se queda con
 * los pasos y los campos. Por lo mismo, en una instalación sin la foto de
 * siempre (`config/fotosDeLaInstalacion.ts`) se quita y quedan los degradados
 * sobre el fondo liso.
 */
import { Box } from '@mui/material'
import { FOTO_DE_SIEMPRE } from '../../../config/fotosDeLaInstalacion'
import { useFotoQueFalla } from '../../../hooks/useFotoQueFalla'
import { propsDeFoto } from '../../../lib/fotoSubida'

/**
 * La foto se deshace en el fondo de página con máscaras y no con degradados a
 * un color: el fondo lleva luz (theme/index.ts) y un color fijo la taparía.
 * Arriba y abajo, todo el decorado; por la derecha, en escritorio, la foto,
 * que ocupa el 60 % y se apaga entre el 32 % y el 60 % de la ventana.
 */
const FUNDIDO_VERTICAL = 'linear-gradient(180deg, transparent 0%, #000 22%, #000 76%, transparent 100%)'
const FUNDIDO_LATERAL = 'linear-gradient(90deg, #000 53%, transparent 100%)'
const FONDO_VELO = 'rgba(18, 17, 19, 0.55)'
const FONDO_VELO_LEVE = 'rgba(18, 17, 19, 0.25)'
/** Presencia leve: se intuye la corona y el rostro, sin competir con el texto. */
const OPACIDAD_VIRGEN = 0.18

export default function FondoDeSolicitud() {
  const { visible, alFallar } = useFotoQueFalla(FOTO_DE_SIEMPRE)
  return (
    <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, zIndex: -1, overflow: 'hidden', pointerEvents: 'none', maskImage: FUNDIDO_VERTICAL, WebkitMaskImage: FUNDIDO_VERTICAL }}>
      {visible && <Box
        component="img"
        {...propsDeFoto(FOTO_DE_SIEMPRE, '(min-width: 900px) 60vw, 100vw', alFallar)}
        alt=""
        decoding="async"
        fetchPriority="low"
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: '100%',
          width: { xs: '100%', md: '60%' },
          maxWidth: 'none',
          objectFit: 'cover',
          // El rostro está al 40 % del ancho de la foto: alineado con el
          // 40 % de su caja queda bajo el texto, no bajo la tarjeta.
          objectPosition: '40% 50%',
          opacity: OPACIDAD_VIRGEN,
          filter: 'saturate(0.85)',
          '@media (min-width: 900px)': { maskImage: FUNDIDO_LATERAL, WebkitMaskImage: FUNDIDO_LATERAL },
        }}
      />}
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          background: {
            xs: `linear-gradient(90deg, ${FONDO_VELO_LEVE} 0%, transparent 30%, ${FONDO_VELO} 100%)`,
            md: `linear-gradient(90deg, ${FONDO_VELO_LEVE} 0%, transparent 20%)`,
          },
        }}
      />
    </Box>
  )
}
