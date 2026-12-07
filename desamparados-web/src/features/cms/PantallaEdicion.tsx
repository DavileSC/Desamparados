import { useEffect, useState, type ReactNode } from 'react'
import { Box, Button, Divider, Paper, Stack, Typography } from '@mui/material'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined'
import { Link as RouterLink, useBlocker, useNavigate } from 'react-router-dom'
import DialogoConfirmacion from '../../components/DialogoConfirmacion'
import { useAvisoAlCerrarLaPestana } from '../../hooks/useAvisoAlCerrarLaPestana'

/** Ancho de la columna de edición. Antes era 900 y pegada a la izquierda. */
export const ANCHO_EDICION = 1100

/** Lo que tarda en apagarse el «guardado». El error no se apaga solo. */
export const AVISO_GUARDADO_MS = 6000

/** Cómo ha ido guardar: lo enseña la barra de Guardar. */
export interface AvisoDeGuardado {
  tipo: 'exito' | 'error'
  texto: string
}

interface Props {
  titulo: string
  nombre: string
  sucio: boolean
  guardando?: boolean
  volverA: string
  onGuardar: () => void | Promise<void>
  /**
   * Con esto, Guardar y Descartar van en una barra pegada al borde de abajo de
   * la ventana, siempre a la vista: para pantallas largas (la portada), donde
   * los botones del final quedan a varias pantallas del campo que se cambia.
   * Descartar vuelve el formulario a lo guardado, sin salir de la pantalla.
   */
  onDescartar?: () => void
  /**
   * Sin tope de ancho: para el constructor de páginas, que pone el editor y la
   * vista en vivo lado a lado y necesita la pantalla entera.
   */
  anchoCompleto?: boolean
  /** Controles de más en la barra de guardar (el deshacer del constructor). */
  extra?: ReactNode
  /**
   * Una sola barra fina pegada arriba, en vez del título grande, el panel y la
   * barra de guardar de abajo: para el constructor de páginas, que necesita
   * todo el alto y el ancho para los bloques. Lleva la vuelta al listado (con
   * este rótulo), el título, si hay cambios, `extra`, Descartar y Guardar.
   * Necesita `onDescartar`.
   */
  barraFina?: { volverRotulo: string }
  /**
   * Cómo ha ido guardar, junto a los botones de Guardar: arriba de la pantalla
   * no se veía, porque quien guarda está abajo, junto a la barra. El de éxito
   * se apaga a los pocos segundos; el de error se queda hasta que la pantalla
   * lo quite, porque hay que leerlo. Vale también para lo que no es guardar
   * (mandar una prueba, dar de baja): es el sitio donde se mira.
   */
  aviso?: AvisoDeGuardado | null
  children: ReactNode
}

/**
 * Marco de las pantallas de edición del CMS.
 *
 * El aviso de «tienes cambios sin guardar» va con `useBlocker`, no colgado del
 * botón Cancelar: así salta también si se navega con el botón atrás del
 * navegador o pulsando otra sección del menú lateral. Necesita un data router
 * (`createBrowserRouter`), que es lo que monta la aplicación.
 */
export default function PantallaEdicion({ titulo, nombre, sucio, guardando = false, volverA, onGuardar, onDescartar, anchoCompleto = false, extra, barraFina, aviso, children }: Props) {
  const navegar = useNavigate()
  const [confirmandoGuardado, setConfirmandoGuardado] = useState(false)
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false)

  // `guardando` queda fuera del bloqueo a propósito: la pantalla navega al
  // listado en cuanto el servidor responde, y en ese momento el formulario
  // sigue distinto del que se cargó. Sin esta condición, guardar terminaba
  // preguntando si se pierden los cambios que se acaban de guardar.
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => sucio && !guardando && currentLocation.pathname !== nextLocation.pathname)
  // El bloqueo de arriba no ve cerrar la pestaña ni recargar: esto sí.
  useAvisoAlCerrarLaPestana(sucio && !guardando)

  const estado = guardando ? 'Guardando…' : sucio ? 'Hay cambios sin guardar' : 'Sin cambios pendientes'

  // Por su texto y no por el objeto: las pantallas lo montan en cada pintado.
  const claveAviso = aviso ? `${aviso.tipo}:${aviso.texto}` : ''
  const [apagado, setApagado] = useState('')
  useEffect(() => {
    // Sin aviso se olvida el apagado: el mismo «guardado» puede volver luego.
    if (!claveAviso) { setApagado(''); return }
    if (!claveAviso.startsWith('exito:')) return
    const reloj = window.setTimeout(() => setApagado(claveAviso), AVISO_GUARDADO_MS)
    return () => window.clearTimeout(reloj)
  }, [claveAviso])
  const avisoVisible = aviso && apagado !== claveAviso ? aviso : null
  const pintarAviso = avisoVisible && <AvisoEnLaBarra aviso={avisoVisible} />

  return (
    <>
      {barraFina && onDescartar ? (
        <>
          <Box
            role="region"
            aria-label="Guardar o descartar los cambios"
            sx={{
              position: 'sticky',
              // En el móvil, debajo de la barra del menú del CMS, que también va pegada.
              top: { xs: 56, sm: 64, md: 0 },
              zIndex: (tema) => tema.zIndex.appBar,
              // A sangre: el marco del CMS deja un margen alrededor del contenido.
              mx: { xs: -2.5, md: -4 },
              mt: { xs: -2.5, md: -4 },
              mb: 3,
              px: { xs: 1.5, md: 2.5 },
              py: 0.75,
              minHeight: 52,
              boxSizing: 'border-box',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: 0.5,
              rowGap: 0.5,
              backgroundColor: 'background.paper',
              borderBottom: 1,
              borderColor: 'divider',
              '& .MuiButton-root': { whiteSpace: 'nowrap' },
            }}
          >
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flex: '1 1 auto', minWidth: 0 }}>
              <Button component={RouterLink} to={volverA} size="small" startIcon={<ChevronLeftIcon />}
                sx={{ color: 'text.secondary', fontWeight: 400, minWidth: 0, px: 0.75, '& .MuiButton-startIcon': { mr: 0.25 } }}>
                {barraFina.volverRotulo}
              </Button>
              <Typography variant="h6" component="h1" noWrap sx={{ fontWeight: 600, fontSize: 18, minWidth: 0 }}>{titulo}</Typography>
              {/* Lo dice un lector de pantalla al cambiar; a la vista basta el punto y dos palabras. */}
              <Box aria-live="polite" sx={{
                display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0, height: 26, px: 1.25, borderRadius: 13,
                fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap',
                color: sucio || guardando ? 'primary.main' : 'text.secondary',
                backgroundColor: sucio || guardando ? 'action.selected' : 'transparent',
              }}>
                {(sucio || guardando) && <Box aria-hidden sx={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: 'currentColor' }} />}
                <Box component="span" aria-hidden sx={{ display: { xs: 'none', sm: 'inline' } }}>{guardando ? 'Guardando…' : sucio ? 'Sin guardar' : 'Guardado'}</Box>
                <Box component="span" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{estado}</Box>
              </Box>
            </Stack>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, flexWrap: 'wrap', justifyContent: 'flex-end', ml: 'auto' }}>
              {extra}
              <Divider orientation="vertical" flexItem sx={{ mx: 0.75, my: 1 }} />
              <Button aria-label="Descartar cambios" disabled={!sucio || guardando} onClick={() => setConfirmandoDescarte(true)} sx={{ color: 'text.secondary' }}>Descartar</Button>
              <Button variant="contained" disabled={!sucio || guardando} onClick={() => setConfirmandoGuardado(true)}>Guardar</Button>
            </Stack>
            {pintarAviso && <Box sx={{ flexBasis: '100%', pb: 0.5 }}>{pintarAviso}</Box>}
          </Box>
          {children}
        </>
      ) : (
      <>
      {/* Título, subtítulo y panel van juntos en una columna centrada: en un
          monitor ancho quedan márgenes iguales a los dos lados en vez de todo
          el aire a la derecha, y en un portátil la columna ocupa casi todo.
          El tope no es la pantalla entera: un formulario de lado a lado se
          lee peor y los campos cortos se estirarían sin motivo. */}
      <Box sx={{ maxWidth: anchoCompleto ? 'none' : ANCHO_EDICION, mx: 'auto' }}>
        <Typography variant="h2" component="h1" sx={{ mb: 0.5 }}>{titulo}</Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>{nombre}</Typography>

        <Paper sx={{ p: { xs: 1.5, sm: 2.5, md: 4 } }}>
          {children}

          {!onDescartar && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 4, alignItems: { sm: 'center' } }}>
              <Stack direction="row" spacing={2}>
                <Button variant="contained" disabled={guardando} onClick={() => setConfirmandoGuardado(true)}>Guardar</Button>
                <Button disabled={guardando} onClick={() => navegar(volverA)}>Cancelar</Button>
              </Stack>
              {pintarAviso}
            </Stack>
          )}
        </Paper>

        {onDescartar && (
          <Paper
            role="region"
            aria-label="Guardar o descartar los cambios"
            elevation={8}
            sx={{
              position: 'sticky',
              bottom: { xs: 12, md: 20 },
              zIndex: (tema) => tema.zIndex.appBar,
              mt: 2,
              px: { xs: 2, md: 3 },
              py: 1.5,
              display: 'flex',
              // En un móvil, el aviso arriba y los dos botones en su fila: con
              // `wrap` cada botón caía en una línea y la barra se comía la pantalla.
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'stretch', sm: 'center' },
              gap: 1.5,
              border: 1,
              borderColor: sucio ? 'primary.main' : 'divider',
            }}
          >
            {extra}
            {/* El aviso ocupa el sitio del estado: «Sin cambios pendientes» al lado de «Guardado» sobraba. */}
            {pintarAviso ? <Box sx={{ flex: '1 1 auto' }}>{pintarAviso}</Box> : (
              <Typography variant="body2" aria-live="polite" sx={{ flex: '1 1 auto', fontWeight: sucio ? 600 : 400, color: sucio ? 'text.primary' : 'text.secondary' }}>
                {estado}
              </Typography>
            )}
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ justifyContent: 'flex-end', '& .MuiButton-root': { whiteSpace: 'nowrap', px: { xs: 1.5, sm: 2 } } }}
            >
              <Button disabled={!sucio || guardando} onClick={() => setConfirmandoDescarte(true)}>Descartar cambios</Button>
              <Button variant="contained" disabled={!sucio || guardando} onClick={() => setConfirmandoGuardado(true)}>Guardar</Button>
            </Stack>
          </Paper>
        )}
      </Box>
      </>
      )}

      <DialogoConfirmacion
        abierto={confirmandoGuardado}
        titulo="¿Guardar los cambios?"
        mensaje={nombre}
        textoConfirmar="Guardar cambios"
        onConfirmar={() => { setConfirmandoGuardado(false); void onGuardar() }}
        onCancelar={() => setConfirmandoGuardado(false)}
      />

      <DialogoConfirmacion
        abierto={confirmandoDescarte}
        titulo="¿Descartar los cambios?"
        mensaje="Todo lo que has cambiado desde la última vez que guardaste vuelve a como estaba. No se puede deshacer."
        textoConfirmar="Descartar cambios"
        textoCancelar="Seguir editando"
        peligro
        onConfirmar={() => { setConfirmandoDescarte(false); onDescartar?.() }}
        onCancelar={() => setConfirmandoDescarte(false)}
      />

      <DialogoConfirmacion
        abierto={bloqueo.state === 'blocked'}
        titulo="Hay cambios sin guardar"
        mensaje="Si sales ahora se van a perder los cambios que has hecho en esta ficha."
        textoConfirmar="Salir sin guardar"
        textoCancelar="Seguir editando"
        peligro
        onConfirmar={() => bloqueo.proceed?.()}
        onCancelar={() => bloqueo.reset?.()}
      />

      <Box sx={{ height: 24 }} />
    </>
  )
}

/**
 * El aviso en sí: verde con su marca o rojo con su exclamación, en letra y no
 * solo en color. El error va como alerta para que el lector de pantalla lo
 * diga en cuanto sale; el guardado, como estado, sin cortar lo que lee.
 */
function AvisoEnLaBarra({ aviso }: { aviso: AvisoDeGuardado }) {
  const error = aviso.tipo === 'error'
  const Icono = error ? ErrorOutlineIcon : CheckCircleOutlineIcon
  return (
    <Box role={error ? 'alert' : 'status'} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, color: error ? 'error.main' : 'success.main', fontWeight: 600 }}>
      <Icono fontSize="small" aria-hidden sx={{ mt: '1px', flexShrink: 0 }} />
      <Typography variant="body2" sx={{ fontWeight: 'inherit', color: 'inherit' }}>{aviso.texto}</Typography>
    </Box>
  )
}
