import { Box, Typography } from '@mui/material'
import { valorDe } from './presentacion'
import type { BloqueVideo as Datos } from '../../lib/api/contenido'
import ReproductorConPortada from '../ReproductorConPortada'

const ANCHOS = { mediana: '720px', grande: '1000px', completa: 'none' } as const

/**
 * Un vídeo de YouTube o Vimeo, o un clip subido desde el CMS, en su sitio, a 16:9.
 * Hasta el play solo se ve la portada nuestra (`ReproductorConPortada`). La
 * dirección llega del servidor ya en su forma sin cookies.
 */
export default function BloqueVideo({ bloque }: { bloque: Datos }) {
  if (bloque.url === '' || bloque.portada === '') return null
  const tamano = valorDe(bloque, 'tamano') as keyof typeof ANCHOS
  const completa = tamano === 'completa'

  return (
    <Box component="figure" sx={{ m: 0, mx: completa ? 'calc(50% - 50vw)' : 'auto', maxWidth: ANCHOS[tamano] ?? ANCHOS.grande }}>
      <ReproductorConPortada url={bloque.url} portada={bloque.portada} titulo={bloque.alt} redondeado={!completa} />
      {bloque.pie && (
        <Typography component="figcaption" variant="body2" sx={{ color: 'text.secondary', mt: 1.5, textAlign: 'center', px: completa ? 2 : 0 }}>
          {bloque.pie}
        </Typography>
      )}
    </Box>
  )
}
