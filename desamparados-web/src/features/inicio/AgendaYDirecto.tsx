import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Box, Typography, useMediaQuery, type SxProps, type Theme } from '@mui/material'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import ContenedorDePagina from '../../components/ContenedorDePagina'
import SeccionAnimada, { Revela } from '../../components/SeccionAnimada'
import { eventosDelCalendario, type EventoCalendario } from '../../lib/api/agenda'
import { useTextosPortada } from './useContenidoPortada'
import TextoDePortada from './TextoDePortada'
import AvisosDeInicio from './AvisosDeInicio'
import MiniCalendario from './MiniCalendario'
import ListaDeAgenda, { ListaDeAgendaEsqueleto } from './ListaDeAgenda'
import EnCarga from '../../components/esqueleto/EnCarga'
import { inicioDeMes, nombreDelMes, sumarMeses } from './agenda'
import { comienzoEnMadrid, diaDelCalendario, hoyDelCalendario } from '../../lib/horaDeMadrid'
import { AGENDA_LADO_A_LADO, CONSULTA_AGENDA_LADO_A_LADO, PAPEL, SERIF, TACTIL, TINTA, aPantalla, contenedorDePortada, enlaceBloque, k } from './estilos'
import { desktopMq } from '../../components/barra/estilos'
import { propsDeFoto } from '../../lib/fotoSubida'
import { useModulos } from '../../hooks/useModulos'

// El tope por página del servidor: sobra para los actos de un mes.
const ACTOS_POR_VENTANA = 100

/**
 * Al cambiar de mes la tarjeta no cambia de alto: guarda la mayor altura que ha tenido con este
 * ancho y solo la recalcula si cambia el ancho (girar el móvil, redimensionar). El alto mínimo se
 * escribe en el propio elemento para poder medir su altura natural cuando cambia el ancho.
 * Con el texto al lado (AGENDA_LADO_A_LADO) no hace nada: ahí la tarjeta tiene alto fijo y la
 * lista corre por dentro, y un alto mínimo guardado la dejaba grande al volver a un mes corto.
 */
function AlturaSostenida({ children, className, sx, cargando, activa }: { children: ReactNode; className?: string; sx?: SxProps<Theme>; cargando: boolean; activa: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const maximo = useRef(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!activa) { el.style.minHeight = ''; return }
    if (typeof ResizeObserver === 'undefined') return
    let ancho = -1
    const observador = new ResizeObserver(([entrada]) => {
      const { width } = entrada.contentRect
      if (width !== ancho) {
        ancho = width
        el.style.minHeight = ''
        maximo.current = el.offsetHeight
      } else {
        maximo.current = Math.max(maximo.current, el.offsetHeight)
      }
      el.style.minHeight = `${maximo.current}px`
    })
    observador.observe(el)
    return () => observador.disconnect()
  }, [activa])

  // Al llegar los actos se vuelve a medir desde cero: el esqueleto de carga es
  // más alto que una lista corta, y en el móvil la tarjeta se quedaba con un
  // hueco vacío de 300 px debajo del último acto.
  useEffect(() => {
    const el = ref.current
    if (!el || cargando || !activa) return
    el.style.minHeight = ''
    maximo.current = el.offsetHeight
    el.style.minHeight = `${maximo.current}px`
  }, [cargando, activa])

  return <Box ref={ref} className={className} sx={sx}>{children}</Box>
}

export default function AgendaYDirecto() {
  const textos = useTextosPortada()
  const ladoALado = useMediaQuery(CONSULTA_AGENDA_LADO_A_LADO)
  const { activos, activo } = useModulos()
  // La sección es la agenda: sin ella no se pinta ni se pide nada.
  // La lista llega en milisegundos y en esta instalación todo está encendido: mejor un
  // esqueleto mientras no se sabe que un hueco que luego crece.
  const apagado = activos !== null && !activo('agenda')
  // Hoy, los meses y los días de los actos son los de Madrid, se mire desde
  // donde se mire; a la API se le piden desde la medianoche de Madrid.
  const hoy = hoyDelCalendario()
  const [mesElegido, setMesElegido] = useState<Date | null>(null)
  // undefined: nadie ha tocado nada y se abre el próximo acto; null: el visitante lo ha cerrado.
  const [abierto, setAbierto] = useState<string | null | undefined>(undefined)

  // Una sola petición para lo primero que se ve: los próximos actos desde hoy.
  // El primero dice en qué mes se abre el calendario (así nunca arranca en un
  // mes vacío), y los actos de ese mes son el principio de esa misma lista:
  // van en orden y con el mismo tope. Antes eran dos peticiones
  // en cadena tras la de los módulos; ahora la otra solo sale al cambiar de mes.
  const proximo = useQuery({
    queryKey: ['home', 'agenda', 'proximos', hoy.getTime()],
    queryFn: () => eventosDelCalendario({ desde: comienzoEnMadrid(hoy), cuantos: ACTOS_POR_VENTANA }),
    enabled: activos !== null && activo('agenda'),
    retry: false,
    staleTime: 60_000,
  })
  const primero = proximo.data?.[0]
  const mesInicial = inicioDeMes(primero ? diaDelCalendario(primero.start) : hoy)
  const mes = mesElegido ?? mesInicial
  // La lista enseña solo el mes que se ve en el calendario: con los del mes siguiente
  // al lado, en enero salían actos de febrero y la gente se liaba. Se filtra también lo
  // que llega de la API porque su `to` es inclusivo: un acto a las 00:00 del día 1 del
  // mes siguiente entraría en la ventana.
  const delMes = (lista: EventoCalendario[], deMes: Date) => {
    const principio = comienzoEnMadrid(deMes).getTime()
    const fin = comienzoEnMadrid(sumarMeses(deMes, 1)).getTime()
    return lista.filter((e) => e.start.getTime() >= principio && e.start.getTime() < fin)
  }
  const iniciales = delMes(proximo.data ?? [], mesInicial)

  // Otro mes: solo ese mes, desde hoy (los actos pasados no se enseñan).
  const ventana = useQuery({
    queryKey: ['home', 'agenda', mes.getTime()],
    queryFn: () => eventosDelCalendario({
      desde: comienzoEnMadrid(mes.getTime() > hoy.getTime() ? mes : hoy),
      hasta: comienzoEnMadrid(sumarMeses(mes, 1)),
      cuantos: ACTOS_POR_VENTANA,
    }),
    enabled: proximo.isSuccess && mesElegido !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
  })

  // Mientras llega la del mes elegido, se queda a la vista la de antes.
  // Lo de antes (placeholder) se deja tal cual: filtrarlo por el mes nuevo lo vaciaría y
  // parpadearía el aviso de «no hay actos» mientras llega el mes elegido.
  const delMesElegido = ventana.data && !ventana.isPlaceholderData ? delMes(ventana.data, mes) : ventana.data
  const eventos = mesElegido === null ? iniciales : delMesElegido ?? iniciales
  const abiertoId = abierto === undefined ? eventos[0]?.id ?? null : abierto

  const cambiarMes = (salto: number) => {
    setMesElegido(sumarMeses(mes, salto))
    setAbierto(undefined)
  }
  const elegir = (evento: EventoCalendario) => setAbierto(evento.id)
  const alternar = (id: string) => setAbierto(id === abiertoId ? null : id)
  // La tarjeta sale siempre: el mes no depende del servidor. Lo que espera es
  // la lista, que lleva su esqueleto mientras llegan el próximo acto y los de
  // la ventana, y el aviso si no llegan.
  const reintentando = (proximo.isError || ventana.isError) && (proximo.isFetching || ventana.isFetching)
  // Al cambiar de mes no se vuelve al esqueleto: se queda lo de antes, velado, hasta que llega.
  const listaCargando = proximo.isPending || reintentando
  const otroMesLlegando = mesElegido !== null && (ventana.isPending || ventana.isPlaceholderData)
  const listaFallo = !listaCargando && (proximo.isError || ventana.isError)
  const reintentar = () => { void (proximo.isError ? proximo.refetch() : ventana.refetch()) }

  if (apagado) return null

  return (
    <SeccionAnimada
      id="agenda"
      cascada
      aria-labelledby="agenda-title"
      sx={{
        position: 'relative',
        isolation: 'isolate',
        // `clip` recorta la foto sin hacer de la sección un contenedor con scroll:
        // con `hidden`, un scrollIntoView dentro la desplazaba y asomaba una franja de foto.
        overflow: 'hidden',
        '@supports (overflow: clip)': { overflow: 'clip' },
        ...aPantalla,
        backgroundColor: TINTA,
      }}
    >
      {/* Bloque de foto a sangre con bordes rectos. La foto va detrás de la tarjeta:
          desenfocada y velada, sirve de ambiente sin competir con el calendario.
          Se cambia en el CMS; sin foto, el bloque queda sobre el fondo oscuro. */}
      {textos.agenda.imagenUrl && (
        // Un <img> y no un fondo por CSS: así lleva las copias de 640 y 1280.
        // Desenfocada y velada, con media ventana de ancho basta.
        <Box
          component="img"
          alt=""
          aria-hidden="true"
          {...propsDeFoto(textos.agenda.imagenUrl, '50vw')}
          sx={{
            position: 'absolute',
            top: '-16px',
            left: '-16px',
            width: 'calc(100% + 32px)',
            height: 'calc(100% + 32px)',
            maxWidth: 'none',
            zIndex: -2,
            objectFit: 'cover',
            objectPosition: 'center 55%',
            filter: 'blur(3px)',
          }}
        />
      )}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          zIndex: -1,
          background: {
            xs: 'rgba(7, 6, 8, 0.76)',
            md: 'linear-gradient(90deg, rgba(7, 6, 8, 0.9), rgba(7, 6, 8, 0.68) 45%, rgba(7, 6, 8, 0.55))',
          },
        }}
      />
      <ContenedorDePagina sx={contenedorDePortada}>
        {/* Texto y tarjeta, lado a lado solo desde 1200 px: entre 900 y 1200 el
            texto (300 px) y el calendario (280) dejaban a la lista unos 150 px, y
            cada título salía palabra por palabra. Ahí, el texto va encima. */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '300px 1fr' }, gap: { xs: 2.5, sm: 4, lg: 7 }, alignItems: 'start', '@media (max-width: 599.95px) and (max-height: 700px)': { gap: 1.5 }, [AGENDA_LADO_A_LADO]: { gridTemplateColumns: `${k(300)} 1fr`, gap: k(56) } }}>
          <Box>
            <Revela efecto="cortina">
              <Typography id="agenda-title" variant="h2" component="h2" sx={{ fontFamily: SERIF, color: '#fff', m: 0, [desktopMq]: { '&&': { fontSize: k(40) } } }}>
                <TextoDePortada anchos={['7em']}>{textos.agenda.titulo}</TextoDePortada>
              </Typography>
            </Revela>
            <Revela orden={1}>
              <Typography sx={{ mt: { xs: 1.5, md: 2.75 }, mb: { xs: 1.5, md: 3.5 }, maxWidth: 420, fontSize: 15, lineHeight: 1.7, color: '#e4e2df', '@media (max-width: 599.95px)': { fontSize: 14, lineHeight: 1.55 }, '@media (max-width: 599.95px) and (max-height: 700px)': { display: 'none' }, [desktopMq]: { mt: k(22), mb: k(28), maxWidth: k(420), fontSize: k(15) } }}>
                <TextoDePortada anchos={['26em', '22em', '12em']}>{textos.agenda.parrafo}</TextoDePortada>
              </Typography>
              <Box component={Link} to="/agenda" sx={{ ...enlaceBloque, [desktopMq]: { fontSize: k(15), '& svg': { fontSize: k(18) } } }}>
                <TextoDePortada anchos={['9em']}>{textos.agenda.enlace}</TextoDePortada> <ArrowForwardIcon />
              </Box>
            </Revela>
          </Box>

          {/* La tarjeta de papel es el objeto del bloque: crece al posarse. */}
          <Revela efecto="crecer" orden={2}>
            <AlturaSostenida
              cargando={listaCargando}
              activa={!ladoALado}
              className="home-papel"
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '280px 1fr' },
                // Siempre del mismo alto, a la escala de la pantalla: lo que no cabe, corre por dentro de la lista.
                [AGENDA_LADO_A_LADO]: { gridTemplateColumns: `${k(280)} 1fr`, height: k(470) },
                // En la tableta, el calendario más ancho para que cada día mida 44 px.
                [TACTIL]: { gridTemplateColumns: { xs: '1fr', sm: '340px 1fr' } },
                gridTemplateRows: { xs: 'auto 1fr', sm: '1fr' },
                backgroundColor: PAPEL,
                color: '#1b1c1a',
                boxShadow: '0 30px 60px -30px rgba(0, 0, 0, 0.9)',
              }}
            >
              <Box sx={{ boxShadow: { xs: 'inset 0 -1px 0 #e3dccf', sm: 'inset -1px 0 0 #e3dccf' } }}>
                <MiniCalendario
                  mes={mes}
                  hoy={hoy}
                  eventos={eventos}
                  abiertoId={abiertoId}
                  puedeRetroceder={mes.getTime() > inicioDeMes(hoy).getTime()}
                  onCambiarMes={cambiarMes}
                  onElegir={elegir}
                />
              </Box>
              <Box sx={{ minWidth: 0, opacity: otroMesLlegando ? 0.6 : 1, transition: 'opacity .2s ease', [AGENDA_LADO_A_LADO]: { display: 'flex', flexDirection: 'column', minHeight: 0 } }}>
                {listaCargando || listaFallo ? (
                  <EnCarga papel estado={listaFallo ? 'error' : 'cargando'} que="la agenda" alReintentar={reintentar} esqueleto={<ListaDeAgendaEsqueleto />} />
                ) : eventos.length === 0 ? (
                  <Box sx={{ p: { xs: 2, sm: 3 }, [desktopMq]: { p: k(24) } }}>
                    <AvisosDeInicio
                      claro
                      mensaje={`No hay actos publicados para ${nombreDelMes(mes, false).toLowerCase()}. Publicaremos aquí los nuevos encuentros.`}
                    />
                  </Box>
                ) : (
                  <ListaDeAgenda eventos={eventos} abiertoId={abiertoId} hoy={hoy} onAlternar={alternar} />
                )}
              </Box>
            </AlturaSostenida>
          </Revela>
        </Box>
      </ContenedorDePagina>
    </SeccionAnimada>
  )
}
