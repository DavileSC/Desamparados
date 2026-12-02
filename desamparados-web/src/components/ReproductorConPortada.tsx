import { useState } from 'react'
import { Box, ButtonBase } from '@mui/material'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import { esVideoPropio } from '../lib/videoPropio'
import { MARCA, alfa } from '../theme/marca'

interface Props {
  /** YouTube o Vimeo ya en su forma sin cookies, o un MP4 subido desde el CMS. */
  url: string
  /** La foto que se ve hasta el play; sin ella, el marco negro con el botón. */
  portada: string
  /** Qué vídeo es: nombra el botón, el iframe y el reproductor. */
  titulo: string
  redondeado?: boolean
}

/**
 * Un vídeo a 16:9 que no carga nada hasta que se pulsa el play.
 *
 * Incrustar YouTube de entrada deja cookies de terceros y avisa de cada visita
 * sin que nadie haya pedido ver nada; con un clip nuestro, la mayoría de las
 * visitas no le dan y se ahorra la descarga. Lo usan el bloque de vídeo de las
 * páginas y los vídeos metidos en el texto de una noticia.
 */
export default function ReproductorConPortada({ url, portada, titulo, redondeado = true }: Props) {
  const [reproduciendo, setReproduciendo] = useState(false)
  const separador = url.includes('?') ? '&' : '?'

  return (
    <Box sx={{ position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: redondeado ? 2 : 0, backgroundColor: '#000' }}>
      {reproduciendo && esVideoPropio(url) ? (
        <Box component="video" src={url} poster={portada || undefined} aria-label={titulo}
          controls autoPlay playsInline preload="auto"
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', bgcolor: '#000' }} />
      ) : reproduciendo ? (
        <Box component="iframe" src={`${url}${separador}autoplay=1`} title={titulo}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
      ) : (
        <ButtonBase onClick={() => setReproduciendo(true)} aria-label={`Ver el vídeo: ${titulo}`}
          sx={{ position: 'absolute', inset: 0, '&.Mui-focusVisible': { outline: `3px solid ${MARCA.acento}`, outlineOffset: -3 } }}>
          {portada && (
            <Box component="img" src={portada} alt="" loading="lazy" decoding="async"
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          )}
          <Box aria-hidden sx={{
            position: 'relative', display: 'grid', placeItems: 'center', width: { xs: 64, md: 84 }, height: { xs: 64, md: 84 },
            borderRadius: '50%', backgroundColor: alfa(MARCA.principal, 0.88), color: '#fff', boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
          }}>
            <PlayArrowRoundedIcon sx={{ fontSize: { xs: 38, md: 50 } }} />
          </Box>
        </ButtonBase>
      )}
    </Box>
  )
}
