import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Box, ButtonBase, Dialog, Typography, useMediaQuery } from '@mui/material'
import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import { GOLD, SERIF } from '../../features/inicio/estilos'
import { parrafosDe, type BloqueDetalles as Datos, type DetalleDeImagen } from '../../lib/api/contenido'
import { propsDeFoto } from '../../lib/fotoSubida'
import { useFotoQueFalla } from '../../hooks/useFotoQueFalla'
import { posicionDe } from '../../lib/encuadre'
import FotoAcercada from './FotoAcercada'
import { alfa, MARCA } from '../../theme/marca'

/** Lo que hay que deslizar el dedo para pasar de pieza (el mismo tope que la cronología una a una). */
const DESLIZ = 50
const FILETE = 'rgba(204, 196, 201, 0.22)'
/**
 * El velo de «Leer»: oscuro como el fondo de la web, sobre la foto. El texto
 * (#ece9e4) se lee con más de 12:1 aunque la foto de debajo sea blanca pura;
 * lo fija la prueba del bloque.
 */
export const VELO = 'rgba(14, 13, 15, 0.8)'
export const TEXTO_DEL_VELO = '#ece9e4'
/**
 * El ancho de la pieza sale del alto de la pantalla: la foto y el índice caben
 * enteros (en un portátil de 14" quedan ~550 px de alto y a 480 px de ancho la
 * foto pedía 600). Lo que se resta es la barra fija más el índice; las flechas
 * van a los lados (escritorio) o sobre la foto (móvil), no debajo, y por eso no
 * restan alto. En el móvil no hay índice y la barra es más baja.
 */
const ANCHO = {
  xs: 'clamp(220px, calc((100svh - 120px) * 0.8), 480px)',
  md: 'clamp(240px, calc((100svh - 176px) * 0.8), 480px)',
}

/**
 * El ajuar de la Sagrada titular, una pieza a la vez (09-12-2026): la foto a
 * 4:5 en el centro, las vecinas apagadas a los lados y el texto sobre la foto,
 * en un velo que sube con «Leer». La foto no cambia de tamaño nunca, así que
 * un texto de varios párrafos se lee dentro del velo (con su propio
 * desplazamiento) y la página no salta.
 *
 * La mecánica de pasar (flechas, teclado, dedo solo en táctil, «reducir
 * movimiento» con solo fundido) es la de `CronologiaUnaAUna`. Las flechas son
 * blancas y sin círculo: a los lados de la foto en escritorio y sobre ella en
 * el móvil; no hay contador de piezas. En el móvil «Leer» abre el texto a
 * pantalla completa, con las mismas flechas.
 *
 * Se anima solo con transform y opacidad: el velo y el cambio de pieza.
 */
export default function DetallesUnaAUna({ bloque, nivel }: { bloque: Datos; nivel: 'h2' | 'h3' }) {
  const reducir = useReducedMotion()
  const escritorio = useMediaQuery('(min-width: 900px)', { noSsr: true })
  const inicio = useRef<number | null>(null)
  const leer = useRef<HTMLButtonElement>(null)
  const tituloDelVelo = useRef<HTMLParagraphElement>(null)
  const devolverFoco = useRef(false)
  const idVelo = useId()
  const [activo, setActivo] = useState(0)
  const [sentido, setSentido] = useState(1)
  // Una sola marca para el velo de escritorio y para el diálogo del móvil: si
  // se estaba leyendo y se gira el móvil, se sigue leyendo.
  const [leyendo, setLeyendo] = useState(false)
  // La foto de la pieza a pantalla completa, sin acercar y sin pasar de pieza.
  const [ampliada, setAmpliada] = useState(false)
  const botonFoto = useRef<HTMLButtonElement>(null)
  const devolverFotoFoco = useRef(false)
  // Un deslizamiento acaba también en un «click» en algunos navegadores: este
  // marcador evita que pasar de pieza abra la foto.
  const deslizado = useRef(false)
  const total = bloque.detalles.length
  // El bloque puede llegar con menos piezas después de editarlo.
  const actual = Math.min(activo, total - 1)
  const pieza = bloque.detalles[actual]
  const { visible, alFallar } = useFotoQueFalla(pieza.foto.url)
  const parrafos = parrafosDe(pieza.texto)
  const hayTexto = parrafos.length > 0
  const velo = leyendo && hayTexto && visible

  const ir = (destino: number) => {
    if (destino < 0 || destino >= total || destino === actual) return
    setSentido(destino > actual ? 1 : -1)
    setActivo(destino)
  }
  // En círculo (09-12-2026, a petición del usuario): la primera pieza ya tiene
  // vecina a los dos lados y se puede empezar hacia cualquiera de ellos.
  const vuelta = (n: number) => (n + total) % total
  const pasar = (paso: 1 | -1) => {
    if (total < 2) return
    setSentido(paso)
    setActivo(vuelta(actual + paso))
  }
  // Con dos piezas la anterior y la siguiente son la misma: se enseña solo a la derecha.
  const anterior = total > 2 ? bloque.detalles[vuelta(actual - 1)] : undefined
  const siguiente = total > 1 ? bloque.detalles[vuelta(actual + 1)] : undefined
  const abrirFoto = () => { if (deslizado.current) { deslizado.current = false; return } setAmpliada(true) }
  const cerrarFoto = () => { devolverFotoFoco.current = true; setAmpliada(false) }
  const cerrar = () => { devolverFoco.current = true; setLeyendo(false) }
  const teclas = (e: KeyboardEvent) => {
    // Con la foto ampliada no se pasa de pieza, tampoco si la flecha llega antes de que el foco entre en el diálogo.
    if (ampliada) return
    if (e.key === 'ArrowRight') { pasar(1); e.preventDefault(); e.stopPropagation() }
    else if (e.key === 'ArrowLeft') { pasar(-1); e.preventDefault(); e.stopPropagation() }
    else if (e.key === 'Escape' && leyendo) { cerrar(); e.stopPropagation() }
  }
  // Solo el dedo: con el ratón se pasa con las flechas o pulsando los lados.
  const empieza = (e: PointerEvent) => { deslizado.current = false; if (e.pointerType !== 'mouse') inicio.current = e.clientX }
  const acaba = (e: PointerEvent) => {
    if (inicio.current === null) return
    const recorrido = e.clientX - inicio.current
    inicio.current = null
    if (Math.abs(recorrido) > DESLIZ) { deslizado.current = true; pasar(recorrido < 0 ? 1 : -1) }
  }
  const deslizar = { onPointerDown: empieza, onPointerUp: acaba, onPointerCancel: () => { inicio.current = null } }

  // Al abrir el velo el foco va a su título; al cerrarlo, de vuelta a «Leer».
  // Va en un efecto porque el velo cerrado es `inert` hasta que el render lo abre.
  // Sin desplazar la página: el foco solo cambia de sitio dentro de la pieza, y
  // dejar que el navegador la moviera hacía saltar la página al abrir y cerrar.
  useEffect(() => {
    if (velo && escritorio) tituloDelVelo.current?.focus({ preventScroll: true })
    else if (devolverFoco.current && escritorio) { devolverFoco.current = false; leer.current?.focus({ preventScroll: true }) }
  }, [velo, escritorio])

  return (
    <Box onKeyDown={teclas} sx={{ maxWidth: 1180, mx: 'auto' }}>
      {escritorio && (
        <Box component="ol" aria-label={bloque.titulo || 'Piezas del ajuar'} sx={{
          listStyle: 'none', m: 0, p: 0, mb: 3, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 3.5, rowGap: 1,
        }}>
          {bloque.detalles.map((d, i) => (
            <Box component="li" key={i}>
              <ButtonBase onClick={() => ir(i)} aria-current={i === actual ? 'step' : undefined} sx={{
                fontFamily: SERIF, fontSize: 18, py: 0.5, borderBottom: '1px solid transparent', transition: 'color .3s ease, border-color .3s ease',
                color: i === actual ? GOLD : 'text.secondary', borderBottomColor: i === actual ? GOLD : 'transparent',
                '&:hover': { color: 'text.primary' }, '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
              }}>
                {d.titulo}
              </ButtonBase>
            </Box>
          ))}
        </Box>
      )}

      <Box {...deslizar} sx={{
        '--ancho': ANCHO, display: 'grid', alignItems: 'center', justifyContent: 'center', touchAction: 'pan-y',
        gridTemplateColumns: { xs: '16px minmax(0, var(--ancho)) 16px', md: 'minmax(0, 1fr) 48px minmax(0, var(--ancho)) 48px minmax(0, 1fr)' }, columnGap: { xs: 0.5, md: 3.5 },
      }}>
        <Vecina pieza={anterior} donde="Anterior" onClick={() => pasar(-1)} />
        {escritorio && <FlechaBlanca lado="anterior" variante="lateral" onClick={() => pasar(-1)} desactivada={total < 2} />}
        {/* `clip` y no `hidden`: el velo cerrado espera debajo (translateY) y, con `hidden`, el marco se podía
            desplazar por dentro; al llevar el foco a «Leer» la foto se subía y dejaba una franja vacía. */}
        <Box aria-live="polite" sx={{ minWidth: 0, position: 'relative', aspectRatio: '4 / 5', overflow: 'clip', bgcolor: '#17151a' }}>
          <AnimatePresence mode="wait" initial={false} custom={sentido}>
            <m.div key={actual} style={{ position: 'absolute', inset: 0 }}
              initial={reducir ? { opacity: 0 } : { opacity: 0, x: 28 * sentido }}
              animate={{ opacity: 1, x: 0 }}
              // La salida, corta: mientras dura, el centro queda vacío.
              exit={reducir ? { opacity: 0, transition: { duration: 0.1 } } : { opacity: 0, x: -28 * sentido, transition: { duration: 0.14 } }}
              transition={{ duration: reducir ? 0.15 : 0.35, ease: [0.22, 1, 0.36, 1] }}>
              {visible ? (
                <>
                  <ButtonBase ref={botonFoto} onClick={abrirFoto} tabIndex={velo ? -1 : 0} aria-haspopup="dialog"
                    aria-label={`Ver la foto ampliada: ${pieza.titulo}`}
                    sx={{ position: 'absolute', inset: 0, display: 'block', cursor: 'zoom-in', '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: -4 } }}>
                  {/* Entera, no recortada (09-12-2026, decidido por el usuario): son piezas de orfebrería y
                      bordado, y el recorte a 4:5 cortaba la ráfaga o el corazón. Lo que sobra queda en el fondo
                      oscuro del marco. Solo si el CMS fija `acercar` en una pieza se ve la parte que interesa. */}
                  <FotoAcercada url={pieza.foto.url} alt={pieza.foto.alt} sizes="(min-width: 900px) 480px, 100vw" alFallar={alFallar}
                    x={pieza.encuadre?.x} y={pieza.encuadre?.y} acercar={pieza.encuadre?.acercar}
                    // Acercada mientras se lee, con transform y no con el tamaño: la foto no cambia de caja.
                    agrandada={velo && !reducir} transicion={reducir ? 'none' : 'transform .5s cubic-bezier(.22,1,.36,1)'} />
                  </ButtonBase>
                  <Box sx={{
                    position: 'absolute', left: 0, right: 0, bottom: 0, px: { xs: 2, md: 3 }, pb: { xs: 2, md: 3 }, pt: 9,
                    background: 'linear-gradient(180deg, transparent, rgba(14, 13, 15, 0.82))',
                    opacity: velo ? 0 : 1, transition: 'opacity .25s ease', pointerEvents: velo ? 'none' : 'auto',
                  }}>
                    <Typography component={nivel} sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: { xs: 24, md: 28 }, lineHeight: 1.1, color: TEXTO_DEL_VELO, m: 0 }}>
                      {pieza.titulo}
                    </Typography>
                    {hayTexto && (
                      <ButtonBase ref={leer} onClick={() => setLeyendo(true)} aria-expanded={velo} aria-controls={idVelo} tabIndex={velo ? -1 : 0} sx={{
                        mt: 1.5, px: 2.25, minHeight: 40, border: `1px solid ${GOLD}`, color: GOLD, fontSize: 13, letterSpacing: '0.18em', textTransform: 'uppercase',
                        bgcolor: alfa(MARCA.acento, 0.08), transition: 'background-color .3s ease',
                        '&:hover': { bgcolor: alfa(MARCA.acento, 0.2) }, '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
                      }}>
                        Leer
                      </ButtonBase>
                    )}
                  </Box>
                </>
              ) : (
                // Sin foto el texto se ve directamente, sin velo ni «Leer». En el móvil, con margen a los
                // lados para que las flechas, que van sobre el marco, no tapen las líneas.
                <Box sx={{ position: 'absolute', inset: 0, overflowY: 'auto', p: { xs: 2.5, md: 4 }, px: { xs: 7, md: 4 }, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <Typography component={nivel} sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: { xs: 26, md: 30 }, lineHeight: 1.1, mb: 2, color: TEXTO_DEL_VELO }}>{pieza.titulo}</Typography>
                  {parrafos.map((p, j) => (
                    <Typography key={j} sx={{ color: TEXTO_DEL_VELO, fontSize: 16, lineHeight: 1.7, mb: 1.5, '&:last-of-type': { mb: 0 } }}>{p}</Typography>
                  ))}
                </Box>
              )}
            </m.div>
          </AnimatePresence>

          {/* En el móvil las flechas van sobre la foto, por encima del degradado del pie; en escritorio, a los lados. */}
          {!escritorio && (
            <>
              <FlechaBlanca lado="anterior" variante="sobreFoto" onClick={() => pasar(-1)} desactivada={total < 2} />
              <FlechaBlanca lado="siguiente" variante="sobreFoto" onClick={() => pasar(1)} desactivada={total < 2} />
            </>
          )}

          {/* El velo: fuera de la pieza animada para que siga abierto al pasar de una a otra. */}
          {escritorio && visible && (
            <Box id={idVelo} role="region" aria-label={`${pieza.titulo}, texto`} aria-hidden={!velo} inert={!velo} sx={{
              position: 'absolute', inset: 0, bgcolor: VELO, backdropFilter: 'blur(8px)', overflowY: 'auto',
              transform: velo ? 'none' : reducir ? 'none' : 'translateY(100%)', opacity: velo ? 1 : reducir ? 0 : 1,
              visibility: velo ? 'visible' : 'hidden',
              // Al abrir, visible al momento: si la visibilidad también transcurre, empieza en `hidden` y el
              // foco que el efecto lleva al título se pierde. Al cerrar, se oculta cuando el velo ya ha bajado.
              transition: `${reducir ? 'opacity .15s ease' : 'transform .5s cubic-bezier(.22,1,.36,1)'}, visibility 0s ${velo ? '0s' : reducir ? '.15s' : '.5s'}`,
            }}>
              <ButtonBase onClick={cerrar} aria-label="Cerrar el texto" sx={{
                position: 'absolute', top: 12, right: 12, width: 44, height: 44, fontSize: 20, color: TEXTO_DEL_VELO,
                '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
              }}>
                <span aria-hidden="true">✕</span>
              </ButtonBase>
              <Box sx={{ minHeight: '100%', boxSizing: 'border-box', px: 4, py: 7, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <Typography ref={tituloDelVelo} tabIndex={-1} component="p" sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: 30, lineHeight: 1.1, color: TEXTO_DEL_VELO, outline: 'none' }}>{pieza.titulo}</Typography>
                <Box aria-hidden sx={{ width: 48, height: '1px', bgcolor: GOLD, my: 2.5 }} />
                {parrafos.map((p, j) => (
                  <Typography key={j} sx={{ color: TEXTO_DEL_VELO, fontSize: 16, lineHeight: 1.7, mb: 1.75, '&:last-of-type': { mb: 0 } }}>{p}</Typography>
                ))}
              </Box>
            </Box>
          )}
        </Box>
        {escritorio && <FlechaBlanca lado="siguiente" variante="lateral" onClick={() => pasar(1)} desactivada={total < 2} />}
        <Vecina pieza={siguiente} donde="Siguiente" onClick={() => pasar(1)} />
      </Box>

      {!escritorio && (
        // Abierto aunque la pieza a la que se pasa no tenga texto: se ve su título y se sigue pasando sin que el diálogo se cierre solo.
        <Dialog fullScreen open={leyendo} onClose={cerrar} disableRestoreFocus transitionDuration={reducir ? 0 : undefined}
          aria-labelledby={`${idVelo}-titulo`}
          // El foco vuelve a «Leer» cuando el diálogo ya se ha ido: antes, MUI aún lo tiene y lo suelta en el cuerpo al desmontarse.
          slotProps={{ paper: { sx: { bgcolor: '#0e0d0f', backgroundImage: 'none' } }, transition: { onExited: () => { if (devolverFoco.current) { devolverFoco.current = false; leer.current?.focus({ preventScroll: true }) } } } }}>
          <Box onKeyDown={teclas} {...deslizar} sx={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', touchAction: 'pan-y' }}>
            {visible && (
              // La foto de fondo, desenfocada y acercada: es decoración, el texto manda.
              <Box aria-hidden component="img" src={pieza.foto.url} alt="" sx={{
                position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: posicionDe(pieza.encuadre),
                filter: 'blur(18px)', transform: 'scale(1.15)',
              }} />
            )}
            <Box aria-hidden sx={{ position: 'absolute', inset: 0, bgcolor: VELO }} />
            <ButtonBase onClick={cerrar} aria-label="Cerrar el texto" sx={{
              position: 'absolute', top: 8, right: 8, zIndex: 1, width: 48, height: 48, fontSize: 22, color: TEXTO_DEL_VELO,
              '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
            }}>
              <span aria-hidden="true">✕</span>
            </ButtonBase>
            <Box sx={{ position: 'relative', flex: 1, minHeight: 0, overflowY: 'auto', px: 3, pt: 8, pb: 3 }}>
              <Typography id={`${idVelo}-titulo`} component="h2" sx={{ fontFamily: SERIF, fontWeight: 600, fontSize: 30, lineHeight: 1.1, color: TEXTO_DEL_VELO }}>{pieza.titulo}</Typography>
              <Box aria-hidden sx={{ width: 48, height: '1px', bgcolor: GOLD, my: 2.5 }} />
              {parrafos.map((p, j) => (
                <Typography key={j} sx={{ color: TEXTO_DEL_VELO, fontSize: 17, lineHeight: 1.7, mb: 1.75 }}>{p}</Typography>
              ))}
            </Box>
            <Box sx={{ position: 'relative', borderTop: `1px solid ${FILETE}`, py: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <FlechaBlanca lado="anterior" variante="barra" onClick={() => pasar(-1)} desactivada={total < 2} />
              <FlechaBlanca lado="siguiente" variante="barra" onClick={() => pasar(1)} desactivada={total < 2} />
            </Box>
          </Box>
        </Dialog>
      )}

      {/* La foto original a pantalla completa. Sin flechas: pasar de pieza solo se hace fuera. El diálogo
          está en el árbol de React de la pieza, y por eso se frenan aquí las flechas del teclado. */}
      <Dialog fullScreen open={ampliada} onClose={cerrarFoto} disableRestoreFocus transitionDuration={reducir ? 0 : undefined}
        // En el diálogo entero y no en su contenido: al abrirse, el foco lo tiene el papel de MUI, que está por fuera.
        onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation() }}
        aria-label={`Foto ampliada: ${pieza.titulo}`}
        slotProps={{ paper: { sx: { bgcolor: '#0e0d0f', backgroundImage: 'none' } }, transition: { onExited: () => { if (devolverFotoFoco.current) { devolverFotoFoco.current = false; botonFoto.current?.focus({ preventScroll: true }) } } } }}>
        <Box onClick={(e) => { if (e.target === e.currentTarget) cerrarFoto() }}
          sx={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', p: { xs: 1, md: 3 } }}>
          <ButtonBase onClick={cerrarFoto} aria-label="Cerrar" sx={{
            position: 'fixed', top: 8, right: 8, zIndex: 1, width: 48, height: 48, fontSize: 22, color: TEXTO_DEL_VELO, bgcolor: 'rgba(14, 13, 15, 0.6)',
            '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
          }}>
            <span aria-hidden="true">✕</span>
          </ButtonBase>
          {/* La original, entera: no lleva el `acercar` del CMS. `pinch-zoom` deja ampliar con dos dedos. */}
          <Box component="img" src={pieza.foto.url} alt={pieza.foto.alt} sx={{ display: 'block', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', touchAction: 'pinch-zoom' }} />
        </Box>
      </Dialog>
    </Box>
  )
}

/**
 * La pieza de al lado, apagada. En escritorio es su foto entera; en el móvil,
 * un borde de 16 px que deja ver que hay más. Sin vecina (un bloque de una o
 * dos piezas) el hueco se queda vacío para que la del centro no se mueva.
 */
function Vecina({ pieza, donde, onClick }: { pieza: DetalleDeImagen | undefined; donde: 'Anterior' | 'Siguiente'; onClick: () => void }) {
  const { visible, alFallar } = useFotoQueFalla(pieza?.foto.url)
  if (!pieza || !visible) return <Box aria-hidden />
  const izquierda = donde === 'Anterior'
  return (
    <ButtonBase onClick={onClick} aria-label={`${donde}: ${pieza.titulo}`} sx={{
      display: 'block', position: 'relative', overflow: 'hidden', opacity: 0.38, transition: 'opacity .3s ease',
      alignSelf: 'center', justifySelf: { md: izquierda ? 'end' : 'start' }, width: '100%', maxWidth: { md: 'calc(var(--ancho) * 0.625)' },
      aspectRatio: { md: '4 / 5' }, height: { xs: '80%', md: 'auto' },
      '&:hover': { opacity: 0.7 }, '&:focus-visible': { opacity: 0.7, outline: `2px solid ${GOLD}`, outlineOffset: 2 },
    }}>
      {/* En el móvil la foto se ancla al lado de la pieza central y asoma solo su borde. */}
      <Box component="img" {...propsDeFoto(pieza.foto.url, '300px', alFallar)} alt="" aria-hidden decoding="async" loading="lazy" sx={{
        // En escritorio, entera como la del centro; en el móvil, recortada, porque solo asoma su borde.
        position: 'absolute', top: 0, bottom: 0, width: { xs: 120, md: '100%' }, height: '100%',
        objectFit: { xs: 'cover', md: 'contain' }, objectPosition: { xs: posicionDe(pieza.encuadre), md: 'center' },
        ...(izquierda ? { right: 0 } : { left: 0 }),
      }} />
    </ButtonBase>
  )
}

/**
 * La flecha blanca, sin círculo. «lateral» va entre la foto y las vecinas
 * (escritorio); «sobreFoto» va dentro del marco de la foto (móvil), con una
 * sombra para que se vea también sobre fotos claras; «barra» es la del diálogo.
 */
function FlechaBlanca({ lado, variante, onClick, desactivada }: {
  lado: 'anterior' | 'siguiente'; variante: 'lateral' | 'sobreFoto' | 'barra'; onClick: () => void; desactivada: boolean
}) {
  const izquierda = lado === 'anterior'
  const lateral = variante === 'lateral'
  const sobreFoto = variante === 'sobreFoto'
  const pegada = sobreFoto ? { [izquierda ? 'left' : 'right']: 8 } : {}
  return (
    <ButtonBase aria-label={izquierda ? 'Pieza anterior' : 'Pieza siguiente'} onClick={onClick} disabled={desactivada} sx={{
      width: lateral ? 48 : 44, height: lateral ? 72 : 44, color: '#fff', opacity: 0.85, transition: 'opacity .3s ease',
      '&:hover': { opacity: 1 }, '&.Mui-disabled': { opacity: 0.3 },
      '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 2 },
      ...(sobreFoto && { position: 'absolute', top: '50%', mt: '-22px', zIndex: 2, filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.7))', ...pegada }),
    }}>
      <svg width={lateral ? 36 : 30} height={lateral ? 36 : 30} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth={lateral ? 1.25 : 1.5} aria-hidden="true">
        <path d={izquierda ? 'M15 4l-8 8 8 8' : 'M9 4l8 8-8 8'} />
      </svg>
    </ButtonBase>
  )
}
