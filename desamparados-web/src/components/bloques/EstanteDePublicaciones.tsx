import type { ReactNode } from 'react'
import { Box, Typography } from '@mui/material'
import type { Publicacion } from '../../types'
import CubiertaDePublicacion from '../CubiertaDePublicacion'
import { CANTO, REPOSO, anio, mes } from '../datosDeCubierta'
import { BOTON } from '../estiloDeBoton'
import Hueso, { Lineas } from '../esqueleto/Hueso'
import { GOLD } from '../../features/inicio/estilos'
import { alfa } from '../../theme/marca'

/*
 * La Newsletter (forma A de la maqueta del 06-12-2026): el último número en
 * grande, como el libro de la portada pero quieto y sin reflejo, y los
 * anteriores en un estante de tapas. Es anual, así que en la primera página
 * el más reciente es el que se viene a buscar; las siguientes son solo estante.
 */

const DE_FRENTE = 'rotateY(0deg) rotateX(0deg)'
const CURVA = 'cubic-bezier(.2, .7, .2, 1)'

const anchoDelLibro = { xs: 'min(62vw, 260px)', md: 300, lg: 330 } as const

const rejillaDelDestacado = {
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', md: '360px minmax(0, 1fr)', lg: '440px minmax(0, 1fr)' },
  gap: { xs: 4, md: 7, lg: 11 },
  alignItems: 'center',
} as const

const rejillaDelEstante = {
  listStyle: 'none',
  m: 0,
  p: 0,
  display: 'grid',
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' },
  columnGap: { xs: 2.5, md: 5 },
  rowGap: { xs: 4, md: 6 },
} as const

const visualmenteOculto = {
  position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: 0, border: 0,
  overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap',
} as const

const cejaSx = { display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: GOLD } as const

/** «Diciembre de 2026». */
const fechaLarga = (iso: string) => {
  const nombre = mes(iso)
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} de ${anio(iso)}`
}

/** El último número: el libro a un lado y, al otro, de qué va y cómo leerlo. */
function Destacado({ publicacion }: { publicacion: Publicacion }) {
  return (
    <Box sx={rejillaDelDestacado}>
      {/* Todo lo que dice el libro ya está en el texto de al lado: para el lector
          de pantalla es decorado, y el teclado va a los botones. */}
      <Box
        component="a"
        href={publicacion.archivoUrl}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        aria-hidden="true"
        sx={{
          position: 'relative',
          display: 'flex',
          justifyContent: 'center',
          py: { xs: 1, md: 3 },
          perspective: '1400px',
          // Luz de cera detrás del libro: lo separa del fondo sin marco ni tarjeta.
          '&::before': {
            content: '""',
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: { xs: 320, md: 460, lg: 520 },
            aspectRatio: '1',
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(circle, ${alfa(GOLD, 0.13)} 0%, ${alfa(GOLD, 0.05)} 35%, ${alfa(GOLD, 0)} 65%)`,
            pointerEvents: 'none',
          },
          '@media (hover: hover)': { '&:hover .libro': { transform: DE_FRENTE } },
        }}
      >
        <Box
          className="libro"
          data-testid="portada-del-ultimo-numero"
          sx={{
            position: 'relative',
            width: anchoDelLibro,
            aspectRatio: '3 / 4',
            containerType: 'inline-size',
            transform: REPOSO,
            transition: `transform .8s ${CURVA}`,
            boxShadow: `${CANTO}, 0 50px 70px -36px rgba(0, 0, 0, 1)`,
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          }}
        >
          <CubiertaDePublicacion publicacion={publicacion} />
        </Box>
      </Box>
      <Box>
        <Typography component="p" sx={cejaSx}>Último número · {mes(publicacion.fecha)} {anio(publicacion.fecha)}</Typography>
        <Typography component="h2" sx={{ mt: 2, fontSize: { xs: 36, md: 48, lg: 60 }, fontWeight: 600, lineHeight: 1.05, textWrap: 'balance' }}>
          {publicacion.titulo}
        </Typography>
        {publicacion.descripcion && (
          <Typography sx={{ mt: 3, maxWidth: 600, fontSize: { xs: 16, md: 18 }, lineHeight: 1.7, color: 'text.secondary' }}>
            {publicacion.descripcion}
          </Typography>
        )}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 4.5, '& > a': { minHeight: 48, flex: { xs: '1 1 100%', sm: '0 0 auto' } } }}>
          {/* Descargar lo guarda; leer lo abre al lado. Sin `download`, los dos hacían lo mismo. */}
          <Box component="a" href={publicacion.archivoUrl} download sx={BOTON.claro}>
            Descargar el PDF
          </Box>
          <Box component="a" href={publicacion.archivoUrl} target="_blank" rel="noopener noreferrer" sx={BOTON.oscuro}>
            Leer en el navegador{' '}
            <Box component="span" sx={visualmenteOculto}>(nueva pestaña)</Box>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}

/** Un número del estante: la tapa y, debajo, el título y la fecha. */
function Tomo({ publicacion }: { publicacion: Publicacion }) {
  return (
    <Box
      component="a"
      href={publicacion.archivoUrl}
      target="_blank"
      rel="noopener noreferrer"
      sx={{
        display: 'block',
        textDecoration: 'none',
        color: 'text.primary',
        '& .tapa': { transform: 'translateY(0)', transition: `transform .5s ${CURVA}` },
        '@media (hover: hover)': { '&:hover .tapa': { transform: 'translateY(-6px)' }, '&:hover .titulo': { color: GOLD } },
        '@media (prefers-reduced-motion: reduce)': { '& .tapa': { transition: 'none' } },
      }}
    >
      <Box className="tapa" aria-hidden="true" sx={{ aspectRatio: '3 / 4', containerType: 'inline-size', boxShadow: '0 24px 40px -20px rgba(0, 0, 0, 1)' }}>
        <CubiertaDePublicacion publicacion={publicacion} />
      </Box>
      <Typography component="h3" className="titulo" sx={{ mt: 2, fontSize: { xs: 16, md: 18 }, fontWeight: 600, lineHeight: 1.3, transition: 'color .25s ease' }}>
        {publicacion.titulo}
      </Typography>
      <Typography component="span" sx={{ display: 'block', mt: 0.5, fontSize: 14, color: 'text.secondary' }}>
        {fechaLarga(publicacion.fecha)} · PDF{' '}
        <Box component="span" sx={visualmenteOculto}>(nueva pestaña)</Box>
      </Typography>
    </Box>
  )
}

/**
 * El listado de la Newsletter. `encabezado` es el título del bloque, que va
 * sobre el estante: el último número lleva el suyo.
 */
export default function EstanteDePublicaciones({ publicaciones, primeraPagina, encabezado }: {
  publicaciones: Publicacion[]
  primeraPagina: boolean
  encabezado: ReactNode
}) {
  const destacado = primeraPagina ? publicaciones[0] : undefined
  const resto = primeraPagina ? publicaciones.slice(1) : publicaciones
  return (
    <>
      {destacado && <Destacado publicacion={destacado} />}
      {/* Con un solo número no hay estante: ni título ni hueco. */}
      {resto.length > 0 && (
        <Box sx={{ mt: destacado ? { xs: 8, md: 11 } : 0 }}>
          {encabezado}
          <Box component="ul" sx={rejillaDelEstante}>
            {resto.map((publicacion) => (
              <Box component="li" key={publicacion.id}><Tomo publicacion={publicacion} /></Box>
            ))}
          </Box>
        </Box>
      )}
    </>
  )
}

/** La Newsletter mientras llega: el libro y su texto, y una fila del estante. */
export function EstanteEsqueleto() {
  return (
    <Box>
      <Box sx={rejillaDelDestacado}>
        <Box sx={{ display: 'flex', justifyContent: 'center', py: { xs: 1, md: 3 } }}>
          <Hueso sx={{ width: anchoDelLibro, aspectRatio: '3 / 4', borderRadius: 0 }} />
        </Box>
        <Box>
          <Lineas anchos={['220px']} linea={18} grosor={9} />
          <Box sx={{ mt: 2 }}><Lineas anchos={['70%']} linea={{ xs: 38, md: 50, lg: 63 }} grosor={{ xs: 24, md: 32, lg: 40 }} /></Box>
          <Box sx={{ mt: 3, maxWidth: 600 }}><Lineas anchos={['100%', '94%', '58%']} linea={{ xs: 27, md: 31 }} grosor={11} /></Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 4.5 }}>
            <Hueso sx={{ width: { xs: '100%', sm: 190 }, height: 48, borderRadius: 0 }} />
            <Hueso sx={{ width: { xs: '100%', sm: 230 }, height: 48, borderRadius: 0 }} />
          </Box>
        </Box>
      </Box>
      <Box sx={{ ...rejillaDelEstante, mt: { xs: 8, md: 11 } }}>
        {Array.from({ length: 5 }, (_, i) => (
          <Box key={i} sx={{ display: { xs: i > 1 ? 'none' : 'block', sm: i > 2 ? 'none' : 'block', md: i > 3 ? 'none' : 'block', lg: 'block' } }}>
            <Hueso sx={{ aspectRatio: '3 / 4', borderRadius: 0 }} />
            <Box sx={{ mt: 2 }}><Lineas anchos={['80%', '60%']} linea={{ xs: 21, md: 23 }} grosor={10} /></Box>
          </Box>
        ))}
      </Box>
    </Box>
  )
}
