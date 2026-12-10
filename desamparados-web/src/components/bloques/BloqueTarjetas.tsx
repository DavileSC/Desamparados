import { useEffect, useRef, useState, type RefObject } from 'react'
import { Box, Grid, Typography, useTheme } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import PhotoOutlinedIcon from '@mui/icons-material/PhotoOutlined'
import { Link } from 'react-router-dom'
import TarjetaCristal from '../TarjetaCristal'
import { GOLD, GRANATE, PAPEL, SERIF } from '../../features/inicio/estilos'
import { ICONOS } from './iconos'
import { anchoMaximo, valorDe } from './presentacion'
import type { BloqueTarjetas as Datos, TarjetaEnlace } from '../../lib/api/contenido'
import { useEnlaceVivo } from '../../hooks/useEnlaceVivo'
import { propsDeFoto } from '../../lib/fotoSubida'
import FotoAcercada from './FotoAcercada'
import { useFotoQueFalla } from '../../hooks/useFotoQueFalla'
import { MARCA, alfa } from '../../theme/marca'

type Estilo = 'cristal' | 'papel' | 'contorno' | 'granate' | 'numeradas' | 'filetes' | 'indice' | 'redondeadas' | 'historias' | 'piezas'

/**
 * Cuántas columnas ocupa cada tarjeta. En `auto` (el de siempre) depende de
 * cuántas haya: una va sola y ancha, dos y cuatro se reparten a pares y lo
 * demás va de tres en tres. Con un número, ese en escritorio.
 */
function columnas(cuantas: number, eleccion: string) {
  if (eleccion === '2') return { xs: 12, sm: 6 }
  if (eleccion === '3') return { xs: 12, sm: 6, md: 4 }
  if (eleccion === '4') return { xs: 12, sm: 6, md: 3 }
  if (cuantas === 1) return { xs: 12 }
  if (cuantas === 2 || cuantas === 4) return { xs: 12, md: 6 }
  return { xs: 12, md: 6, lg: 4 }
}

/** El recuadro de cada estilo. `cristal` es el de siempre. */
const FONDOS: Record<Exclude<Estilo, 'cristal' | 'numeradas' | 'filetes' | 'indice' | 'historias' | 'piezas'>, object> = {
  // Sin bordes (26-09-2026): cada estilo se distingue por su fondo. `contorno`
  // conserva el nombre guardado en las páginas, pero ya es un recuadro sobrio.
  papel: { backgroundColor: PAPEL, color: '#1b1c1a', borderRadius: '8px' },
  contorno: { backgroundColor: 'rgba(255, 255, 255, 0.035)', borderRadius: '8px' },
  granate: { backgroundColor: GRANATE, color: '#fff', borderRadius: '8px' },
  // Redondeadas (Vida, 27-11-2026): la más cercana, con esquinas grandes y la
  // etiqueta en una píldora dorada; un punto más clara que el fondo «vino».
  redondeadas: { backgroundColor: '#22161a', borderRadius: '28px' },
}

/**
 * Una rejilla de tarjetas, cada una con su título, su texto y, si se quiere,
 * una foto arriba o un icono, y un enlace. Con pocas y en `auto`, la rejilla
 * se estrecha a lo que mide una foto (1000 px): a todo el ancho, dos tarjetas
 * quedaban mucho más anchas que el texto de encima.
 */
export default function BloqueTarjetas({ bloque }: { bloque: Datos }) {
  const cuantas = bloque.tarjetas.length
  const eleccion = valorDe(bloque, 'columnas')
  const estrecha = eleccion === 'auto' && cuantas <= 2
  const estilo = valorDe(bloque, 'estilo') as Estilo
  const horizontal = valorDe(bloque, 'orientacion') === 'horizontal'
  const centrada = valorDe(bloque, 'alineacion') === 'centro'
  // Con la foto «al pulsar», solo una tarjeta enseña la suya a la vez. Los
  // hooks van antes de los `return` de los otros estilos, que no la usan.
  const alPulsar = valorDe(bloque, 'foto') === 'alPulsar'
  const [abierta, setAbierta] = useState<number | null>(null)
  // A qué tarjeta se le devuelve el foco al cerrar. Es una ref y no un estado
  // para que, si se cierra una porque se abre otra, no le robe el foco a la nueva.
  const volverA = useRef<number | null>(null)
  useEffect(() => {
    if (abierta === null) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      volverA.current = abierta
      setAbierta(null)
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abierta])
  if (estilo === 'numeradas') return <Numeradas bloque={bloque} />
  if (estilo === 'filetes') return <ConFilete bloque={bloque} />
  if (estilo === 'indice') return <Indice bloque={bloque} />
  if (estilo === 'historias') return <Historias bloque={bloque} />
  if (estilo === 'piezas') return <Piezas bloque={bloque} />
  return (
    // La última fila, si no se llena, va centrada y no pegada a la izquierda.
    <Grid container spacing={3} sx={{ justifyContent: 'center', maxWidth: anchoMaximo(bloque, estrecha ? '1000px' : 'none'), mx: 'auto' }}>
      {bloque.tarjetas.map((tarjeta, indice) => (
        // La clave es posicional porque una tarjeta no tiene identificador
        // propio y el enlace dejó de servir: ahora es opcional, así que dos
        // tarjetas informativas compartirían la cadena vacía.
        <Grid key={indice} size={columnas(cuantas, eleccion)}>
          <Tarjeta
            tarjeta={tarjeta} estilo={estilo} horizontal={horizontal} centrada={centrada}
            alPulsar={alPulsar} indice={indice} abierta={abierta === indice} volverA={volverA}
            alAbrir={() => setAbierta(indice)}
            alCerrar={() => { volverA.current = indice; setAbierta(null) }}
          />
        </Grid>
      ))}
    </Grid>
  )
}

/**
 * La foto de una tarjeta recortada a cubrir su marco. Sin encuadre guardado es
 * la `<img>` de siempre, recortada por el centro; con él, `FotoAcercada` lleva
 * el punto elegido al centro (y lo acerca) sin dejar hueco. `sx` es el del
 * marco: tamaño, proporción y posición, no el `objectFit`.
 */
function FotoDeTarjeta({ tarjeta, sizes, alFallar, sx }: {
  tarjeta: TarjetaEnlace; sizes: string; alFallar: () => void; sx: object
}) {
  const foto = tarjeta.foto ?? ''
  const alt = tarjeta.fotoAlt ?? ''
  if (!tarjeta.encuadre) {
    return <Box component="img" {...propsDeFoto(foto, sizes, alFallar)} alt={alt} loading="lazy" decoding="async" sx={{ ...sx, objectFit: 'cover' }} />
  }
  return (
    <Box sx={sx}>
      <FotoAcercada url={foto} alt={alt} sizes={sizes} alFallar={alFallar} cubrir
        x={tarjeta.encuadre.x} y={tarjeta.encuadre.y} acercar={tarjeta.encuadre.acercar} />
    </Box>
  )
}

/**
 * Sin enlace, la tarjeta es informativa: ni `<a>`, ni cursor de mano, ni
 * realce al pasar por encima. Un recuadro que se ilumina y no lleva a ninguna
 * parte es una promesa que no se cumple, y además aparecería en la lista de
 * enlaces de quien navega con lector de pantalla.
 *
 * Con la foto «al pulsar» (`alPulsar`) y una foto que carga, la tarjeta se
 * pinta en `TarjetaAlPulsar`: la foto no va arriba sino escondida, y sale en el
 * mismo recuadro al pulsarlo. Sin foto, o si falla, es la tarjeta de siempre.
 */
function Tarjeta({ tarjeta, estilo, horizontal: horizontalElegida, centrada, alPulsar, indice, abierta, volverA, alAbrir, alCerrar }: {
  tarjeta: TarjetaEnlace; estilo: Exclude<Estilo, 'numeradas' | 'filetes' | 'indice' | 'historias' | 'piezas'>; horizontal: boolean; centrada: boolean
  alPulsar: boolean; indice: number; abierta: boolean; volverA: RefObject<number | null>; alAbrir: () => void; alCerrar: () => void
}) {
  const enlaceVivo = useEnlaceVivo()
  const icono = tarjeta.icono ? ICONOS[tarjeta.icono] : null
  const foto = tarjeta.foto ?? ''
  // Si la foto no carga, la tarjeta se queda con su icono (o sin nada), no con el icono roto.
  const { visible: fotoCarga, alFallar } = useFotoQueFalla(foto)
  const oscura = estilo === 'granate'
  // Al pulsar, la foto no va arriba ni de lado: ocupa el recuadro entero.
  const alPulsarConFoto = alPulsar && fotoCarga
  const visible = fotoCarga && !alPulsar
  const horizontal = horizontalElegida && !alPulsar
  const enlace = tarjeta.enlace && enlaceVivo(tarjeta.enlace) ? tarjeta.enlace : ''

  if (alPulsarConFoto) {
    return (
      <TarjetaAlPulsar
        tarjeta={tarjeta} estilo={estilo} centrada={centrada} enlace={enlace} icono={icono}
        indice={indice} abierta={abierta} volverA={volverA} alAbrir={alAbrir} alCerrar={alCerrar} alFallar={alFallar}
      />
    )
  }

  const media = visible
    ? (
      <FotoDeTarjeta tarjeta={tarjeta} sizes="(min-width: 900px) 400px, 100vw" alFallar={alFallar}
        sx={horizontal
          ? { width: { xs: '100%', sm: '38%' }, aspectRatio: { xs: '16 / 9', sm: 'auto' }, flexShrink: 0, alignSelf: 'stretch' }
          : { width: '100%', aspectRatio: '16 / 10', display: 'block' }} />
    )
    : icono && (
      <Box aria-hidden sx={{
        display: 'inline-grid', placeItems: 'center', width: 52, height: 52, borderRadius: '50%', flexShrink: 0,
        mb: horizontal ? 0 : 2, mx: centrada && !horizontal ? 'auto' : 0,
        color: oscura ? GOLD : 'secondary.main', backgroundColor: oscura ? 'rgba(255,255,255,0.08)' : alfa(MARCA.acento, 0.1),
      }}>
        <icono.Icono />
      </Box>
    )

  const textos = (
    <Box sx={{ p: visible ? { xs: 3, md: 3.5 } : 0, textAlign: centrada ? 'center' : 'left', minWidth: 0 }}>
      <Etiqueta tarjeta={tarjeta} sx={estilo === 'redondeadas' ? PILDORA : { color: oscura ? GOLD : estilo === 'papel' ? GRANATE : MARCA.acentoApagado }} />
      <Typography variant="h6" component="h3" sx={{ mb: 1, color: oscura ? '#fff' : estilo === 'papel' ? '#1b1c1a' : 'text.primary' }}>{tarjeta.titulo}</Typography>
      <Typography variant="body2" sx={{ color: oscura ? 'rgba(255,255,255,0.8)' : estilo === 'papel' ? '#4a454a' : 'text.secondary', lineHeight: 1.6 }}>{tarjeta.descripcion}</Typography>
    </Box>
  )

  const contenido = (
    <Box sx={{
      display: 'flex', height: '100%',
      flexDirection: horizontal ? { xs: 'column', sm: 'row' } : 'column',
      alignItems: horizontal && !visible ? 'flex-start' : 'stretch', gap: horizontal && !visible ? 2.5 : 0,
    }}>
      {media}
      {textos}
    </Box>
  )

  // Con foto, la foto llega al borde de la tarjeta: sin relleno fuera, con relleno en los textos.
  const relleno = visible ? { p: 0, overflow: 'hidden' } : { p: 4 }
  const recuadro = (realce: boolean) => estilo === 'cristal'
    ? (
      <TarjetaCristal sx={{ ...relleno, height: '100%', ...(realce && { '&:hover': { transform: 'translateY(-4px)' } }) }}>
        {contenido}
      </TarjetaCristal>
    )
    : (
      <Box sx={{ ...FONDOS[estilo], ...relleno, height: '100%', transition: 'all 0.3s ease', ...(realce && { '&:hover': { transform: 'translateY(-4px)' } }) }}>
        {contenido}
      </Box>
    )

  // Un enlace guardado antes de que el CMS solo dejara elegir páginas que
  // existen puede llevar a ninguna parte: mejor una tarjeta informativa que
  // una que promete y acaba en «página no encontrada».
  if (!enlace) return recuadro(false)

  return (
    <Box component={Link} to={enlace} sx={{ display: 'block', height: '100%', textDecoration: 'none', color: 'inherit' }}>
      {recuadro(true)}
    </Box>
  )
}

/** Lo que dura el cambio entre el texto y la foto. */
const CAMBIO = '.25s ease'
const SIN_MOVIMIENTO = { '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }

/**
 * La tarjeta con la foto escondida (Pasionistas, 09-12-2026). Son dos capas en
 * el mismo recuadro: la cara con el texto y, encima, la foto a sangre con la
 * etiqueta y el título sobre un degradado y una X. El recuadro lo manda la
 * cara (la foto va en absoluto), así que abrir y cerrar no mueve la rejilla.
 * Solo se animan `opacity` y `transform`.
 *
 * El botón que abre cubre la cara entera pero es hermano del texto, no su
 * padre: un `<button>` convierte lo de dentro en texto plano y el título dejaría
 * de ser un encabezado. Por eso, si la tarjeta tiene enlace, es el título el
 * que lo lleva (por encima del botón) y el resto de la tarjeta abre la foto.
 *
 * La capa que no se ve va `inert`: ni el foco ni el lector de pantalla entran
 * en lo que está tapado.
 */
function TarjetaAlPulsar({ tarjeta, estilo, centrada, enlace, icono, indice, abierta, volverA, alAbrir, alCerrar, alFallar }: {
  tarjeta: TarjetaEnlace; estilo: Exclude<Estilo, 'numeradas' | 'filetes' | 'indice' | 'historias' | 'piezas'>; centrada: boolean
  enlace: string; icono: (typeof ICONOS)[keyof typeof ICONOS] | null; indice: number; abierta: boolean; volverA: RefObject<number | null>
  alAbrir: () => void; alCerrar: () => void; alFallar: () => void
}) {
  const oscura = estilo === 'granate'
  const boton = useRef<HTMLButtonElement>(null)
  const cerrar = useRef<HTMLButtonElement>(null)

  // Al abrir, el foco pasa a la X; al cerrarla (con ella o con Escape), vuelve
  // a la tarjeta. Si se cierra porque se abre otra, `volverA` no apunta aquí.
  useEffect(() => {
    if (abierta) cerrar.current?.focus()
    else if (volverA.current === indice) {
      boton.current?.focus()
      volverA.current = null
    }
  }, [abierta, indice, volverA])

  const tinta = oscura ? GOLD : estilo === 'papel' ? GRANATE : MARCA.acentoApagado
  const titulo = enlace
    ? <Box component={Link} to={enlace} sx={{ position: 'relative', zIndex: 2, color: 'inherit', textDecoration: 'none', '&:hover, &:focus-visible': { textDecoration: 'underline' } }}>{tarjeta.titulo}</Box>
    : tarjeta.titulo

  const cara = (
    <Box inert={abierta} sx={{
      position: 'relative', display: 'flex', flexDirection: 'column', height: '100%', minHeight: 320, p: 4,
      opacity: abierta ? 0 : 1, transition: `opacity ${CAMBIO}`, ...SIN_MOVIMIENTO,
    }}>
      {icono && (
        <Box aria-hidden sx={{
          display: 'inline-grid', placeItems: 'center', width: 52, height: 52, borderRadius: '50%', flexShrink: 0, mb: 2, mx: centrada ? 'auto' : 0,
          color: oscura ? GOLD : 'secondary.main', backgroundColor: oscura ? 'rgba(255,255,255,0.08)' : alfa(MARCA.acento, 0.1),
        }}>
          <icono.Icono />
        </Box>
      )}
      <Box sx={{ textAlign: centrada ? 'center' : 'left', minWidth: 0 }}>
        <Etiqueta tarjeta={tarjeta} sx={estilo === 'redondeadas' ? PILDORA : { color: tinta }} />
        <Typography variant="h6" component="h3" sx={{ mb: 1, color: oscura ? '#fff' : estilo === 'papel' ? '#1b1c1a' : 'text.primary' }}>{titulo}</Typography>
        <Typography variant="body2" sx={{ color: oscura ? 'rgba(255,255,255,0.8)' : estilo === 'papel' ? '#4a454a' : 'text.secondary', lineHeight: 1.6 }}>{tarjeta.descripcion}</Typography>
      </Box>
      <Box aria-hidden sx={{ mt: 'auto', pt: 2.5, display: 'flex', alignItems: 'center', gap: 1, fontSize: 13, fontWeight: 600, color: tinta, justifyContent: centrada ? 'center' : 'flex-start' }}>
        <PhotoOutlinedIcon sx={{ fontSize: 18 }} />
        Ver su foto
      </Box>
      <Box component="button" type="button" ref={boton} onClick={alAbrir} aria-expanded={abierta} aria-label={`Ver la foto de ${tarjeta.titulo}`} sx={{
        position: 'absolute', inset: 0, zIndex: 1, m: 0, p: 0, border: 0, background: 'none', cursor: 'pointer', borderRadius: 'inherit',
        '&:focus-visible': { outline: `2px solid ${MARCA.acento}`, outlineOffset: -4 },
      }} />
    </Box>
  )

  const capaDeFoto = (
    <Box inert={!abierta} sx={{
      position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: '#2a2326', color: '#fff',
      opacity: abierta ? 1 : 0, transform: abierta ? 'none' : 'scale(0.98)',
      // `visibility` espera a que acabe el fundido al cerrar: así la capa
      // cerrada sale del árbol de accesibilidad sin cortar la animación.
      visibility: abierta ? 'visible' : 'hidden',
      transition: abierta ? `opacity ${CAMBIO}, transform ${CAMBIO}` : `opacity ${CAMBIO}, transform ${CAMBIO}, visibility 0s linear .25s`,
      ...SIN_MOVIMIENTO,
    }}>
      <FotoDeTarjeta tarjeta={tarjeta} sizes="(min-width: 900px) 400px, 100vw" alFallar={alFallar}
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, px: 2.75, pt: 6, pb: 2.25, background: 'linear-gradient(to top, rgba(10,8,9,.92), rgba(10,8,9,0))' }}>
        <Etiqueta tarjeta={tarjeta} sx={{ color: GOLD, mb: 0.5 }} />
        {/* Un párrafo y no un encabezado: el de la cara ya lo es, y las dos capas tienen el mismo título. */}
        <Typography component="p" sx={{ fontSize: 20, fontWeight: 600, lineHeight: 1.25 }}>{tarjeta.titulo}</Typography>
      </Box>
      <Box component="button" type="button" ref={cerrar} onClick={alCerrar} aria-label="Cerrar la foto" sx={{
        position: 'absolute', top: 10, right: 10, width: 44, height: 44, borderRadius: '50%', border: 0, p: 0, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', backgroundColor: 'rgba(18,17,19,.78)',
        '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
      }}>
        <CloseIcon sx={{ fontSize: 20 }} />
      </Box>
    </Box>
  )

  // Se levanta al pasar solo cerrada: abierta, la foto no es un enlace que invite a pulsar.
  const elevacion = abierta ? {} : { '&:hover': { transform: 'translateY(-3px)' } }
  const recuadro = { height: '100%', position: 'relative', overflow: 'hidden', p: 0, transition: 'transform .25s ease', ...SIN_MOVIMIENTO, ...elevacion } as const
  return estilo === 'cristal'
    ? <TarjetaCristal sx={recuadro}>{cara}{capaDeFoto}</TarjetaCristal>
    : <Box sx={{ ...FONDOS[estilo], ...recuadro }}>{cara}{capaDeFoto}</Box>
}

/** El rosa de la caridad en Nuestros fines: los números de las tarjetas numeradas. */
const ROSA = MARCA.principalClaro

/**
 * Tarjetas numeradas: sin recuadro, en columnas separadas por un filete fino,
 * cada una con su número grande (01, 02…) encima del título. Una lista de lo
 * que se hace, que se lee de izquierda a derecha. Sin foto; la que tenga
 * icono lo lleva en el sitio del número (Caridad, 08-12-2026), del mismo color
 * y sin círculo, para que número e icono pesen igual. En el móvil, una debajo
 * de otra con el filete arriba.
 */
function Numeradas({ bloque }: { bloque: Datos }) {
  const enlaceVivo = useEnlaceVivo()
  // Sobre una franja de papel ni el rosa ni el oro se leen: número y etiqueta pasan a granate.
  const sobrePapel = useTheme().palette.mode === 'light'
  const numero = sobrePapel ? GRANATE : ROSA
  const cuantas = bloque.tarjetas.length
  const eleccion = valorDe(bloque, 'columnas')
  const porFila = eleccion === 'auto' ? Math.min(cuantas, 4) : Number(eleccion)
  const centrada = valorDe(bloque, 'alineacion') === 'centro'
  return (
    <Box component="ol" sx={{
      // El ancho de las dos puertas, que en Caridad van justo encima.
      listStyle: 'none', m: 0, p: 0, maxWidth: anchoMaximo(bloque, '1100px'), mx: 'auto',
      display: 'grid', gridTemplateColumns: { xs: '1fr', md: `repeat(${porFila}, minmax(0, 1fr))` }, columnGap: 5,
    }}>
      {bloque.tarjetas.map((tarjeta, indice) => {
        const enlace = tarjeta.enlace && enlaceVivo(tarjeta.enlace) ? tarjeta.enlace : ''
        const icono = tarjeta.icono ? ICONOS[tarjeta.icono] : null
        const contenido = (
          <>
            {icono ? (
              <Box aria-hidden sx={{ display: 'block', color: numero, mb: 1.5, lineHeight: 0 }}>
                <icono.Icono sx={{ fontSize: { xs: 38, md: 44 } }} />
              </Box>
            ) : (
              <Typography component="span" aria-hidden sx={{ display: 'block', fontFamily: SERIF, fontSize: { xs: 38, md: 44 }, lineHeight: 1, fontWeight: 300, color: numero, mb: 1.5 }}>
                {String(indice + 1).padStart(2, '0')}
              </Typography>
            )}
            <Etiqueta tarjeta={tarjeta} sx={sobrePapel ? { color: GRANATE } : undefined} />
            <Typography variant="h6" component="h3" sx={{ mb: 1, color: 'text.primary' }}>{tarjeta.titulo}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>{tarjeta.descripcion}</Typography>
          </>
        )
        return (
          <Box component="li" key={indice} sx={{
            // Sin filetes entre una y otra (26-09-2026): las separa el aire.
            pt: 3.5, pb: { xs: 1, md: 0 }, textAlign: centrada ? 'center' : 'left',
          }}>
            {enlace ? (
              <Box component={Link} to={enlace} sx={{ display: 'block', textDecoration: 'none', color: 'inherit', '&:hover h3': { color: GOLD } }}>{contenido}</Box>
            ) : contenido}
          </Box>
        )
      })}
    </Box>
  )
}

/** La etiqueta de las tarjetas redondeadas: en minúscula, dentro de una píldora. */
const PILDORA = {
  display: 'inline-block', px: 1.5, py: 0.5, borderRadius: '999px', letterSpacing: 0, textTransform: 'none', fontWeight: 500,
  backgroundColor: alfa(MARCA.acento, 0.14), color: MARCA.acento,
} as const

/** La etiqueta de la tarjeta (cuándo o con quién), en versalitas encima del título. */
function Etiqueta({ tarjeta, sx }: { tarjeta: TarjetaEnlace; sx?: object }) {
  if (!tarjeta.etiqueta?.trim()) return null
  return (
    <Typography component="p" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase', color: MARCA.acentoApagado, mb: 1.25, ...sx }}>
      {tarjeta.etiqueta}
    </Typography>
  )
}

/**
 * Columnas con filete (Formación, 23-10-2026): sin recuadro ni número, un
 * filete encima de todas y otro entre una y otra; la etiqueta, encima del
 * título. En el móvil, una debajo de otra, separadas por el filete de abajo.
 */
function ConFilete({ bloque }: { bloque: Datos }) {
  const enlaceVivo = useEnlaceVivo()
  const cuantas = bloque.tarjetas.length
  const eleccion = valorDe(bloque, 'columnas')
  const porFila = eleccion === 'auto' ? Math.min(cuantas, 4) : Number(eleccion)
  const centrada = valorDe(bloque, 'alineacion') === 'centro'
  const filete = alfa(MARCA.acentoApagado, 0.28)
  return (
    <Box component="ul" sx={{
      listStyle: 'none', m: 0, p: 0, maxWidth: anchoMaximo(bloque, '1100px'), mx: 'auto',
      display: 'grid', gridTemplateColumns: { xs: '1fr', md: `repeat(${porFila}, minmax(0, 1fr))` },
      borderTop: `1px solid ${filete}`,
    }}>
      {bloque.tarjetas.map((tarjeta, indice) => {
        const enlace = tarjeta.enlace && enlaceVivo(tarjeta.enlace) ? tarjeta.enlace : ''
        const contenido = (
          <>
            <Etiqueta tarjeta={tarjeta} />
            <Typography variant="h6" component="h3" sx={{ mb: 1.25, color: 'text.primary', fontWeight: 400, lineHeight: 1.25 }}>{tarjeta.titulo}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>{tarjeta.descripcion}</Typography>
          </>
        )
        // El filete de la izquierda, solo entre columnas de la misma fila.
        const primeraDeFila = indice % porFila === 0
        return (
          <Box component="li" key={indice} sx={{
            textAlign: centrada ? 'center' : 'left',
            py: { xs: 2.75, md: 3.5 },
            px: { xs: 0, md: 3.5 },
            pl: { md: primeraDeFila ? 0 : 3.5 },
            borderBottom: { xs: `1px solid ${filete}`, md: 0 },
            borderLeft: { xs: 0, md: primeraDeFila ? 0 : `1px solid ${filete}` },
          }}>
            {enlace ? (
              <Box component={Link} to={enlace} sx={{ display: 'block', textDecoration: 'none', color: 'inherit', '&:hover h3': { color: GOLD } }}>{contenido}</Box>
            ) : contenido}
          </Box>
        )
      })}
    </Box>
  )
}

/**
 * Índice (Pasionistas, 27-11-2026): una lista larga y corta a la vez, como el
 * índice de un libro. Cada tarjeta es una línea, con su número romano en oro,
 * el título y, si tiene, el texto en pequeño debajo; separadas por un filete
 * de puntos. En escritorio va a dos columnas, salvo que se pidan otras.
 */
function Indice({ bloque }: { bloque: Datos }) {
  const enlaceVivo = useEnlaceVivo()
  const eleccion = valorDe(bloque, 'columnas')
  const porFila = eleccion === 'auto' ? 2 : Number(eleccion)
  return (
    <Box component="ol" sx={{
      listStyle: 'none', m: 0, p: 0, maxWidth: anchoMaximo(bloque, '1100px'), mx: 'auto',
      display: 'grid', gridTemplateColumns: { xs: '1fr', md: `repeat(${porFila}, minmax(0, 1fr))` }, columnGap: 9,
      counterReset: 'obra',
    }}>
      {bloque.tarjetas.map((tarjeta, indice) => {
        const enlace = tarjeta.enlace && enlaceVivo(tarjeta.enlace) ? tarjeta.enlace : ''
        const contenido = (
          <>
            <Typography component="h3" sx={{ fontFamily: SERIF, fontSize: { xs: 20, md: 22 }, fontWeight: 600, lineHeight: 1.3, color: 'text.primary' }}>{tarjeta.titulo}</Typography>
            {tarjeta.descripcion && (
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25, lineHeight: 1.5 }}>{tarjeta.descripcion}</Typography>
            )}
          </>
        )
        return (
          <Box component="li" key={indice} sx={{
            counterIncrement: 'obra',
            display: 'grid', gridTemplateColumns: '56px minmax(0, 1fr)', alignItems: 'baseline',
            py: 1.75, borderBottom: `1px dotted ${alfa(MARCA.acentoApagado, 0.45)}`,
            // El número lo pone el contador de la lista: el lector de pantalla ya
            // dice «elemento 3 de 9», y un «III.» escrito se leería además.
            '&::before': { content: 'counter(obra, upper-roman) "."', color: MARCA.acento, fontFamily: SERIF, fontSize: 18, fontWeight: 600 },
          }}>
            <Box sx={{ minWidth: 0 }}>
              {enlace ? (
                <Box component={Link} to={enlace} sx={{ display: 'block', textDecoration: 'none', color: 'inherit', '&:hover h3': { color: GOLD } }}>{contenido}</Box>
              ) : contenido}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

/**
 * Historias (Grupo Joven, 27-11-2026): el año en fotos verticales, una tira
 * que se desliza de lado como las historias del móvil. Cada tarjeta es la foto
 * entera con la etiqueta («Octubre») y el título encima, abajo y velados. Sin
 * foto, la tarjeta se queda en oscuro con su texto. Encaja al soltar el dedo
 * y, con el teclado, la tira se recorre con las flechas al darle el foco.
 *
 * Los textos van en filas compartidas (09-12-2026): la tira es una rejilla de
 * cuatro filas (foto, etiqueta, título, descripción) y cada tarjeta las hereda
 * con `subgrid`. Así las etiquetas, los títulos y las descripciones empiezan a
 * la misma altura en todas, y la tarjeta crece con su texto en vez de cortarlo:
 * con el alto fijo de antes (9:16), cada texto se pegaba abajo a su manera y
 * las descripciones largas se salían por el borde.
 */
function Historias({ bloque }: { bloque: Datos }) {
  const enlaceVivo = useEnlaceVivo()
  return (
    <Box component="ul" tabIndex={0} aria-label={bloque.titulo || 'Fotos'} sx={{
      listStyle: 'none', m: 0, p: 0, pb: 1.5, maxWidth: anchoMaximo(bloque, 'none'), mx: 'auto',
      // `safe center`: si caben, la tira queda centrada; si no, empieza en la
      // primera y se desliza, sin que el centrado deje fotos fuera de alcance.
      display: 'grid', gridAutoFlow: 'column', justifyContent: 'safe center', columnGap: 2, overflowX: 'auto', scrollSnapType: 'x mandatory', overscrollBehaviorX: 'contain',
      // Sin barra en el móvil: se desliza con el dedo y el encaje avisa de que hay más.
      scrollbarWidth: { xs: 'none', sm: 'auto' },
      '@media (max-width: 599.95px)': { '&::-webkit-scrollbar': { display: 'none' } },
      // En el ordenador se reparten el ancho (06-12-2026): con pocas, un ancho
      // fijo las dejaba pegadas a la izquierda con un hueco al lado. El mínimo
      // hace que, si son muchas, la tira vuelva a deslizarse, y el máximo evita
      // que dos o tres salgan enormes. La primera fila es la foto sola.
      // En el móvil (<600 px), una tarjeta por pantalla: la siguiente queda
      // fuera del ancho visible (el hueco entre columnas no la deja asomar) y
      // se pasa de una en una. De 600 a 899 px sigue la tira de 200 px.
      gridAutoColumns: { xs: '100%', sm: '200px', md: 'minmax(220px, 340px)' },
      gridTemplateRows: { xs: '190px auto auto auto', md: '340px auto auto auto' },
      '&:focus-visible': { outline: `2px solid ${MARCA.acento}`, outlineOffset: 4 },
    }}>
      {bloque.tarjetas.map((tarjeta, indice) => {
        const enlace = tarjeta.enlace && enlaceVivo(tarjeta.enlace) ? tarjeta.enlace : ''
        return (
          <Box component="li" key={indice} sx={{ ...FILAS_HEREDADAS, scrollSnapAlign: 'start', scrollSnapStop: { xs: 'always', sm: 'normal' } }}>
            {enlace ? (
              <Box component={Link} to={enlace} sx={{ ...FILAS_HEREDADAS, textDecoration: 'none', color: 'inherit', borderRadius: '18px', '&:focus-visible': { outline: `2px solid ${MARCA.acento}`, outlineOffset: 3 } }}>
                <Historia tarjeta={tarjeta} />
              </Box>
            ) : <Historia tarjeta={tarjeta} />}
          </Box>
        )
      })}
    </Box>
  )
}

/** Cada capa entre la tira y el texto ocupa las cuatro filas y se las pasa a la siguiente. */
const FILAS_HEREDADAS = { gridRow: '1 / span 4', display: 'grid', gridTemplateRows: 'subgrid' } as const

function Historia({ tarjeta }: { tarjeta: TarjetaEnlace }) {
  const { visible, alFallar } = useFotoQueFalla(tarjeta.foto ?? '')
  return (
    <Box sx={{
      ...FILAS_HEREDADAS, position: 'relative', overflow: 'hidden', isolation: 'isolate', borderRadius: '18px',
      backgroundColor: '#161417', px: 2.25, pb: 2.25, color: '#fff',
    }}>
      {visible && (
        <>
          <FotoDeTarjeta tarjeta={tarjeta} sizes="340px" alFallar={alFallar}
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: -2 }} />
          <Box aria-hidden sx={{ position: 'absolute', inset: 0, zIndex: -1, background: 'linear-gradient(to top, rgba(7,6,8,.92) 35%, rgba(7,6,8,0) 70%)' }} />
        </>
      )}
      <Etiqueta tarjeta={tarjeta} sx={{ gridRow: 2, alignSelf: 'end', color: MARCA.acento, mb: 0.75 }} />
      <Typography component="h3" sx={{ gridRow: 3, fontFamily: SERIF, fontSize: { xs: 20, md: 24 }, lineHeight: 1.1, fontWeight: 600 }}>{tarjeta.titulo}</Typography>
      {tarjeta.descripcion && (
        <Typography sx={{ gridRow: 4, fontSize: 13, lineHeight: 1.45, mt: 0.75, color: 'rgba(255,255,255,0.8)' }}>{tarjeta.descripcion}</Typography>
      )}
    </Box>
  )
}

/**
 * Piezas (Patrimonio, 27-11-2026): la foto grande y, debajo, su nombre y lo
 * que es, como el pie de una lámina de catálogo. Sin recuadro: las separa el
 * aire. Dos por fila en escritorio, una en el móvil.
 */
function Piezas({ bloque }: { bloque: Datos }) {
  const enlaceVivo = useEnlaceVivo()
  const eleccion = valorDe(bloque, 'columnas')
  const porFila = eleccion === 'auto' ? 2 : Number(eleccion)
  return (
    <Box component="ul" sx={{
      listStyle: 'none', m: 0, p: 0, maxWidth: anchoMaximo(bloque, 'none'), mx: 'auto',
      display: 'grid', gridTemplateColumns: { xs: '1fr', md: `repeat(${porFila}, minmax(0, 1fr))` }, columnGap: 4, rowGap: { xs: 4, md: 6 },
    }}>
      {bloque.tarjetas.map((tarjeta, indice) => {
        const enlace = tarjeta.enlace && enlaceVivo(tarjeta.enlace) ? tarjeta.enlace : ''
        const contenido = <Pieza tarjeta={tarjeta} />
        return (
          <Box component="li" key={indice}>
            {enlace ? (
              <Box component={Link} to={enlace} sx={{ display: 'block', textDecoration: 'none', color: 'inherit', '&:hover h3': { color: GOLD } }}>{contenido}</Box>
            ) : contenido}
          </Box>
        )
      })}
    </Box>
  )
}

function Pieza({ tarjeta }: { tarjeta: TarjetaEnlace }) {
  const { visible, alFallar } = useFotoQueFalla(tarjeta.foto ?? '')
  return (
    <>
      {visible && (
        <FotoDeTarjeta tarjeta={tarjeta} sizes="(min-width: 900px) 600px, 100vw" alFallar={alFallar}
          sx={{ display: 'block', width: '100%', aspectRatio: '3 / 2', mb: 2 }} />
      )}
      <Etiqueta tarjeta={tarjeta} sx={{ mb: 0.5 }} />
      <Typography component="h3" sx={{ fontFamily: SERIF, fontSize: { xs: 24, md: 28 }, fontWeight: 600, lineHeight: 1.15, mb: 0.75, color: 'text.primary', transition: 'color .2s ease' }}>{tarjeta.titulo}</Typography>
      <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary' }}>{tarjeta.descripcion}</Typography>
    </>
  )
}
