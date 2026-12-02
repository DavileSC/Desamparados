import type { ReactNode } from 'react'
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { Box, Button, InputBase, Stack } from '@mui/material'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import { sitioDelVideo } from '../../../../../shared/video.mjs'
import { MARCA, alfa } from '../../../theme/marca'

/**
 * Las casillas del pie y de la descripción, dentro del editor: sin borde, para
 * que el pie se lea como pie y no como un formulario metido en el texto.
 * ProseMirror deja escribir en ellas porque son `input` (Tiptap no le pasa
 * esas teclas al documento).
 */
function Casilla({ valor, alCambiar, rotulo, ayuda, cursiva = false }: { valor: string; alCambiar: (v: string) => void; rotulo: string; ayuda: string; cursiva?: boolean }) {
  return (
    <InputBase
      value={valor}
      onChange={(e) => alCambiar(e.target.value)}
      placeholder={ayuda}
      inputProps={{ 'aria-label': rotulo, spellCheck: true, lang: 'es' }}
      fullWidth
      sx={{ fontSize: 13.5, color: 'text.secondary', fontStyle: cursiva ? 'italic' : 'normal', '& input': { py: 0.5 } }}
    />
  )
}

function Marco({ seleccionado, children, alQuitar, que }: { seleccionado: boolean; children: ReactNode; alQuitar: () => void; que: string }) {
  return (
    <NodeViewWrapper data-drag-handle="" style={{ margin: '0 0 18px' }}>
      <Box sx={{ position: 'relative', borderRadius: 2, outline: seleccionado ? `2px solid ${MARCA.acento}` : 'none', outlineOffset: 3 }}>
        {children}
        {seleccionado && (
          <Stack direction="row" sx={{ position: 'absolute', top: 8, right: 8 }}>
            <Button size="small" variant="contained" color="inherit" onClick={alQuitar} sx={{ bgcolor: 'background.paper', color: 'text.primary' }}>
              Quitar {que}
            </Button>
          </Stack>
        )}
      </Box>
    </NodeViewWrapper>
  )
}

export function VistaFotoConPie({ node, updateAttributes, selected, deleteNode }: NodeViewProps) {
  const { src, alt, pie } = node.attrs as { src: string; alt: string; pie: string }
  return (
    <Marco seleccionado={selected} alQuitar={deleteNode} que="la foto">
      <Box component="img" src={src} alt={alt} sx={{ display: 'block', width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 2, bgcolor: 'action.hover' }} />
      <Casilla valor={pie} alCambiar={(v) => updateAttributes({ pie: v })} rotulo="Pie de la foto" ayuda="Escribe un pie (opcional): qué se ve, de quién es la foto…" cursiva />
      {(selected || !alt) && (
        <Casilla valor={alt} alCambiar={(v) => updateAttributes({ alt: v })} rotulo="Descripción de la foto" ayuda="Descripción para quien no ve la foto (no sale en la web)" />
      )}
    </Marco>
  )
}

export function VistaVideo({ node, updateAttributes, selected, deleteNode }: NodeViewProps) {
  const { url, portada, alt, pie } = node.attrs as { url: string; portada: string; alt: string; pie: string }
  const sitio = sitioDelVideo(url)
  return (
    <Marco seleccionado={selected} alQuitar={deleteNode} que="el vídeo">
      <Box sx={{ position: 'relative', aspectRatio: '16 / 9', borderRadius: 2, overflow: 'hidden', bgcolor: '#000' }}>
        {portada && <Box component="img" src={portada} alt={alt} sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.6 }} />}
        <Box aria-hidden sx={{ position: 'absolute', inset: 0, m: 'auto', width: 64, height: 64, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: alfa(MARCA.principal, 0.9), color: '#fff' }}>
          <PlayArrowRoundedIcon sx={{ fontSize: 38 }} />
        </Box>
        <Box component="span" sx={{ position: 'absolute', left: 12, bottom: 10, fontSize: 12, color: '#fff', bgcolor: 'rgba(0,0,0,.6)', px: 1, py: 0.25, borderRadius: 1 }}>
          {sitio ? `${sitio} · se carga al pulsar` : 'Vídeo subido · se carga al pulsar'}
        </Box>
      </Box>
      <Casilla valor={pie} alCambiar={(v) => updateAttributes({ pie: v })} rotulo="Pie del vídeo" ayuda="Escribe un pie (opcional)" cursiva />
    </Marco>
  )
}
