import { useMemo } from 'react'
import { Box, Typography } from '@mui/material'
import ReproductorConPortada from './ReproductorConPortada'
import { partirPorVideos } from '../lib/partirPorVideos'

/**
 * Pinta el HTML ya saneado (`limpiarHtml`) cambiando cada `<figure data-video>`
 * por el reproductor con portada: el HTML guardado no lleva iframes, y así no
 * se carga nada de YouTube o Vimeo hasta que alguien pulsa el play.
 */
export default function HtmlConVideos({ html }: { html: string }) {
  const trozos = useMemo(() => partirPorVideos(html), [html])
  return (
    <>
      {trozos.map((trozo, i) => (trozo.tipo === 'html' ? (
        <div key={i} dangerouslySetInnerHTML={{ __html: trozo.html }} />
      ) : (
        <Box key={i} component="figure" sx={{ mx: 0, my: 4 }}>
          <ReproductorConPortada url={trozo.url} portada={trozo.portada} titulo={trozo.titulo} />
          {trozo.pie && (
            <Typography component="figcaption" variant="body2" sx={{ color: 'text.secondary', mt: 1.5 }}>{trozo.pie}</Typography>
          )}
        </Box>
      )))}
    </>
  )
}
