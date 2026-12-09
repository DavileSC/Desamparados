import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { Box, ButtonBase, Typography } from '@mui/material'
import { keyframes } from '@mui/material/styles'
import { useReducedMotion } from 'framer-motion'
import { GOLD, SERIF } from '../../features/inicio/estilos'
import { parrafosDe, type BloqueCalendarioDePared as Datos } from '../../lib/api/contenido'
import { propsDeFoto } from '../../lib/fotoSubida'
import { useFotoQueFalla } from '../../hooks/useFotoQueFalla'
import { ALTO_BARRA_ESCRITORIO, desktopMq } from '../barra/estilos'
import { FONDO_VINO } from './BandaDeFondo'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Cada cuánto pasa solo de mes. */
export const ESPERA_MS = 8000
/** Lo que dura apagarse y lo que dura encenderse: el cambio de mes es un fundido lento. */
export const FUNDIDO_MS = 600
/** Lo que hay que deslizar el dedo para pasar de mes (el mismo tope que el ajuar). */
const DESLIZ = 50
const COLUMNA = '#0e0d0f'
const TEXTO = '#ece9e4'
const TEXTO_SUAVE = 'rgba(236, 233, 228, 0.78)'
const RADIO = 11
const VUELTA = 2 * Math.PI * RADIO

const cerrar = keyframes`from { stroke-dashoffset: ${VUELTA} } to { stroke-dashoffset: 0 }`

/** Lo que se lleva la barra fija: la del móvil (Toolbar de MUI) y la de escritorio de dos pisos. */
const ALTO = {
  xs: 'max(560px, calc(100svh - 56px))',
  sm: 'max(560px, calc(100svh - 64px))',
}
const ALTO_ESCRITORIO = `max(440px, calc(100svh - ${ALTO_BARRA_ESCRITORIO}px))`

/**
 * «Un año en el Grupo», un mes cada vez y a toda la pantalla (09-12-2026): la
 * foto entera sobre sí misma desenfocada, a un lado, y el texto del mes en una
 * columna de 400 px al otro. Los meses van en círculo y pasan solos cada 8
 * segundos, con un anillo que se cierra y un botón de pausa.
 *
 * Lo que para el reloj: la pausa a mano, el ratón encima, el foco dentro y la
 * pestaña oculta. Con «reducir movimiento» no pasa solo y el cambio es
 * inmediato. Mientras pasa solo no se anuncia cada cambio (`aria-live` apagado);
 * parado, sí.
 *
 * Lo que se anima es la opacidad del fundido; el anillo, una línea de 22 px, es
 * lo único que usa otra propiedad (el trazo), porque no hay transform que lo
 * dibuje.
 */
export default function CalendarioUnMes({ bloque }: { bloque: Datos }) {
  const reducir = !!useReducedMotion()
  const total = bloque.meses.length
  // `actual` es el mes al que se va; `mostrado`, el que se ve. Se separan 0,6 s
  // para que el viejo se apague antes de que entre el nuevo.
  const [actual, setActual] = useState(0)
  const [mostrado, setMostrado] = useState(0)
  const [pausado, setPausado] = useState(false)
  // El ratón solo cuenta sobre la columna del texto (donde se lee); el foco, solo el del teclado.
  const [encima, setEncima] = useState(false)
  const [foco, setFoco] = useState(false)
  const [oculta, setOculta] = useState(() => typeof document !== 'undefined' && document.hidden)
  const inicio = useRef<number | null>(null)

  const corriendo = !pausado && !encima && !foco && !oculta && !reducir && total > 1

  useEffect(() => {
    const alCambiar = () => setOculta(document.hidden)
    document.addEventListener('visibilitychange', alCambiar)
    return () => document.removeEventListener('visibilitychange', alCambiar)
  }, [])

  useEffect(() => {
    if (!corriendo) return
    const reloj = setTimeout(() => setActual((a) => (a + 1) % total), ESPERA_MS)
    return () => clearTimeout(reloj)
  }, [corriendo, actual, total])

  useEffect(() => {
    if (mostrado === actual) return
    if (reducir) { setMostrado(actual); return }
    const reloj = setTimeout(() => setMostrado(actual), FUNDIDO_MS)
    return () => clearTimeout(reloj)
  }, [actual, mostrado, reducir])

  const pasar = (paso: 1 | -1) => { if (total > 1) setActual((a) => (a + paso + total) % total) }
  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { pasar(1); e.preventDefault() }
    else if (e.key === 'ArrowLeft') { pasar(-1); e.preventDefault() }
  }
  // Solo el dedo: con el ratón se pasa con las flechas.
  const empieza = (e: PointerEvent) => { if (e.pointerType !== 'mouse') inicio.current = e.clientX }
  const acaba = (e: PointerEvent) => {
    if (inicio.current === null) return
    const recorrido = e.clientX - inicio.current
    inicio.current = null
    if (Math.abs(recorrido) > DESLIZ) pasar(recorrido < 0 ? 1 : -1)
  }
  // Un clic con el ratón también da foco a un botón, y eso no es leer con calma: solo para el
  // foco que llega por teclado, y nunca el del propio botón de pausa (si no, «Seguir» no seguiría).
  const entra = (e: FocusEvent) => {
    const el = e.target as HTMLElement
    if (el.dataset.pausa !== undefined) { setFoco(false); return }
    let delTeclado = true
    try { delTeclado = el.matches(':focus-visible') } catch { /* un navegador que no lo entienda: se trata como teclado */ }
    setFoco(delTeclado)
  }
  const sale = (e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFoco(false) }

  const hay = Math.min(mostrado, total - 1)
  const mes = bloque.meses[hay]
  const { visible: conFoto, alFallar } = useFotoQueFalla(mes.foto)
  const apagado = actual !== mostrado
  const fundido = reducir ? 'none' : `opacity ${FUNDIDO_MS}ms ease`
  const parrafos = parrafosDe(mes.relato ?? '')
  const titulo = mes.titulo.trim()

  return (
    <Box role="group" aria-roledescription="carrusel" aria-label={bloque.titulo || 'Un año en el Grupo'}
      onKeyDown={teclas} onPointerDown={empieza} onPointerUp={acaba} onPointerCancel={() => { inicio.current = null }}
      onFocus={entra} onBlur={sale}
      sx={{
        height: ALTO, [desktopMq]: { height: ALTO_ESCRITORIO }, display: { xs: 'flex', md: 'grid' }, flexDirection: 'column', gridTemplateColumns: { md: 'minmax(0, 1fr) 400px' },
        touchAction: 'pan-y', bgcolor: FONDO_VINO, overflow: 'hidden',
      }}>
      <Box sx={{ position: 'relative', flex: 'none', height: { xs: 400, md: 'auto' }, minHeight: 0, overflow: 'hidden', bgcolor: FONDO_VINO }}>
        <Box sx={{ position: 'absolute', inset: 0, opacity: apagado ? 0 : 1, transition: fundido }}>
          {conFoto ? (
            <>
              {/* La misma foto, desenfocada y oscurecida, rellena lo que la entera no cubre. */}
              <Box aria-hidden component="img" src={mes.foto} alt="" decoding="async" sx={{
                position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px) brightness(0.45)', transform: 'scale(1.15)',
              }} />
              <Box component="img" {...propsDeFoto(mes.foto, '(min-width: 900px) 70vw, 100vw', alFallar)} alt={mes.fotoAlt} decoding="async" sx={{
                position: 'relative', display: 'block', width: '100%', height: '100%', objectFit: 'contain',
              }} />
            </>
          ) : (
            <Box aria-hidden sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <Typography component="span" sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: { xs: 56, md: 'clamp(72px, 12vw, 180px)' }, lineHeight: 1, color: 'rgba(236, 233, 228, 0.1)' }}>
                {MESES[hay]}
              </Typography>
            </Box>
          )}
        </Box>
        {total > 1 && (
          <>
            <Flecha lado="anterior" onClick={() => pasar(-1)} />
            <Flecha lado="siguiente" onClick={() => pasar(1)} />
          </>
        )}
      </Box>

      <Box onMouseEnter={() => setEncima(true)} onMouseLeave={() => setEncima(false)} sx={{
        flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: COLUMNA,
        borderTop: { xs: `1px solid ${GOLD}`, md: 'none' }, borderLeft: { md: `1px solid ${GOLD}` },
      }}>
        <Box aria-live={corriendo ? 'off' : 'polite'} sx={{
          flex: 1, minHeight: 0, overflowY: 'auto', px: { xs: 3, md: 4 }, pt: { xs: 2.5, md: 4 }, pb: 2,
          opacity: apagado ? 0 : 1, transition: fundido,
        }}>
          {bloque.titulo !== '' && (
            <Typography component="p" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase', color: GOLD, m: 0 }}>{bloque.titulo}</Typography>
          )}
          <Typography component="h3" sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: { xs: 36, md: 44 }, lineHeight: 1.05, color: TEXTO, mt: 1 }}>{MESES[hay]}</Typography>
          <Box aria-hidden sx={{ width: 48, height: '1px', bgcolor: GOLD, my: 2 }} />
          {titulo !== '' && (
            <Typography component="p" sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: { xs: 21, md: 24 }, lineHeight: 1.2, color: mes.tono === 'destacado' ? GOLD : TEXTO, m: 0 }}>{titulo}</Typography>
          )}
          {mes.texto !== '' && (
            <Typography component="p" sx={{ fontSize: 16, lineHeight: 1.6, color: TEXTO_SUAVE, mt: 1 }}>{mes.texto}</Typography>
          )}
          {parrafos.map((p, j) => (
            <Typography key={j} sx={{ fontSize: 16, lineHeight: 1.7, color: TEXTO, mt: j === 0 ? 2 : 1.5 }}>{p}</Typography>
          ))}
        </Box>
        {!reducir && total > 1 && (
          <Box sx={{ flex: 'none', px: { xs: 3, md: 4 }, py: 1.5, borderTop: '1px solid rgba(204, 196, 201, 0.22)', display: 'flex', justifyContent: { xs: 'center', md: 'flex-start' } }}>
            <ButtonBase onClick={() => setPausado((p) => !p)} aria-pressed={pausado} data-pausa sx={{
              gap: 1.25, minHeight: 44, pr: 1, color: TEXTO, fontSize: 13, letterSpacing: '0.16em', textTransform: 'uppercase',
              '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
            }}>
              <Anillo clave={actual} corriendo={corriendo} pausado={pausado} />
              {pausado ? 'Seguir' : 'Pausa'}
            </ButtonBase>
          </Box>
        )}
      </Box>
    </Box>
  )
}

/** El anillo: se cierra en 8 s y vuelve a empezar cada vez que cambia el mes (la clave) o se reanuda. */
function Anillo({ clave, corriendo, pausado }: { clave: number; corriendo: boolean; pausado: boolean }) {
  return (
    <svg width={28} height={28} viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <circle cx={14} cy={14} r={RADIO} fill="none" stroke="rgba(236, 233, 228, 0.22)" strokeWidth={1.5} />
      <Box component="circle" key={`${clave}-${corriendo}`} cx={14} cy={14} r={RADIO} fill="none" stroke={GOLD} strokeWidth={1.5}
        strokeDasharray={VUELTA} strokeDashoffset={corriendo ? VUELTA : 0}
        sx={{ transform: 'rotate(-90deg)', transformOrigin: '14px 14px', animation: corriendo ? `${cerrar} ${ESPERA_MS}ms linear forwards` : 'none' }} />
      {pausado
        ? <path d="M11 9.5v9l7.5-4.5z" fill="currentColor" />
        : <path d="M11 9.5v9M17 9.5v9" stroke="currentColor" strokeWidth={1.75} strokeLinecap="butt" />}
    </svg>
  )
}

/** La flecha blanca, sin círculo, a un lado de la foto (en el móvil, sobre su borde). */
function Flecha({ lado, onClick }: { lado: 'anterior' | 'siguiente'; onClick: () => void }) {
  const izquierda = lado === 'anterior'
  return (
    <ButtonBase aria-label={izquierda ? 'Mes anterior' : 'Mes siguiente'} onClick={onClick} sx={{
      position: 'absolute', top: '50%', mt: '-36px', [izquierda ? 'left' : 'right']: { xs: 4, md: 16 }, zIndex: 2, width: { xs: 44, md: 48 }, height: 72,
      color: '#fff', opacity: 0.85, transition: 'opacity .3s ease', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.7))',
      '&:hover': { opacity: 1 }, '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
    }}>
      <svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.25} aria-hidden="true">
        <path d={izquierda ? 'M15 4l-8 8 8 8' : 'M9 4l8 8-8 8'} />
      </svg>
    </ButtonBase>
  )
}
