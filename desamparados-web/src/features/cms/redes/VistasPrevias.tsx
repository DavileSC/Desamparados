import { Box, Typography } from '@mui/material'
import { site } from '../../../config/site'

/*
 * Cómo quedará en cada red, a escala de la columna. Llevan los colores de
 * Instagram y de X, no los del CMS: en modo claro y oscuro se tiene que ver lo
 * mismo que verá quien lo abra en su móvil.
 */

const LETRA_DEL_SISTEMA = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

function Avatar({ tam }: { tam: number }) {
  return <Box aria-hidden="true" sx={{ width: tam, height: tam, borderRadius: '50%', backgroundColor: 'primary.main', flexShrink: 0 }} />
}

interface VistaInstagramProps {
  usuario: string | null
  imagen: string
  proporcion: number
  /** Dónde se queda la foto al recortarla; el cartel, en el centro. */
  encuadre: { x: number; y: number }
  pie: string
}

export function VistaInstagram({ usuario, imagen, proporcion, encuadre, pie }: VistaInstagramProps) {
  const cuenta = usuario ?? site.nombreCorto
  return (
    <Box data-testid="vista-instagram" sx={{ backgroundColor: '#fff', color: '#111', borderRadius: 2, overflow: 'hidden', fontFamily: LETRA_DEL_SISTEMA }}>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', px: 1.25, py: 1, fontSize: 13, fontWeight: 600 }}>
        <Avatar tam={26} />{cuenta}
      </Box>
      {imagen ? (
        <Box component="img" src={imagen} alt="" sx={{ width: '100%', aspectRatio: String(proporcion), objectFit: 'cover', objectPosition: `${encuadre.x}% ${encuadre.y}%`, display: 'block' }} />
      ) : (
        <Box sx={{ aspectRatio: String(proporcion), display: 'grid', placeItems: 'center', backgroundColor: '#efefef', color: '#737373', fontSize: 13 }}>Sin imagen</Box>
      )}
      <Box sx={{ px: 1.25, pt: 1, pb: 1.5, fontSize: 12.5, lineHeight: 1.4, whiteSpace: 'pre-line', overflowWrap: 'anywhere', maxHeight: 280, overflowY: 'auto' }}>
        <b>{cuenta}</b> {pie}
      </Box>
    </Box>
  )
}

interface VistaXProps {
  usuario: string | null
  texto: string
  imagen: string | null
}

export function VistaX({ usuario, texto, imagen }: VistaXProps) {
  return (
    <Box data-testid="vista-x" sx={{ backgroundColor: '#000', color: '#e7e9ea', border: '1px solid #2f3336', borderRadius: 2.5, p: 1.5, fontFamily: LETRA_DEL_SISTEMA, fontSize: 13.5, lineHeight: 1.4 }}>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.75, minWidth: 0 }}>
        <Avatar tam={28} />
        <b>{site.nombreCorto}</b>
        {usuario && <Typography component="span" sx={{ color: '#8b98a5', fontSize: 'inherit', overflow: 'hidden', textOverflow: 'ellipsis' }}>@{usuario}</Typography>}
      </Box>
      <Box sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{texto}</Box>
      {imagen && <Box component="img" src={imagen} alt="" sx={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 3, display: 'block', mt: 1.25 }} />}
    </Box>
  )
}
