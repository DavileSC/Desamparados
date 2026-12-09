import { Box, Typography } from '@mui/material'
import { SERIF, PAPEL, GOLD } from '../../features/inicio/estilos'
import { anchoMaximo, valorDe } from './presentacion'
import type { BloqueCalendarioDePared as Datos, MesDeCalendario } from '../../lib/api/contenido'
import { propsDeFoto } from '../../lib/fotoSubida'
import { useFotoQueFalla } from '../../hooks/useFotoQueFalla'
import { MARCA, alfa } from '../../theme/marca'
import CalendarioUnMes from './CalendarioUnMes'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Casilla de un mes corriente: un punto más clara que el fondo «vino». */
const CASILLA = '#22161a'
const TINTA_CREMA = '#2a1418'

/**
 * El año del Grupo como un calendario colgado en la sacristía: doce casillas
 * cuadradas y redondeadas, de enero a diciembre, con lo que pasa en cada mes.
 * Los meses grandes van en granate y con foto; uno puede ir en crema, como una
 * nota; los que no tienen nada, tenues. Cuatro por fila en escritorio, dos en
 * el móvil, a todo el ancho de la columna, como su título.
 *
 * Es una lista ordenada: el lector de pantalla oye los doce meses en orden.
 */
export default function BloqueCalendarioDePared({ bloque }: { bloque: Datos }) {
  if (valorDe(bloque, 'disposicion') === 'unMes') return <CalendarioUnMes bloque={bloque} />
  if (valorDe(bloque, 'disposicion') === 'dosLados') return <DosLados bloque={bloque} />
  return (
    <Box component="ol" sx={{
      listStyle: 'none', m: 0, p: 0, maxWidth: anchoMaximo(bloque, 'none'), mx: 'auto',
      display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 1.75 },
    }}>
      {bloque.meses.map((mes, i) => <Mes key={i} mes={mes} numero={i + 1} />)}
    </Box>
  )
}

function Mes({ mes, numero }: { mes: MesDeCalendario; numero: number }) {
  const { visible: conFoto, alFallar } = useFotoQueFalla(mes.foto)
  const crema = mes.tono === 'crema'
  const tenue = mes.titulo.trim() === ''
  const tinta = crema ? TINTA_CREMA : '#fff'
  return (
    <Box component="li" sx={{
      position: 'relative', overflow: 'hidden', isolation: 'isolate',
      aspectRatio: { md: '1' }, minHeight: { xs: 168, sm: 200 },
      borderRadius: { xs: '16px', md: '22px' }, p: { xs: 2, md: 2.75 },
      display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
      backgroundColor: crema ? PAPEL : mes.tono === 'destacado' ? MARCA.principal : CASILLA,
      color: tinta,
    }}>
      {conFoto && (
        <>
          <Box component="img" {...propsDeFoto(mes.foto, '(min-width: 900px) 300px, 50vw', alFallar)} alt={mes.fotoAlt} loading="lazy" decoding="async"
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: -2 }} />
          {/* El velo, más denso abajo, donde va el texto; granate en los meses destacados. */}
          <Box aria-hidden sx={{
            position: 'absolute', inset: 0, zIndex: -1,
            background: mes.tono === 'destacado'
              ? 'linear-gradient(to top, rgba(92,20,29,.96), rgba(92,20,29,.25) 75%)'
              : 'linear-gradient(to top, rgba(20,13,15,.95), rgba(20,13,15,.15) 70%)',
          }} />
        </>
      )}
      <Typography component="span" aria-hidden sx={{
        fontSize: 12, letterSpacing: '0.16em',
        color: crema ? 'rgba(42,20,24,.5)' : conFoto ? '#fff' : 'rgba(255,255,255,.5)',
        textShadow: conFoto ? '0 1px 8px rgba(0,0,0,.8)' : undefined,
      }}>
        {String(numero).padStart(2, '0')}
      </Typography>
      <Box>
        <Typography component="h3" sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: { xs: 26, md: 34 }, lineHeight: 1, mb: 0.75 }}>
          {MESES[numero - 1]}
        </Typography>
        {!tenue && (
          <Typography component="p" sx={{ fontFamily: SERIF, fontSize: { xs: 17, md: 21 }, lineHeight: 1.15, fontWeight: 600 }}>{mes.titulo}</Typography>
        )}
        {mes.texto && (
          <Typography component="p" sx={{ fontSize: 13, lineHeight: 1.4, mt: 0.25, color: crema ? '#6a4a48' : tenue ? 'rgba(255,255,255,.45)' : '#dccbc5' }}>
            {mes.texto}
          </Typography>
        )}
      </Box>
    </Box>
  )
}

/**
 * El año en dos columnas: de enero a junio a la izquierda y de julio a
 * diciembre a la derecha, separadas por un hilo dorado. Cada mes es una fila
 * con su foto a un lado y el texto al otro; en la columna derecha va todo
 * al revés (texto a la izquierda, foto a la derecha) para que las fotos
 * queden en los bordes. Sin número de mes y sin fondo granate: casillas
 * neutras, y el título en oro en los meses destacados.
 *
 * En el móvil, una sola columna: primero la mitad de enero a junio y luego la
 * otra, con la foto siempre a la izquierda (el espejo solo cabe con ancho).
 * Dos listas, no una: cada mitad es una lista de seis para el lector de
 * pantalla, y así la columna se corta donde toca sin posicionar nada a mano.
 */
function DosLados({ bloque }: { bloque: Datos }) {
  return (
    <Box sx={{
      maxWidth: anchoMaximo(bloque, 1120), mx: 'auto', position: 'relative',
      display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, columnGap: { md: 6 }, rowGap: { xs: 1.75, md: 0 },
    }}>
      <Box aria-hidden sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', left: '50%', top: 0, bottom: 0, width: '1px', bgcolor: alfa(MARCA.acento, 0.3) }} />
      <Mitad etiqueta="De enero a junio" meses={bloque.meses.slice(0, 6)} primero={0} espejo={false} />
      <Mitad etiqueta="De julio a diciembre" meses={bloque.meses.slice(6)} primero={6} espejo />
    </Box>
  )
}

function Mitad({ etiqueta, meses, primero, espejo }: { etiqueta: string; meses: MesDeCalendario[]; primero: number; espejo: boolean }) {
  return (
    <Box component="ol" aria-label={etiqueta} sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexDirection: 'column', gap: { xs: 1.25, md: 1.75 } }}>
      {meses.map((mes, i) => <FilaDeMes key={primero + i} mes={mes} nombre={MESES[primero + i]} espejo={espejo} />)}
    </Box>
  )
}

function FilaDeMes({ mes, nombre, espejo }: { mes: MesDeCalendario; nombre: string; espejo: boolean }) {
  const { visible: conFoto, alFallar } = useFotoQueFalla(mes.foto)
  // Sin título propio, la línea de texto hace de título (como en la maqueta:
  // «Verano», «Adviento»), y no queda una línea suelta debajo.
  const titulo = mes.titulo.trim() !== '' ? mes.titulo : mes.texto
  const detalle = mes.titulo.trim() !== '' ? mes.texto : ''
  return (
    <Box component="li" sx={{
      display: 'flex', flexDirection: { xs: 'row', md: espejo ? 'row-reverse' : 'row' }, bgcolor: '#1a181b', overflow: 'hidden',
      minHeight: { xs: 112, md: 180 },
    }}>
      {conFoto && (
        <Box sx={{ position: 'relative', flex: 'none', width: { xs: 112, md: 180 } }}>
          <Box component="img" {...propsDeFoto(mes.foto, '(min-width: 900px) 180px, 112px', alFallar)} alt={mes.fotoAlt} loading="lazy" decoding="async"
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: { xs: 'left', md: espejo ? 'right' : 'left' }, px: { xs: 2, md: 3.25 }, py: { xs: 1.75, md: 2.75 } }}>
        <Typography component="h3" sx={{ fontSize: 12.5, fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: GOLD }}>
          {nombre}
        </Typography>
        {titulo !== '' && (
          <Typography component="p" sx={{ fontSize: { xs: 19, md: 24 }, fontWeight: 500, lineHeight: 1.2, mt: 1, color: mes.tono === 'destacado' ? GOLD : '#fff' }}>
            {titulo}
          </Typography>
        )}
        {detalle !== '' && (
          <Typography component="p" sx={{ fontSize: { xs: 14, md: 15 }, lineHeight: 1.55, mt: 0.75, color: 'rgba(255,255,255,.75)' }}>{detalle}</Typography>
        )}
      </Box>
    </Box>
  )
}
