import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import { ALTO_BARRA_ESCRITORIO } from '../../components/barra/estilos'
import { ENCUADRE_POR_DEFECTO, posicionDeFoco, useProporcionDeFoto, type FocoDeCabecera } from '../../components/bloques/cabecera'

const limitar = (valor: number) => Math.round(Math.min(100, Math.max(0, valor)))

/** Ancho de la banda de escritorio con el que se mide la barra (la de la web a 1920 px). */
const ANCHO_ESCRITORIO = 1920

/**
 * Una vista previa del recorte, con el MISMO cálculo que la web: la caja es un
 * contenedor (`container-type: size`) y la barra, si tapa algo, se mide en la
 * misma escala que la banda.
 */
function VistaDelRecorte({ foto, foco, proporcion, encuadre, banda, conBarra }: {
  foto: string
  foco: FocoDeCabecera | null
  proporcion: number | null
  encuadre: number
  banda: string
  conBarra: boolean
}) {
  const barra = conBarra ? `calc(${ALTO_BARRA_ESCRITORIO} / ${ANCHO_ESCRITORIO} * 100cqw)` : '0px'
  const objectPosition = foco && proporcion ? posicionDeFoco(foco, proporcion, barra) : `50% ${encuadre}%`
  return (
    <Box sx={{ position: 'relative', width: '100%', aspectRatio: banda, containerType: 'size', overflow: 'hidden', borderRadius: 0.5, bgcolor: 'action.hover' }}>
      <Box component="img" src={foto} alt="" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition }} />
      {conBarra && (
        <Box
          data-testid="franja-de-la-barra"
          aria-hidden
          sx={{
            position: 'absolute', top: 0, left: 0, right: 0, height: `calc(${ALTO_BARRA_ESCRITORIO} / ${ANCHO_ESCRITORIO} * 100cqw)`,
            bgcolor: 'rgba(7, 6, 8, 0.72)', borderBottom: '1px solid rgba(255, 255, 255, 0.4)',
          }}
        />
      )}
    </Box>
  )
}

/**
 * Dónde está la cara en la foto de la cabecera. Se pulsa sobre la foto (o se
 * usan las flechas) y la web recorta para que ese punto quede siempre a la
 * vista, bajo la barra, en cualquier pantalla. Debajo, el resultado en
 * escritorio y en móvil. Sin punto, la cabecera se recorta como antes
 * (`encuadre`).
 */
export default function SelectorDeFoco({ foto, foco, encuadre = ENCUADRE_POR_DEFECTO, onCambio }: {
  foto: string
  foco: FocoDeCabecera | null | undefined
  /** El encuadre de siempre, que manda mientras no haya punto. */
  encuadre?: number
  onCambio: (foco: FocoDeCabecera | null) => void
}) {
  const marco = useRef<HTMLDivElement>(null)
  const { proporcion, ref, alCargar } = useProporcionDeFoto(foto)
  const punto = foco ?? null

  const marcar = (e: PointerEvent<HTMLDivElement>) => {
    const caja = marco.current?.getBoundingClientRect()
    if (!caja || caja.width === 0 || caja.height === 0) return
    onCambio({ x: limitar(((e.clientX - caja.left) / caja.width) * 100), y: limitar(((e.clientY - caja.top) / caja.height) * 100) })
  }

  const mover = (e: KeyboardEvent<HTMLDivElement>) => {
    const paso = e.shiftKey ? 10 : 1
    const salto = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key]
    if (!salto) return
    e.preventDefault()
    const base = punto ?? { x: 50, y: 50 }
    onCambio({ x: limitar(base.x + salto[0]), y: limitar(base.y + salto[1]) })
  }

  return (
    <Stack spacing={1.5}>
      <Typography id="foco-cabecera" variant="body2">Dónde está la cara</Typography>
      <Typography variant="caption" component="p" color="text.secondary">
        Pulsa sobre la foto, o usa las flechas (con Mayús, de diez en diez). La web recorta para que ese punto se vea siempre, también bajo la barra.
      </Typography>
      <Box
        ref={marco}
        role="group"
        tabIndex={0}
        aria-labelledby="foco-cabecera"
        aria-describedby="foco-cabecera-valor"
        data-testid="marco-foco"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); marcar(e) }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) marcar(e) }}
        onKeyDown={mover}
        // Del tamaño exacto de la foto: si el marco fuera más ancho, el punto no caería donde se ve.
        sx={{
          position: 'relative', alignSelf: 'center', width: 'fit-content', maxWidth: '100%', lineHeight: 0, cursor: 'crosshair', touchAction: 'none', userSelect: 'none',
          borderRadius: 1, overflow: 'hidden', border: '1px solid', borderColor: 'divider',
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
        }}
      >
        <Box component="img" ref={ref} onLoad={alCargar} src={foto} alt="" draggable={false} sx={{ display: 'block', width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: 260 }} />
        {punto && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute', left: `${punto.x}%`, top: `${punto.y}%`, width: 26, height: 26, transform: 'translate(-50%, -50%)',
              borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 0 0 2px rgba(0, 0, 0, 0.55), inset 0 0 0 2px rgba(0, 0, 0, 0.35)', pointerEvents: 'none',
            }}
          />
        )}
      </Box>
      <Typography id="foco-cabecera-valor" variant="caption" component="p" color="text.secondary" aria-live="polite">
        {punto ? `Marcado a ${punto.x} % del ancho y ${punto.y} % del alto.` : 'Sin marcar: la foto se recorta por su altura, como hasta ahora.'}
      </Typography>

      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-end' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">Escritorio (la franja es la barra)</Typography>
          <VistaDelRecorte foto={foto} foco={punto} proporcion={proporcion} encuadre={encuadre} banda="1920 / 720" conBarra />
        </Box>
        <Box sx={{ flex: '0 0 28%', minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">Móvil</Typography>
          <VistaDelRecorte foto={foto} foco={punto} proporcion={proporcion} encuadre={encuadre} banda="390 / 500" conBarra={false} />
        </Box>
      </Box>
      <Typography variant="caption" component="p" color="text.secondary">
        En el móvil la barra va aparte, encima de la foto, y no la tapa.
      </Typography>

      <Button size="small" color="inherit" disabled={!punto} onClick={() => onCambio(null)} sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}>
        Quitar el punto
      </Button>
    </Stack>
  )
}
