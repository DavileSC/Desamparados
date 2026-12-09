import { Box, Typography } from '@mui/material'
import { SERIF } from '../../features/inicio/estilos'
import { parrafosDe, type BloqueDetalles as Datos, type DetalleDeImagen } from '../../lib/api/contenido'
import { propsDeFoto } from '../../lib/fotoSubida'
import { useFotoQueFalla } from '../../hooks/useFotoQueFalla'
import { MARCA } from '../../theme/marca'
import { posicionDe } from '../../lib/encuadre'
import { valorDe } from './presentacion'
import DetallesUnaAUna from './DetallesUnaAUna'

/**
 * Detalle a detalle (Sagrada titular, 27-11-2026): la página se acerca a la
 * Virgen poco a poco, el rostro, la corona, el corazón, las manos, la saya,
 * cada uno con su foto a pantalla y su texto al lado. El lado de la foto
 * cambia en cada detalle para que se lea como un recorrido y no como una
 * lista; en el móvil la foto va siempre encima.
 *
 * Sale de lado a lado de la ventana, como la foto fundida: la foto toca el
 * borde y el texto respira en el otro. La foto es cuadrada, con tope de alto,
 * para que en una pantalla grande no ocupe más que la ventana.
 *
 * Con `tamano: 'compacto'` (la Sagrada titular, 09-12-2026) cada detalle es una
 * banda baja de 270 px y la lista se recoge en un ancho de lectura: caben siete
 * o más sin que la página se alargue, con las mismas columnas 5fr/7fr
 * alternadas. La foto es entonces apaisada, y por eso cada una puede llevar su
 * `encuadre`: sin él, una cara en un recorte tan bajo se cortaría por la frente.
 */
export default function BloqueDetalles({ bloque }: { bloque: Datos }) {
  // Sin título del bloque, cada detalle es una sección de la página (h2);
  // con él, va debajo (h3).
  const nivel = bloque.titulo.trim() === '' ? 'h2' : 'h3'
  const tamano = valorDe(bloque, 'tamano')
  // Una a una (ajuar de la Sagrada titular, 09-12-2026): otro componente, con su propia mecánica.
  if (tamano === 'unaAUna' && bloque.detalles.length > 0) return <DetallesUnaAUna bloque={bloque} nivel={nivel} />
  const compacto = tamano === 'compacto'
  return (
    <Box component="ol" sx={compacto
      ? { listStyle: 'none', m: 0, p: 0, display: 'flex', flexDirection: 'column', maxWidth: 1040, mx: 'auto' }
      : { listStyle: 'none', m: 0, p: 0, mx: 'calc(50% - 50vw)' }}>
      {bloque.detalles.map((detalle, i) => (
        <Detalle key={i} detalle={detalle} numero={i + 1} total={bloque.detalles.length} fotoALaDerecha={i % 2 === 1} nivel={nivel} compacto={compacto} />
      ))}
    </Box>
  )
}

interface DetalleProps {
  detalle: DetalleDeImagen
  numero: number
  total: number
  fotoALaDerecha: boolean
  nivel: 'h2' | 'h3'
  compacto: boolean
}

function Detalle({ detalle, numero, total, fotoALaDerecha, nivel, compacto }: DetalleProps) {
  // Una foto que no carga se quita y el texto se queda solo, a lo ancho.
  const { visible, alFallar } = useFotoQueFalla(detalle.foto.url)
  return (
    <Box component="li" sx={{
      display: 'grid', alignItems: 'center',
      // Bandas alternas apenas más claras: separan un detalle de otro sin filete.
      ...(compacto && { minHeight: { md: 270 }, bgcolor: numero % 2 === 1 ? 'rgba(255, 255, 255, 0.035)' : 'transparent' }),
      gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: !visible ? 'minmax(0, 1fr)' : fotoALaDerecha ? 'minmax(0, 5fr) minmax(0, 7fr)' : 'minmax(0, 7fr) minmax(0, 5fr)' },
      gridTemplateAreas: { xs: visible ? '"foto" "texto"' : '"texto"', md: !visible ? '"texto"' : fotoALaDerecha ? '"texto foto"' : '"foto texto"' },
    }}>
      {visible && (compacto ? (
        // La foto va en absoluto dentro de su recuadro: con `height: 100%` en la
        // rejilla tomaba su alto natural y se salía de la banda, encima de la
        // siguiente (09-12-2026, visto en la web real). Así la banda mide 270 px
        // o lo que pida el texto, y la foto se recorta a ella.
        <Box sx={{ gridArea: 'foto', alignSelf: 'stretch', position: 'relative', overflow: 'hidden', minHeight: { xs: 220, md: 270 } }}>
          <Box component="img" {...propsDeFoto(detalle.foto.url, '(min-width: 900px) 620px, 100vw', alFallar)} alt={detalle.foto.alt} loading="lazy" decoding="async"
            sx={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', objectFit: 'cover', objectPosition: posicionDe(detalle.encuadre) }} />
        </Box>
      ) : (
        <Box component="img" {...propsDeFoto(detalle.foto.url, '(min-width: 900px) 60vw, 100vw', alFallar)} alt={detalle.foto.alt} loading="lazy" decoding="async"
          sx={{ gridArea: 'foto', display: 'block', width: '100%', objectFit: 'cover', objectPosition: posicionDe(detalle.encuadre), aspectRatio: '1 / 1', maxHeight: { md: '86vh' } }} />
      ))}
      <Box sx={{
        gridArea: 'texto', minWidth: 0, maxWidth: compacto ? 520 : 560,
        ...(compacto
          ? { px: { xs: 2.5, sm: 4, md: 7 }, pt: { xs: 3, md: 0 }, pb: { xs: 4, md: 0 } }
          : { px: { xs: 2.5, sm: 4, md: 6, lg: 10 }, pt: { xs: 3.5, md: 6 }, pb: 6 }),
      }}>
        <Typography component="p" sx={{ m: 0, fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'text.secondary' }}>
          <Box component="span" sx={{ color: MARCA.acento, fontWeight: 600 }}>Detalle {numero}</Box> de {total}
        </Typography>
        <Typography component={nivel} sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: compacto ? { xs: 26, md: 28 } : { xs: 30, md: 40 }, lineHeight: 1.1, mt: compacto ? 1 : 1.5, mb: compacto ? 1 : 1.5 }}>
          {detalle.titulo}
        </Typography>
        {parrafosDe(detalle.texto).map((parrafo, j) => (
          <Typography key={j} sx={{ color: 'text.secondary', fontSize: compacto ? { xs: 16, md: 15 } : { xs: 16, md: 17 }, lineHeight: compacto ? 1.6 : 1.7, mb: 1.5, '&:last-of-type': { mb: 0 } }}>{parrafo}</Typography>
        ))}
      </Box>
    </Box>
  )
}
