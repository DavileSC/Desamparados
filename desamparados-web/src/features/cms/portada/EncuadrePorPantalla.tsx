import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Box, Button, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { visuallyHidden } from '@mui/utils'
import { PANTALLAS, puntoEn, type EncuadresPortada, type Pantalla } from '../../../lib/api/portada'

interface Forma {
  nombre: string
  /** Para «Así se ve en…» y el nombre del control. */
  en: string
  /** Ancho entre alto de la cabecera en esa pantalla. */
  proporcion: number
  /** La vista de cómo queda, en píxeles. */
  vista: { ancho: number; alto: number; radio: number }
  medida: string
}

/**
 * Una pantalla corriente de cada tipo. La cabecera ocupa el alto entero menos
 * la barra (en el móvil y la tableta); en el PC, la pantalla entera. Con otras
 * medidas el corte cambia un poco, pero el punto elegido sigue a la vista.
 */
const FORMAS: Record<Pantalla, Forma> = {
  pc: { nombre: 'PC', en: 'el PC', proporcion: 1920 / 1080, vista: { ancho: 320, alto: 180, radio: 1 }, medida: 'Pantalla de 1920 × 1080' },
  tableta: { nombre: 'Tableta', en: 'la tableta', proporcion: 768 / 960, vista: { ancho: 216, alto: 270, radio: 1.5 }, medida: 'Tableta en vertical, 768 × 960' },
  movil: { nombre: 'Móvil', en: 'el móvil', proporcion: 390 / 780, vista: { ancho: 150, alto: 300, radio: 3 }, medida: 'Móvil corriente, 390 × 780' },
}

const acotar = (v: number) => Math.round(Math.min(100, Math.max(0, v)))

/**
 * Qué parte de una foto de la cabecera se ve en cada pantalla. En el PC la
 * cabecera es apaisada y en la tableta y el móvil, vertical: cada una corta la
 * foto por un sitio, y sin elegir la cara puede quedarse fuera. Se elige la
 * pantalla, se ve la foto entera con su marco y, al lado, cómo queda. El marco
 * se mueve pulsando o arrastrando sobre la foto, o con las flechas del
 * teclado. La pantalla que no se toca se ve como siempre.
 */
export default function EncuadrePorPantalla({ url, valor, onCambio }: { url: string; valor?: EncuadresPortada; onCambio: (encuadres: EncuadresPortada) => void }) {
  const id = useId()
  const [pantalla, setPantalla] = useState<Pantalla>('pc')
  const [proporcionFoto, setProporcionFoto] = useState<number | null>(null)
  const arrastrando = useRef(false)

  const forma = FORMAS[pantalla]
  const punto = puntoEn(valor, pantalla)
  const ajustada = Boolean(valor?.[pantalla])
  // El marco, en fracción de la foto. Si la foto es más ancha que la pantalla,
  // sobra por los lados; si es más alta, por arriba y abajo.
  const marco = proporcionFoto
    ? { ancho: Math.min(1, forma.proporcion / proporcionFoto), alto: Math.min(1, proporcionFoto / forma.proporcion) }
    : null
  const sinHolgura = marco !== null && marco.ancho >= 0.99 && marco.alto >= 0.99

  const poner = (x: number, y: number) => onCambio({ ...valor, [pantalla]: { x: acotar(x), y: acotar(y) } })

  const llevarAlPuntero = (e: PointerEvent<HTMLElement>) => {
    if (!marco || sinHolgura) return
    const caja = e.currentTarget.getBoundingClientRect()
    const cx = (e.clientX - caja.left) / caja.width
    const cy = (e.clientY - caja.top) / caja.height
    // El centro del marco va al puntero; el eje sin holgura se queda como está.
    poner(
      marco.ancho < 1 ? ((cx - marco.ancho / 2) / (1 - marco.ancho)) * 100 : punto.x,
      marco.alto < 1 ? ((cy - marco.alto / 2) / (1 - marco.alto)) * 100 : punto.y,
    )
  }

  const conTeclas = (e: KeyboardEvent<HTMLElement>) => {
    const paso = e.shiftKey ? 10 : 2
    const cambio: Record<string, [number, number]> = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }
    const d = cambio[e.key]
    if (!d) return
    e.preventDefault()
    poner(punto.x + d[0], punto.y + d[1])
  }

  const quitarAjuste = () => {
    const resto = { ...valor }
    delete resto[pantalla]
    onCambio(resto)
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 1.5 }}>
        <Typography id={`${id}-titulo`} variant="body2">Encuadre en cada pantalla</Typography>
        <ToggleButtonGroup exclusive size="small" value={pantalla} onChange={(_, p: Pantalla | null) => p && setPantalla(p)} aria-labelledby={`${id}-titulo`}>
          {PANTALLAS.map((p) => (
            <ToggleButton key={p} value={p} sx={{ px: 2, gap: 1 }}>
              {FORMAS[p].nombre}
              {/* El punto dice de un vistazo qué pantallas ya tienen su encuadre. */}
              {valor?.[p] && <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: 'primary.main' }}><Box component="span" sx={visuallyHidden}>, ajustada</Box></Box>}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'flex-start' } }}>
        <Box sx={{ flex: 1, minWidth: 0, maxWidth: 560 }}>
          <Box
            role="slider"
            tabIndex={0}
            aria-label={`Encuadre en ${forma.en}`}
            aria-describedby={`${id}-ayuda`}
            aria-valuetext={`${punto.x} % desde la izquierda, ${punto.y} % desde arriba`}
            aria-valuenow={punto.x}
            aria-valuemin={0}
            aria-valuemax={100}
            onKeyDown={conTeclas}
            onPointerDown={(e) => { arrastrando.current = true; e.currentTarget.setPointerCapture(e.pointerId); llevarAlPuntero(e) }}
            onPointerMove={(e) => { if (arrastrando.current) llevarAlPuntero(e) }}
            onPointerUp={() => { arrastrando.current = false }}
            onPointerCancel={() => { arrastrando.current = false }}
            sx={{
              position: 'relative', borderRadius: 1, overflow: 'hidden', lineHeight: 0, touchAction: 'none', userSelect: 'none',
              cursor: sinHolgura ? 'default' : 'crosshair',
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
            }}
          >
            <Box component="img" src={url} alt="" draggable={false}
              onLoad={(e) => { const i = e.currentTarget; if (i.naturalHeight) setProporcionFoto(i.naturalWidth / i.naturalHeight) }}
              sx={{ display: 'block', width: '100%', height: 'auto', pointerEvents: 'none' }} />
            {marco && !sinHolgura && (
              // Lo de fuera se vela con la sombra del propio marco, que no deja hueco entre los dos.
              <Box aria-hidden="true" data-testid="marco-pantalla" sx={{
                position: 'absolute', boxSizing: 'border-box', pointerEvents: 'none',
                left: `${(1 - marco.ancho) * punto.x}%`, top: `${(1 - marco.alto) * punto.y}%`,
                width: `${marco.ancho * 100}%`, height: `${marco.alto * 100}%`,
                border: '2px solid #fff', borderRadius: 0.5,
                boxShadow: '0 0 0 1px rgba(0,0,0,.4), 0 0 0 2000px rgba(12,11,13,.6)',
                transition: 'width .2s, height .2s',
              }} />
            )}
          </Box>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', minHeight: 44, mt: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              {ajustada ? 'Ajustada a mano.' : pantalla === 'pc' ? 'Sin ajustar: centrada, como siempre.' : 'Sin ajustar: como siempre.'}
            </Typography>
            {ajustada && <Button size="small" onClick={quitarAjuste}>Dejarla como siempre</Button>}
          </Stack>
          <Typography id={`${id}-ayuda`} variant="caption" component="p" color="text.secondary">
            {sinHolgura
              ? `Esta foto tiene la forma de la pantalla: en ${forma.en} se ve entera.`
              : 'Se ve solo lo que queda dentro del marco. Pulsa o arrastra sobre la foto para que quede a la vista la cara o lo importante; también se mueve con las flechas del teclado.'}
          </Typography>
        </Box>

        <Stack spacing={1} sx={{ alignItems: 'center', flex: 'none', minWidth: { md: 320 } }} aria-hidden="true">
          <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>Así se ve en {forma.en}</Typography>
          <Box sx={{ position: 'relative', width: forma.vista.ancho, height: forma.vista.alto, borderRadius: forma.vista.radio, overflow: 'hidden', border: '5px solid #1b1c1a', bgcolor: '#121113' }}>
            <Box component="img" src={url} alt="" data-testid="vista-pantalla"
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${punto.x}% ${punto.y}%`, transition: 'object-position .12s' }} />
            {/* El degradado de la cabecera de verdad: lo de abajo se oscurece y conviene saberlo. */}
            <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, #121113 0%, rgba(7,6,8,.6) 18%, transparent 45%)' }} />
          </Box>
          <Typography variant="caption" color="text.secondary">{forma.medida}</Typography>
        </Stack>
      </Stack>
    </Box>
  )
}
