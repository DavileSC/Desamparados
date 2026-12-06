import { useId, type ReactNode } from 'react'
import { Box, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import ContenedorDePagina from '../../components/ContenedorDePagina'
import SeccionAnimada, { Revela } from '../../components/SeccionAnimada'
import { IconoBoletines, IconoCaridad, IconoContacto, IconoHistoria, IconoSede, IconoVideo } from './IconosDeAcceso'
import { BOTON, VELO_SOBRE_GRANATE } from '../../components/estiloDeBoton'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import NorthEastIcon from '@mui/icons-material/NorthEast'
import { useContacto } from '../../hooks/useContacto'
import { GOLD, GRANATE, SERIF, VELO_DE_SECCION, aPantalla, contenedorDePortada, k } from './estilos'
import { desktopMq } from '../../components/barra/estilos'
import { useTextosPortada, TEXTOS_POR_DEFECTO } from './useContenidoPortada'
import TextoDePortada from './TextoDePortada'
import type { TextosPortada } from '../../lib/api/portada'
import { useModulos } from '../../hooks/useModulos'
import type { Requisito } from '../../domain/modulos'
import { MARCA } from '../../theme/marca'
import { site } from '../../config/site'

/**
 * La letra grande y velada del fondo de la placa: la inicial del nombre corto
 * de la corporación (era una «D» escrita, la de Desamparados). Sin letra si el
 * nombre no empieza por una (comillas, cifras): mejor nada que un signo suelto.
 */
const INICIAL = /^\p{L}/u.test(site.nombreCorto.trim()) ? site.nombreCorto.trim().charAt(0).toLocaleUpperCase('es') : ''

// Lo que NO se edita desde el CMS: qué teselas hay, su icono, su destino y su
// orden. El documento solo pone título y descripción, casados por `clave`.
interface Acceso {
  clave: string
  icon: ReactNode
  href: string
}

// «Hazte hermano» abre el mosaico en su propia placa: captar hermanos es lo que
// más importa de este bloque. El destino se queda en el código; el texto llega
// por props desde el documento (`textos.accesos.placa`).
const HAZTE_HERMANO = { href: '/hazte-hermano' }

// «Acceso de hermanos» no está aquí a propósito: el menú ya lo muestra siempre.
// Tampoco la agenda ni el recorrido: tienen bloque propio en la portada, y los
// accesos son para lo que no se ve en ella.
const ACCESOS: Acceso[] = [
  { clave: 'sede', icon: <IconoSede />, href: '/parroquia' },
  { clave: 'caridad', icon: <IconoCaridad />, href: '/nuestros-fines/caridad' },
  { clave: 'historia', icon: <IconoHistoria />, href: '/historia' },
  { clave: 'boletines', icon: <IconoBoletines />, href: '/publicaciones/newsletter' },
]

const CONTACTO: Acceso = { clave: 'contacto', icon: <IconoContacto />, href: '/contacto' }

// Un punto más clara que la sección, como antes (#121113 sobre #0c0b0d), pero
// translúcida: el fondo de página se ve a través.
const FONDO_TESELA = 'rgba(255, 255, 255, 0.025)'

function PlacaHazteHermano({ placa }: { placa: TextosPortada['accesos']['placa'] }) {
  const id = useId()

  return (
    <Box
      component={Link}
      to={HAZTE_HERMANO.href}
      aria-labelledby={`${id}-titulo ${id}-boton`}
      aria-describedby={`${id}-texto`}
      sx={{
        position: 'relative',
        overflow: 'hidden',
        '@supports (overflow: clip)': { overflow: 'clip' },
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        p: { xs: '30px 24px 26px', md: '40px 38px' },
        // En un móvil bajo, más prieta: la sección entera tiene que caber en la pantalla.
        '@media (max-width: 599.95px) and (max-height: 760px)': { p: '22px 20px 20px' },
        // En un portátil bajo, también: la sección es una pantalla y tiene que caber.
        '@media (min-width: 900px) and (max-height: 820px)': { p: 'clamp(20px, 4svh, 40px) clamp(24px, 3vw, 38px)' },
        // En escritorio, a la escala de la portada (k), que ya cuenta con el alto: después del portátil bajo.
        [desktopMq]: { p: `${k(40)} ${k(38)}` },
        backgroundColor: GRANATE,
        ...VELO_SOBRE_GRANATE,
        color: '#fff',
        textDecoration: 'none',
        transition: 'background-color .3s ease',
        '@media (hover: hover)': {
          '&:hover': { backgroundColor: MARCA.principalRealce },
          '&:hover .placa-boton svg': { transform: 'translateX(4px)' },
          // Toda la placa es el enlace: pasar por ella pone el botón en blanco, como si se pasara por él.
          '&:hover .placa-boton': { backgroundColor: '#ffffff', color: '#1b1c1a', boxShadow: 'inset 0 0 0 1px #ffffff' },
        },
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          right: { xs: -24, md: -30 },
          bottom: { xs: -80, md: -110 },
          fontFamily: SERIF,
          fontSize: { xs: 280, md: 400 },
          [desktopMq]: { right: k(-30), bottom: k(-110), fontSize: k(400) },
          lineHeight: 1,
          color: 'rgba(255, 255, 255, 0.06)',
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      >
        {INICIAL}
      </Box>
      <Typography
        component="span"
        id={`${id}-titulo`}
        sx={{ position: 'relative', display: 'block', maxWidth: 320, fontFamily: SERIF, fontSize: { xs: 30, md: 40 }, lineHeight: 1.1, letterSpacing: '-0.015em', '@media (max-width: 599.95px) and (max-height: 760px)': { fontSize: 26 }, [desktopMq]: { maxWidth: k(320), fontSize: k(40) } }}
      >
        <TextoDePortada anchos={['8em', '6em']}>{placa.titulo}</TextoDePortada>
      </Typography>
      <Typography
        component="span"
        id={`${id}-texto`}
        sx={{ position: 'relative', display: 'block', maxWidth: 320, mt: { xs: 1.75, md: 2.5 }, mb: { xs: 3, md: 4 }, fontSize: { xs: 14, md: 15 }, lineHeight: 1.7, color: MARCA.sobrePrincipalTexto, '@media (max-width: 599.95px) and (max-height: 760px)': { mt: 1, mb: 2, lineHeight: 1.55 }, [desktopMq]: { maxWidth: k(320), mt: k(20), mb: k(32), fontSize: k(15) } }}
      >
        <TextoDePortada anchos={['20em', '18em', '9em']}>{placa.texto}</TextoDePortada>
      </Typography>
      <Box
        component="span"
        id={`${id}-boton`}
        className="placa-boton"
        sx={{
          ...BOTON.claro,
          position: 'relative',
          mt: { md: 'auto' },
          // A lo ancho solo en el móvil: en tableta la placa es ancha y el botón quedaba como una franja.
          alignSelf: { xs: 'stretch', sm: 'flex-start' },
          px: 2.75,
          '@media (max-width: 599.95px) and (max-height: 760px)': { minHeight: 44 },
          '& svg': { fontSize: 18, color: 'currentColor', transition: 'transform .25s ease' },
          [desktopMq]: { minHeight: k(48), px: k(22), fontSize: k(15), gap: k(10) },
        }}
      >
        <TextoDePortada anchos={['9em']}>{placa.boton}</TextoDePortada>
      </Box>
    </Box>
  )
}

interface TeselaProps {
  icon: ReactNode
  title: ReactNode
  description: ReactNode
  href: string
  ancha: boolean
}

/** Tesela del mosaico. La ancha ocupa una fila entera y lleva «Escríbenos»; la que abre otra web, su flecha ↗. */
function Tesela({ icon, title, description, href, ancha }: TeselaProps) {
  const externo = href.startsWith('http')

  return (
    <Box
      component={externo ? 'a' : Link}
      {...(externo ? { href, target: '_blank', rel: 'noopener noreferrer' } : { to: href })}
      sx={{
        position: 'relative',
        flex: 1,
        display: 'flex',
        flexDirection: ancha ? 'row' : 'column',
        alignItems: ancha ? 'center' : 'stretch',
        gap: ancha ? { xs: 1.75, md: 2.5 } : 0,
        // En el móvil, del alto de su texto: con los 140 px de antes, la sección
        // no cabía en la pantalla.
        minHeight: ancha ? 0 : { xs: 0, sm: 140, md: 158 },
        // En un portátil bajo, del alto de su texto y con el relleno por el alto
        // de la pantalla: con 158 px, la tercera fila se salía por abajo.
        '@media (min-width: 900px) and (max-height: 820px)': ancha ? {} : { minHeight: 0, p: 'clamp(12px, 2.6svh, 26px) 24px' },
        p: ancha ? { xs: '20px 16px', md: '24px 26px' } : { xs: '14px 14px 14px', sm: '18px 16px 16px', md: '26px 26px 24px' },
        // En escritorio, a la escala de la portada (k); el alto lo da la fila del mosaico.
        [desktopMq]: { minHeight: 0, gap: ancha ? k(20) : 0, p: ancha ? `${k(24)} ${k(26)}` : `${k(26)} ${k(26)} ${k(24)}` },
        backgroundColor: FONDO_TESELA,
        color: 'inherit',
        textDecoration: 'none',
        transition: 'background-color .3s ease',
        '@media (hover: hover)': {
          '&:hover': { backgroundColor: '#2f2b2f' },
          '&:hover .tesela-titulo, &:hover .tesela-cta': { color: GOLD },
          '&:hover .tesela-flecha': { color: GOLD, transform: 'translate(3px, -3px)' },
        },
      }}
    >
      <Box
        component="span"
        aria-hidden="true"
        // El texto va justo debajo del icono, no empujado al fondo: así todos los
        // títulos de una fila quedan a la misma altura, sea cual sea el largo de
        // su descripción (con el texto abajo, «Historia» y «Boletines» no casaban).
        sx={{ display: 'flex', color: GOLD, fontSize: { xs: 24, sm: 26, md: 30 }, ...(ancha ? {} : { pb: { xs: 1.25, sm: 2.25, md: 3.5 }, '@media (min-width: 900px) and (max-height: 820px)': { pb: 'clamp(8px, 2svh, 28px)' } }), [desktopMq]: { fontSize: k(30), ...(ancha ? {} : { pb: k(22) }) } }}
      >
        {icon}
      </Box>
      <Box component="span" sx={{ display: 'block', flex: ancha ? 1 : 'none' }}>
        <Typography
          component="span"
          className="tesela-titulo"
          sx={{ display: 'block', fontFamily: SERIF, fontSize: { xs: 18, md: 22 }, lineHeight: 1.2, color: '#fff', mb: 0.75, transition: 'color .3s ease', [desktopMq]: { fontSize: k(22), mb: k(6) } }}
        >
          {title}
        </Typography>
        <Typography component="span" sx={{ display: 'block', fontSize: { xs: 13, md: 14 }, [desktopMq]: { fontSize: k(14) }, lineHeight: 1.45, color: 'rgba(228, 226, 223, 0.72)', '@media (max-width: 599.95px) and (max-height: 700px)': { display: 'none' } }}>
          {description}
        </Typography>
      </Box>
      {externo && <span className="home-visually-hidden"> (nueva pestaña)</span>}
      {ancha ? (
        <Box
          component="span"
          aria-hidden="true"
          className="tesela-cta"
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, color: '#fff', fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', transition: 'color .3s ease', '& svg': { fontSize: 18, color: GOLD, transition: 'transform .25s ease' }, [desktopMq]: { fontSize: k(15), gap: k(8), '& svg': { fontSize: k(18) } } }}
        >
          Escríbenos <ArrowForwardIcon />
        </Box>
      ) : externo && (
        // La flecha en diagonal dice «otra web» (YouTube): en las internas no va, la tesela entera ya es el enlace.
        <NorthEastIcon
          aria-hidden="true"
          className="tesela-flecha"
          sx={{
            position: 'absolute',
            top: { xs: 16, md: 24 },
            right: { xs: 14, md: 22 },
            fontSize: { xs: 16, md: 20 },
            [desktopMq]: { top: k(24), right: k(22), fontSize: k(20) },
            color: 'rgba(255, 255, 255, 0.35)',
            transition: 'color .3s ease, transform .3s ease',
          }}
        />
      )}
    </Box>
  )
}

/** Accesos directos: mosaico sobre tinta con «Hazte hermano» destacado en granate. */
export default function AccesosRapidos() {
  const textos = useTextosPortada()
  // El servidor ya mezcla, pero un documento viejo en caché podría no traer una
  // tesela: se cae en el texto de siempre para no pintar una tesela en blanco.
  const textoDe = (clave: string) =>
    textos.accesos.teselas.find((t) => t.clave === clave)
    ?? TEXTOS_POR_DEFECTO.accesos.teselas.find((t) => t.clave === clave)!

  const { activos, activo } = useModulos()
  const youtube = useContacto()?.redes.youtube
  // Sin el alta por la web no hay a dónde mandar con «Hazte hermano», y sin
  // Publicaciones los boletines no existen: ni placa ni tesela. Mientras no se
  // sabe se pintan como encendidas (la lista llega en milisegundos): retirarlas
  // después sería peor que dejarlas un instante de más.
  const sigueEncendido = (clave: Requisito) => activos === null || activo(clave)
  const conPlaca = sigueEncendido('alta-web')
  // Con los donativos, «Caridad» lleva derecha al Bizum de su página (el bloque
  // de donativo con ancla #donativo); sin el bloque, la página se abre por arriba.
  const conDonativo = activos !== null && activo('donativos')
  const teselas: Acceso[] = [
    ...ACCESOS
      .filter((a) => a.clave !== 'boletines' || sigueEncendido('publicaciones'))
      .map((a) => (a.clave === 'caridad' && conDonativo ? { ...a, href: `${a.href}#donativo` } : a)),
    ...(youtube
      ? [{ clave: 'youtube', icon: <IconoVideo />, href: youtube }]
      : []),
    CONTACTO,
  ]
  // Las teselas van de dos en dos junto a la placa; si son impares, la última
  // (Contacto) se estira a la fila entera para no dejar hueco.
  const filas = Math.ceil(teselas.length / 2)
  const ultimaAncha = teselas.length % 2 === 1

  return (
    <SeccionAnimada
      cascada
      aria-labelledby="quick-access-title"
      sx={{ ...aPantalla, backgroundColor: VELO_DE_SECCION }}
    >
      <ContenedorDePagina sx={contenedorDePortada}>
        <Typography id="quick-access-title" component="h2" className="home-visually-hidden">
          Accesos directos
        </Typography>
        <Box
          component="ul"
          role="list"
          aria-labelledby="quick-access-title"
          sx={{
            listStyle: 'none',
            m: 0,
            p: 0,
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', md: conPlaca ? '1.3fr 1fr 1fr' : '1fr 1fr' },
            // El ancho de las demás secciones de la portada, sin tope propio: con él
            // quedaba metida y descuadrada respecto a Noticias y Agenda.
            gap: { xs: 1.25, md: 1.75 },
            '@media (max-width: 599.95px) and (max-height: 700px)': { gap: 1 },
            // Filas a la escala de la portada: 157 en la pantalla de referencia, más si el texto lo pide.
            // Con el icono a 22 del título caben tres en el portátil; con 28, la sección se pasaba 7 px.
            [desktopMq]: { gap: k(14), gridAutoRows: `minmax(${k(157)}, auto)` },
          }}
        >
          {/* La placa se descubre de izquierda a derecha; las teselas van creciendo detrás. */}
          {conPlaca && (
            <Revela as="li" efecto="desvelar" sx={{ display: 'flex', gridColumn: { xs: '1 / -1', md: '1' }, gridRow: { md: `1 / span ${filas}` } }}>
              <PlacaHazteHermano placa={textos.accesos.placa} />
            </Revela>
          )}
          {teselas.map((acceso, i) => {
            const ancha = ultimaAncha && i === teselas.length - 1
            const { titulo, descripcion } = textoDe(acceso.clave)
            return (
              <Revela
                as="li"
                key={acceso.href}
                efecto="crecer"
                orden={i + 1}
                sx={{ display: 'flex', ...(ancha ? { gridColumn: { xs: '1 / -1', md: conPlaca ? '2 / -1' : '1 / -1' } } : {}) }}
              >
                <Tesela icon={acceso.icon} href={acceso.href} title={<TextoDePortada anchos={['6em']}>{titulo}</TextoDePortada>} description={<TextoDePortada anchos={['11em']}>{descripcion}</TextoDePortada>} ancha={ancha} />
              </Revela>
            )
          })}
        </Box>
      </ContenedorDePagina>
    </SeccionAnimada>
  )
}
