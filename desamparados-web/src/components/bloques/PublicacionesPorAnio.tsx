import { Box, Typography } from '@mui/material'
import type { Publicacion } from '../../types'
import CubiertaDePublicacion from '../CubiertaDePublicacion'
import { anio } from '../datosDeCubierta'
import { BOTON } from '../estiloDeBoton'
import Hueso, { Lineas } from '../esqueleto/Hueso'
import { GOLD } from '../../features/inicio/estilos'
import { CORMORANT } from '../../features/actualidad/agenda/letraAlmanaque'

/*
 * El Dossier de prensa (forma B de la maqueta del 06-12-2026): un dossier por
 * fila, con el año grande delante, como el lomo de un archivo. El más reciente
 * de la primera página va más grande y con el año en oro; los demás, iguales.
 */

const RAYA = '1px solid rgba(255, 255, 255, 0.14)'

const visualmenteOculto = {
  position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: 0, border: 0,
  overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap',
} as const

// En el móvil (<600 px), todo en una columna: el año, la tapa y el texto
// debajo a todo el ancho (la tapa de 120 px al lado dejaba el texto en una
// tira estrecha y un hueco bajo ella). De 600 a 899 px, la tapa al lado del
// texto; desde tableta, las tres columnas de la maqueta.
const fila = (grande: boolean) => ({
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: `${grande ? 120 : 88}px minmax(0, 1fr)`, md: `160px ${grande ? 180 : 130}px minmax(0, 1fr)`, lg: `220px ${grande ? 200 : 140}px minmax(0, 1fr)` },
  columnGap: { xs: 2.5, md: 5, lg: 7 },
  rowGap: 1.5,
  // En el móvil el texto es más alto que la tapa: arriba los dos, que se lean a la par.
  alignItems: { xs: 'start', md: 'center' },
  py: grande ? { xs: 4, md: 6 } : { xs: 3, md: 4.5 },
})

// La tapa, en el móvil, a un ancho de lectura y sin pasar del contenido.
const tapaSx = (grande: boolean) => ({
  width: { xs: '100%', sm: 'auto' }, maxWidth: { xs: grande ? 240 : 180, sm: 'none' }, justifySelf: { xs: 'start', sm: 'stretch' },
}) as const

const anioSx = (grande: boolean) => ({
  gridColumn: { xs: '1 / -1', md: 'auto' },
  fontFamily: CORMORANT,
  fontWeight: 500,
  lineHeight: 0.9,
  fontSize: grande ? { xs: 64, md: 104, lg: 132 } : { xs: 48, md: 80, lg: 96 },
  color: grande ? GOLD : 'rgba(255, 255, 255, 0.55)',
})

function Fila({ publicacion, grande, conAnio }: { publicacion: Publicacion; grande: boolean; conAnio: boolean }) {
  return (
    <Box component="li" sx={fila(grande)}>
      {/* Dos dossieres del mismo año: el año solo en el primero, como en un índice.
          En el móvil la casilla vacía no ocupa nada. */}
      <Box aria-hidden="true" data-testid="anio-de-fila" sx={{ ...anioSx(grande), display: conAnio ? 'block' : { xs: 'none', md: 'block' } }}>
        {conAnio ? anio(publicacion.fecha) : ''}
      </Box>
      <Box
        component="a"
        href={publicacion.archivoUrl}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        aria-hidden="true"
        sx={{ ...tapaSx(grande), display: 'block', aspectRatio: '3 / 4', containerType: 'inline-size', boxShadow: grande ? '0 30px 50px -24px rgba(0, 0, 0, 1)' : 'none' }}
      >
        <CubiertaDePublicacion publicacion={publicacion} />
      </Box>
      <Box>
        {grande && (
          <Typography component="p" sx={{ mb: 1.25, fontSize: 12, fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: GOLD }}>
            Último dossier
          </Typography>
        )}
        <Typography component="h3" sx={{ fontSize: grande ? { xs: 26, md: 36, lg: 40 } : { xs: 20, md: 26, lg: 28 }, fontWeight: 600, lineHeight: 1.15 }}>
          {publicacion.titulo}
        </Typography>
        {publicacion.descripcion && (
          <Typography sx={{ mt: grande ? 2 : 1.25, maxWidth: 640, fontSize: { xs: 15, md: grande ? 17 : 16 }, lineHeight: 1.65, color: 'text.secondary' }}>
            {publicacion.descripcion}
          </Typography>
        )}
        {grande ? (
          <Box component="a" href={publicacion.archivoUrl} target="_blank" rel="noopener noreferrer" sx={{ ...BOTON.claro, mt: 3, minHeight: 48 }}>
            Descargar el PDF{' '}
            <Box component="span" sx={visualmenteOculto}>de {publicacion.titulo} (nueva pestaña)</Box>
          </Box>
        ) : (
          <Box
            component="a"
            href={publicacion.archivoUrl}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, mt: 0.5, fontSize: 15, fontWeight: 600, color: GOLD, textDecoration: 'none', '&:hover': { textDecoration: 'underline', textUnderlineOffset: '4px' } }}
          >
            Descargar el PDF{' '}
            <Box component="span" sx={visualmenteOculto}>de {publicacion.titulo} (nueva pestaña)</Box>
          </Box>
        )}
      </Box>
    </Box>
  )
}

export default function PublicacionesPorAnio({ publicaciones, primeraPagina }: { publicaciones: Publicacion[]; primeraPagina: boolean }) {
  return (
    // La raya va entre filas: la primera queda justo bajo el título del bloque,
    // que ya lleva la suya, y con otra encima salían dos seguidas.
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, borderBottom: RAYA, '& > li + li': { borderTop: RAYA } }}>
      {publicaciones.map((publicacion, i) => (
        <Fila
          key={publicacion.id}
          publicacion={publicacion}
          grande={primeraPagina && i === 0}
          conAnio={i === 0 || anio(publicaciones[i - 1].fecha) !== anio(publicacion.fecha)}
        />
      ))}
    </Box>
  )
}

/** El Dossier mientras llega: la fila grande y dos de las otras. */
export function PorAnioEsqueleto() {
  return (
    <Box sx={{ '& > div + div': { borderTop: RAYA } }}>
      {[true, false, false].map((grande, i) => (
        <Box key={i} sx={fila(grande)}>
          <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}>
            <Hueso sx={{ width: grande ? { xs: 130, md: 150, lg: 190 } : { xs: 100, md: 115, lg: 140 }, height: grande ? { xs: 50, md: 80, lg: 100 } : { xs: 38, md: 62, lg: 74 }, borderRadius: 0 }} />
          </Box>
          <Hueso sx={{ ...tapaSx(grande), aspectRatio: '3 / 4', borderRadius: 0 }} />
          <Box>
            {grande && <Box sx={{ mb: 1.25 }}><Lineas anchos={['130px']} linea={18} grosor={9} /></Box>}
            <Lineas anchos={['60%']} linea={grande ? { xs: 30, md: 41, lg: 46 } : { xs: 23, md: 30, lg: 32 }} grosor={grande ? 26 : 18} />
            <Box sx={{ mt: grande ? 2 : 1.25, maxWidth: 640 }}><Lineas anchos={['100%', '55%']} linea={27} grosor={10} /></Box>
            {grande ? <Hueso sx={{ mt: 3, width: 190, height: 48, borderRadius: 0 }} /> : <Box sx={{ mt: 0.5 }}><Lineas anchos={['130px']} linea={44} grosor={10} /></Box>}
          </Box>
        </Box>
      ))}
    </Box>
  )
}
