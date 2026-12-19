import { useRef, useState } from 'react'
import { Outlet, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Box,
  AppBar,
  Toolbar,
  Typography,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Badge,
  Button,
  useTheme,
} from '@mui/material'
import MenuIcon from '@mui/icons-material/Menu'
import LogoutIcon from '@mui/icons-material/Logout'
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined'
import EscudoDelGrupo from '../components/EscudoDelGrupo'
import TransicionDePagina from '../components/TransicionDePagina'
import SaltarAlContenido from '../components/SaltarAlContenido'
import { useFocoAlCambiarDePagina } from '../hooks/useFocoAlCambiarDePagina'
import { designTokens } from '../theme'
import { cerrarSesion } from '../features/altas/auth/session'
import { site } from '../config/site'
import { entradasDelArea } from './areaHermanoNavegacion'
import { useModulos } from '../hooks/useModulos'
import { useContacto } from '../hooks/useContacto'
import VentanaSesionCaducada from './VentanaSesionCaducada'
import SelectorDeFicha from '../features/areaHermano/perfil/SelectorDeFicha'
import { useFichasDeLaCuenta } from '../features/areaHermano/perfil/fichasDeLaCuenta'
import { useAvisoPapeletas } from '../features/areaHermano/procesion/useAvisoPapeletas'
import FranjaPapeletas from '../features/areaHermano/procesion/FranjaPapeletas'
import VentanaPapeletas from '../features/areaHermano/procesion/VentanaPapeletas'
import VentanaContacto from '../features/areaHermano/contacto/VentanaContacto'
import { MARCA } from '../theme/marca'

const ANCHO_CAJON = 260

export default function MarcoAreaHermano() {
  const theme = useTheme()
  const location = useLocation()
  const [cajonAbierto, setCajonAbierto] = useState(false)
  const [contactoAbierto, setContactoAbierto] = useState(false)
  // Como en la web pública: salto al contenido y, al navegar, el foco al título nuevo.
  const principal = useRef<HTMLElement>(null)
  useFocoAlCambiarDePagina(principal)
  const { activo } = useModulos()
  // El correo del Grupo sale de sus datos, no de aquí; sin él, no hay «Contacto».
  const correo = useContacto()?.secretaria.email ?? null
  const entradas = entradasDelArea.filter((e) => activo(e.modulo) && (!e.correo || correo))

  // Ni la franja ni la ventana salen en la propia página de Procesión, donde ya se piden.
  const { aviso, plazoAbierto, usuarioId } = useAvisoPapeletas()
  const enProcesion = location.pathname === '/area-hermano/procesion' || location.pathname.startsWith('/area-hermano/procesion/')
  const avisar = aviso && !enProcesion

  const alternarCajon = () => setCajonAbierto(!cajonAbierto)

  // La ficha que se ve en «Mi perfil» va en su dirección (?ficha=). Fuera de
  // él, el menú recuerda la última elegida, para que al volver se abra la misma.
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: fichas = [] } = useFichasDeLaCuenta()
  const enPerfil = location.pathname === '/area-hermano/perfil'
  const pedida = Number(params.get('ficha'))
  const deLaDireccion = fichas.some((f) => f.id === pedida) ? pedida : null
  const [ultima, setUltima] = useState<number | null>(null)
  if (enPerfil && deLaDireccion !== ultima) setUltima(deLaDireccion)
  const elegida = enPerfil ? deLaDireccion : ultima
  const elegir = (id: number) => {
    setCajonAbierto(false)
    // En «Mi perfil» se queda en la misma pestaña; desde otra pantalla, va a él.
    const siguientes = new URLSearchParams(enPerfil ? params : undefined)
    siguientes.set('ficha', String(id))
    navigate(`/area-hermano/perfil?${siguientes.toString()}`)
  }
  const hrefDe = (href: string) => (href === '/area-hermano/perfil' && ultima ? `${href}?ficha=${ultima}` : href)

  const esActiva = (href: string) =>
    location.pathname === href || location.pathname.startsWith(`${href}/`)

  // El menú entero cabe siempre sin desplazarlo ni pisarse: los márgenes van
  // con el alto de la pantalla (su tamaño de siempre a partir de unos 800 px)
  // y las entradas se reparten lo que queda, sin pasar de su alto normal. En
  // una pantalla baja se aprietan justo lo necesario, sin dejar hueco.
  const aire = (minimo: number, vh: number, maximo: number) => `clamp(${minimo}px, ${vh}vh, ${maximo}px)`
  const cajon = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', backgroundColor: '#070608' }}>
      <Box sx={{ flexShrink: 0, px: 3, py: aire(8, 3, 24), borderBottom: '1px solid rgba(204, 196, 201, 0.2)' }}>
        <Box
          component={Link}
          to="/"
          sx={{ display: 'flex', alignItems: 'center', gap: 1.5, textDecoration: 'none' }}
        >
          <EscudoDelGrupo alto={40} />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                fontFamily: designTokens.fonts.heading,
                fontSize: '20px',
                lineHeight: 1.15,
                color: 'text.primary',
                display: 'block',
              }}
            >
              {site.nombreCorto.toUpperCase()}
            </Typography>
            <Typography variant="overline" sx={{ color: 'text.secondary', fontSize: '11px' }}>
              Área de hermanos
            </Typography>
          </Box>
        </Box>
      </Box>
      <List sx={{ flex: '1 1 auto', minHeight: entradas.length * 36 + 8, display: 'flex', flexDirection: 'column', py: aire(4, 2, 16) }}>
        {entradas.map((item) => {
          // «Contacto» no es una pantalla: abre la ventana de escribir a Secretaría, así que nunca está activa.
          const activa = !item.correo && esActiva(item.href)
          // Un `button` de verdad: al cerrar la ventana, MUI devuelve el foco a quien la abrió.
          const destino = item.correo ? { component: 'button' as const, type: 'button' as const } : { component: Link, to: hrefDe(item.href) }
          return (
            <ListItem key={item.label} disablePadding sx={{ flex: '0 1 56px', minHeight: 36 }}>
              <ListItemButton
                {...destino}
                selected={activa}
                onClick={() => { setCajonAbierto(false); if (item.correo) setContactoAbierto(true) }}
                sx={{
                  px: 3,
                  py: 0,
                  height: '100%',
                  color: activa ? 'secondary.contrastText' : 'text.secondary',
                  backgroundColor: activa ? 'primary.main' : 'transparent',
                  '&:hover': {
                    backgroundColor: activa ? 'primary.main' : 'rgba(255,255,255,0.05)',
                  },
                }}
              >
                <Box sx={{ mr: 2, display: 'flex', alignItems: 'center' }}><item.icono /></Box>
                <ListItemText
                  primary={item.label}
                  slotProps={{
                    primary: {
                      sx: {
                        fontFamily: theme.typography.button.fontFamily,
                        // Como el menú de la web, no como el del CMS: sin
                        // mayúsculas ni espaciado.
                        fontSize: '15px',
                        fontWeight: activa ? 600 : 500,
                      },
                    },
                  }}
                />
                {item.href === '/area-hermano/procesion' && plazoAbierto && (
                  <Box component="span" sx={{ ml: 1, px: 1, py: 0.25, borderRadius: 1, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: MARCA.acento, border: `1px solid ${MARCA.acento}` }}>
                    Plazo abierto
                  </Box>
                )}
              </ListItemButton>
            </ListItem>
          )
        })}
      </List>
      {/* Abajo del todo, pero en el flujo y no encima: con la tarjeta de la ficha el pie
          creció, y en una pantalla baja tapaba las últimas entradas del menú. */}
      <Box sx={{ flexShrink: 0, px: 2, py: aire(4, 2, 16), display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 0.5 }}>
        {fichas.length > 0 && (
          <Box sx={{ pt: aire(8, 2, 16), pb: aire(4, 1.5, 12), borderTop: '1px solid rgba(204, 196, 201, 0.2)' }}>
            <SelectorDeFicha variante="cajon" fichas={fichas} elegida={elegida} onElegir={elegir} />
          </Box>
        )}
        {/* Lo de la cuenta, junto a «Cerrar sesión» (16-10-2026): ocupa el sitio
            de «Volver a la web», que ya lo hace el escudo de arriba. */}
        <Button
          fullWidth
          component={Link}
          to="/area-hermano/cuenta"
          startIcon={<KeyOutlinedIcon />}
          onClick={() => setCajonAbierto(false)}
          aria-current={esActiva('/area-hermano/cuenta') ? 'page' : undefined}
          sx={{
            justifyContent: 'flex-start',
            py: aire(2, 0.75, 6),
            color: esActiva('/area-hermano/cuenta') ? 'text.primary' : 'text.secondary',
            backgroundColor: esActiva('/area-hermano/cuenta') ? 'rgba(255,255,255,0.08)' : 'transparent',
            textTransform: 'none', letterSpacing: 0, fontSize: 15, fontWeight: esActiva('/area-hermano/cuenta') ? 600 : 500,
            '&:hover': { color: 'text.primary', backgroundColor: 'rgba(255,255,255,0.05)' },
          }}
        >
          Cambiar contraseña
        </Button>
        <Button
          fullWidth
          startIcon={<LogoutIcon />}
          onClick={() => { void cerrarSesion('hermanos') }}
          sx={{
            justifyContent: 'flex-start',
            py: aire(2, 0.75, 6),
            color: 'text.secondary',
            textTransform: 'none', letterSpacing: 0, fontSize: 15, fontWeight: 500,
            // El granate no es color de letra sobre negro (3,1:1): al pasar, blanco.
            '&:hover': { color: 'text.primary', backgroundColor: 'rgba(255,255,255,0.05)' },
          }}
        >
          Cerrar sesión
        </Button>
      </Box>
    </Box>
  )

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <SaltarAlContenido destino={principal} />
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${ANCHO_CAJON}px)` },
          ml: { md: `${ANCHO_CAJON}px` },
          // Opaca: al 95 % el título de la página se transparentaba al desplazarse por debajo.
          backgroundColor: 'rgb(18, 17, 19)',
          borderBottom: '1px solid rgba(204, 196, 201, 0.2)',
          display: { md: 'none' },
        }}
      >
        <Toolbar>
          <IconButton color="inherit" edge="start" onClick={alternarCajon} sx={{ mr: 2 }}
            aria-label={`${cajonAbierto ? 'Cerrar el menú' : 'Abrir el menú'}${plazoAbierto ? '. Plazo de papeletas abierto' : ''}`} aria-expanded={cajonAbierto} aria-controls="menu-del-area">
            <Badge variant="dot" invisible={!plazoAbierto} sx={{ '& .MuiBadge-badge': { backgroundColor: MARCA.acento } }}>
              <MenuIcon />
            </Badge>
          </IconButton>
          {/* En el móvil el menú no se ve: la ficha elegida ocupa el sitio del título. */}
          {fichas.length > 0
            ? <Box sx={{ minWidth: 0, display: 'flex' }}><SelectorDeFicha variante="barra" fichas={fichas} elegida={elegida} onElegir={elegir} /></Box>
            : (
              <Typography variant="h6" sx={{ fontFamily: designTokens.fonts.heading }}>
                Área de hermanos
              </Typography>
            )}
        </Toolbar>
      </AppBar>

      <Box
        component="nav"
        sx={{ width: { md: ANCHO_CAJON }, flexShrink: { md: 0 } }}
      >
        <Drawer
          variant="temporary"
          id="menu-del-area"
          open={cajonAbierto}
          onClose={alternarCajon}
          ModalProps={{ keepMounted: true }}
          slotProps={{
            paper: { sx: { width: ANCHO_CAJON, backgroundColor: '#070608' } },
          }}
          sx={{ display: { xs: 'block', md: 'none' } }}
        >
          {cajon}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          slotProps={{
            paper: { sx: { width: ANCHO_CAJON, backgroundColor: '#070608', borderRight: 'none' } },
          }}
          sx={{ display: { xs: 'none', md: 'block' } }}
        >
          {cajon}
        </Drawer>
      </Box>

      <Box
        component="main"
        id="contenido"
        ref={principal}
        tabIndex={-1}
        sx={{
          '&:focus, & h1[tabindex="-1"]:focus': { outline: 'none' },
          flexGrow: 1,
          // En PC, el margen de arriba y abajo con el alto de la pantalla, como el
          // menú: en una baja, el aire es lo primero que sobra para que quepa.
          p: { xs: 3, md: 5 },
          pt: { xs: 10, md: 'clamp(16px, 5vh, 40px)' },
          pb: { md: 'clamp(12px, calc(10vh - 40px), 40px)' },
          width: { md: `calc(100% - ${ANCHO_CAJON}px)` },
        }}
      >
        {avisar && <FranjaPapeletas sinPedir={aviso.sinPedir} />}
        <TransicionDePagina>
          <Outlet />
        </TransicionDePagina>
      </Box>
      {/* Si la sesión caduca con Mi perfil a medias, se vuelve a entrar sin perder lo escrito. */}
      <VentanaContacto abierta={contactoAbierto} onCerrar={() => setContactoAbierto(false)} />
      <VentanaSesionCaducada area="hermanos" />
      {avisar && usuarioId !== null && <VentanaPapeletas aviso={aviso} usuarioId={usuarioId} />}
    </Box>
  )
}
