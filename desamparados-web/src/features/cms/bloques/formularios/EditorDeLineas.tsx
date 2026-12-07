import { Box, Button, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import topes from '../../../../../../shared/topes-contenido.json'
import presentacion from '../../../../../../shared/presentacion-de-bloques.json'
import { COLORES_DE_MUESTRA } from '../../../../components/bloques/datos'
import { intercambiar } from './comunes'
import { useSeguirAlMover } from '../../useSeguirAlMover'
import type { ColorDeMuestra, LineaDatos } from '../../../../lib/api/contenido'

const COLORES = presentacion.coloresDeMuestra as ColorDeMuestra[]
/** El nombre de cada color en la lista: «marron» se guarda sin tilde, pero se lee con ella. */
const NOMBRE_DE_COLOR: Partial<Record<ColorDeMuestra, string>> = { marron: 'Marrón' }
const nombreDeColor = (c: ColorDeMuestra) => NOMBRE_DE_COLOR[c] ?? c.charAt(0).toUpperCase() + c.slice(1)

const LINEA_NUEVA = { etiqueta: '', valor: '' }

/**
 * Las líneas de concepto y valor: las del bloque de datos y las de la tarjeta
 * del bloque de contacto. Las reglas son las mismas salvo el mínimo: un bloque
 * de datos sin líneas no pinta nada, pero la tarjeta de contacto sin líneas
 * simplemente no sale y el formulario ocupa todo el ancho.
 */
export default function EditorDeLineas({ lineas, onCambio, minimo, conNota = false, conColor = false, ayudaNota }: {
  lineas: LineaDatos[]
  onCambio: (lineas: LineaDatos[]) => void
  minimo: 0 | 1
  /** La aclaración bajo el valor: solo la pintan la ficha, la franja y las horas, así que solo se pide ahí. */
  conNota?: boolean
  /** El color de la muestra: solo lo pintan las «muestras». */
  conColor?: boolean
  /** La ayuda bajo la aclaración, si en esa disposición hace algo más que aclarar. */
  ayudaNota?: string
}) {
  // Por posición, como las claves de la lista: se sigue el sitio al que llega.
  const { fila, seguir } = useSeguirAlMover<number>()
  const cambiar = (indice: number, campo: 'etiqueta' | 'valor' | 'nota' | 'color', texto: string) =>
    onCambio(lineas.map((l, i) => (i === indice ? { ...l, [campo]: texto } : l)))

  const anadir = () => onCambio([...lineas, { ...LINEA_NUEVA }])
  const quitar = (indice: number) => onCambio(lineas.filter((_, i) => i !== indice))

  // Los dos límites son los del esquema del servidor, que lee el mismo JSON.
  const sobranParaQuitar = lineas.length > minimo
  const cabenMas = lineas.length < topes.lineasPorBloque

  return (
    <Stack spacing={2}>
      {lineas.map((linea, indice) => (
        <Stack key={indice} ref={fila(indice)} direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'flex-start' } }}>
          <TextField label={`Concepto ${indice + 1}`} value={linea.etiqueta}
            onChange={(e) => cambiar(indice, 'etiqueta', e.target.value)} size="small" fullWidth
            slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
          <TextField label="Valor" value={linea.valor}
            onChange={(e) => cambiar(indice, 'valor', e.target.value)} size="small" fullWidth
            slotProps={{ htmlInput: { maxLength: topes.lugar } }} />
          {conNota && (
            <TextField label="Aclaración" value={linea.nota ?? ''} helperText={ayudaNota ?? 'Opcional, en pequeño bajo el valor.'}
              onChange={(e) => cambiar(indice, 'nota', e.target.value)} size="small" fullWidth
              slotProps={{ htmlInput: { maxLength: topes.descripcion } }} />
          )}
          {conColor && (
            <TextField select label="Color" value={linea.color ?? ''} size="small" sx={{ minWidth: { md: 150 } }}
              onChange={(e) => cambiar(indice, 'color', e.target.value)}>
              <MenuItem value="">Sin color</MenuItem>
              {COLORES.map((c) => (
                <MenuItem key={c} value={c}>
                  <Box component="span" aria-hidden sx={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', mr: 1, verticalAlign: '-2px', backgroundColor: COLORES_DE_MUESTRA[c], border: '1px solid rgba(128,128,128,.5)' }} />
                  {nombreDeColor(c)}
                </MenuItem>
              ))}
            </TextField>
          )}
          {/* Los tres botones juntos; en el móvil, debajo de los campos y a la derecha. */}
          <Stack direction="row" sx={{ alignSelf: { xs: 'flex-end', md: 'flex-start' } }}>
            <Tooltip title="Subir"><span>
              <IconButton size="small" aria-label={`Subir la línea ${indice + 1}`} disabled={indice === 0}
                onClick={() => { onCambio(intercambiar(lineas, indice, indice - 1)); seguir(indice - 1) }}>
                <ArrowUpwardIcon fontSize="small" />
              </IconButton>
            </span></Tooltip>
            <Tooltip title="Bajar"><span>
              <IconButton size="small" aria-label={`Bajar la línea ${indice + 1}`} disabled={indice === lineas.length - 1}
                onClick={() => { onCambio(intercambiar(lineas, indice, indice + 1)); seguir(indice + 1) }}>
                <ArrowDownwardIcon fontSize="small" />
              </IconButton>
            </span></Tooltip>
            <Tooltip title={sobranParaQuitar ? 'Quitar' : 'El bloque necesita al menos una línea'}><span>
              <IconButton size="small" color="error" aria-label={`Quitar la línea ${indice + 1}`}
                disabled={!sobranParaQuitar} onClick={() => quitar(indice)}>
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </span></Tooltip>
          </Stack>
        </Stack>
      ))}
      <Button startIcon={<AddIcon />} onClick={anadir} disabled={!cabenMas} sx={{ alignSelf: 'flex-start' }}>
        Añadir línea
      </Button>
      {!cabenMas && (
        <Typography variant="caption" color="text.secondary">
          Son ya {topes.lineasPorBloque} líneas, el máximo de un bloque.
        </Typography>
      )}
    </Stack>
  )
}
