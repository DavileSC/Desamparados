import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Box, Skeleton, Typography } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { Helmet } from 'react-helmet-async'
import { Link, useParams } from 'react-router-dom'
import ContenedorDePagina from '../../../components/ContenedorDePagina'
import SeccionAnimada from '../../../components/SeccionAnimada'
import { miAvisoPersonal, USOS_DE_LA_CITA } from '../../../lib/api/avisos'
import { miProcesion } from '../../../lib/api/procesion'
import TarjetaCristal from '../../../components/TarjetaCristal'
import AccionesDeLaCita from '../procesion/AccionesDeLaCita'
import { CLAVE_MI_PROCESION, dia, horas } from '../procesion/formato'
import { site } from '../../../config/site'
import { fechaDelAviso } from './fechaDelAviso'

/**
 * Los enlaces de la carta (el botón al área, el mapa de Secretaría) abren en
 * la propia pestaña y no dentro del recuadro.
 */
const conEnlacesFuera = (html: string) =>
  /<head[^>]*>/i.test(html) ? html.replace(/<head([^>]*)>/i, '<head$1><base target="_top">') : `<base target="_top">${html}`

/**
 * La carta en su hoja blanca, a su alto: sin barra de desplazamiento propia,
 * se lee como el resto de la página. `allow-same-origin` es para medirla; sin
 * `allow-scripts`, nada de lo que traiga se ejecuta.
 */
function Carta({ html, titulo }: { html: string; titulo: string }) {
  const marco = useRef<HTMLIFrameElement>(null)
  const observador = useRef<ResizeObserver | null>(null)
  const [alto, setAlto] = useState(640)

  useEffect(() => () => observador.current?.disconnect(), [])

  // Con `onLoad` y no con un efecto: React lo engancha antes de que el marco cargue.
  const alCargar = () => {
    const doc = marco.current?.contentDocument
    if (!doc?.documentElement) return
    const medir = () => setAlto(doc.documentElement.scrollHeight)
    medir()
    // La carta se recoloca al cambiar el ancho (girar el móvil): se vuelve a medir.
    observador.current?.disconnect()
    if (typeof ResizeObserver !== 'undefined') {
      observador.current = new ResizeObserver(medir)
      observador.current.observe(doc.body)
    }
  }

  return (
    <Box
      component="iframe"
      ref={marco}
      title={titulo}
      sandbox="allow-same-origin allow-top-navigation-by-user-activation"
      srcDoc={conEnlacesFuera(html)}
      onLoad={alCargar}
      sx={{ display: 'block', width: '100%', height: alto, border: 0, borderRadius: '8px', bgcolor: '#fff' }}
    />
  )
}

/**
 * «Tu cita», con lo mismo que en Procesión: cambiar de día y cancelar. Se
 * calcula con lo que hay ahora, no con lo que decía el correo: si ya recogió la
 * papeleta o canceló, no sale nada.
 */
function TuCita() {
  const [hecho, setHecho] = useState<string | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  const { data } = useQuery({ queryKey: CLAVE_MI_PROCESION, queryFn: miProcesion })
  const pendientes = (data?.salidas ?? []).flatMap((salida) => data!.fichas
    .filter((ficha) => {
      const { papeleta, solicitud } = ficha.porSalida[salida.salida]
      return !papeleta && solicitud?.cita && solicitud.cita.estado !== 'CANCELADA'
    })
    .map((ficha) => ({ salida, ficha })))
  // Tras cancelar la última, la tarjeta se va: el aviso de que se ha hecho se queda a la vista.
  if (pendientes.length === 0 && !hecho) return null

  return (
    <TarjetaCristal component="section" aria-label="Tu cita" sx={{ mt: 3, p: { xs: 2.5, md: 3 }, display: 'grid', gap: 2 }}>
      <Typography component="h2" sx={{ fontSize: 19, fontWeight: 600 }}>Tu cita</Typography>
      {hecho && <Alert severity="success" onClose={() => setHecho(null)}>{hecho}</Alert>}
      {fallo && <Alert severity="error" onClose={() => setFallo(null)}>{fallo}</Alert>}
      {pendientes.map(({ salida, ficha }) => {
        const cita = ficha.porSalida[salida.salida].solicitud!.cita!
        return (
          <Box key={`${salida.salida}-${ficha.id}`} sx={{ display: 'grid', gap: 1, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
            <Box>
              <Typography sx={{ fontWeight: 600 }}>{ficha.nombre} {ficha.apellidos}</Typography>
              <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
                {cita.estado === 'RESERVADA' ? `${salida.nombre} · ${dia(cita.turno)}, ${horas(cita.turno)}` : salida.nombre}
              </Typography>
            </Box>
            <AccionesDeLaCita ficha={ficha} salida={salida} onHecho={(m) => { setFallo(null); setHecho(m) }} onError={(m) => { setHecho(null); setFallo(m) }} />
          </Box>
        )
      })}
    </TarjetaCristal>
  )
}

/** Un aviso personal entero: la misma carta que le habría llegado por correo. */
export default function AvisoPersonalPage() {
  const id = Number(useParams().id)
  const { data, isPending, isError } = useQuery({
    queryKey: ['mis-avisos', 'personal', id],
    queryFn: () => miAvisoPersonal(id),
    enabled: Number.isInteger(id),
  })

  return (
    <>
      <Helmet>
        <title>{`${data ? `${data.asunto} | ` : ''}Avisos | ${site.nombreCorto}`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <SeccionAnimada sx={{ py: { xs: 4, md: 6 } }}>
        <ContenedorDePagina sx={{ maxWidth: 760 }}>
          <Box
            component={Link}
            to="/area-hermano/avisos"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, minHeight: 44, mb: 2, color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'text.primary' } }}
          >
            <ArrowBackIcon fontSize="small" /> Avisos
          </Box>

          {isPending && (
            <Box aria-busy="true" aria-label="Cargando el aviso">
              <Skeleton variant="text" width="70%" sx={{ fontSize: 40 }} />
              <Skeleton variant="text" width="30%" sx={{ mb: 3 }} />
              <Skeleton variant="rounded" height={480} />
            </Box>
          )}
          {isError && <Alert severity="error">No se ha podido cargar el aviso.</Alert>}

          {data && (
            <article>
              <Typography variant="h2" component="h1" sx={{ mb: 0.5, textWrap: 'balance' }}>{data.asunto}</Typography>
              <Typography sx={{ color: 'text.secondary', fontSize: 14, mb: 3 }}>{fechaDelAviso(data.enviadoEl)}</Typography>
              <Carta html={data.html} titulo={data.asunto} />
              {USOS_DE_LA_CITA.includes(data.uso) && <TuCita />}
            </article>
          )}
        </ContenedorDePagina>
      </SeccionAnimada>
    </>
  )
}
