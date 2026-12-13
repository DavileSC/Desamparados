import { Box, Checkbox, TextField, Typography } from '@mui/material'
import { euros } from './formato'

/** Una línea de «Lo que paga hoy». Las de importe escrito (`editable`) empiezan con el de la ficha, o vacías si no lo hay. */
export interface Linea {
  clave: string
  tipo: 'cuota-del-anio' | 'salida' | 'recibo'
  reciboId?: number
  titulo: string
  detalle: string
  /** De otra ficha de su cuenta: viene sin marcar. */
  deOtro: boolean
  importe: number | null
  editable: boolean
  /** La voluntad puede ser 0 (y vacía cuenta como 0); una cuota, no. */
  admiteCero: boolean
  cuota: boolean
}

/** «30,00» → 30; vacío → null; lo que no es un importe → NaN. */
export function importeEscrito(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.')
  if (limpio === '') return null
  return /^\d{1,4}(\.\d{1,2})?$/.test(limpio) ? Number(limpio) : NaN
}

export const comoTexto = (n: number | null) => (n === null ? '' : n.toFixed(2).replace('.', ','))

/**
 * Los años cumplidos el 1 de enero de `year` (el mismo criterio que la cuota
 * de hermano del servidor, `edadElUnoDeEnero`): quien nace el 1 de enero ya
 * los cumple ese día. Sirve para decir qué cuota le toca a quien aún no tiene ficha.
 */
export function edadElUnoDeEnero(fechaNacimiento: string, year: number): number {
  const [anio, mes, dia] = fechaNacimiento.slice(0, 10).split('-').map(Number)
  return year - anio - (mes === 1 && dia === 1 ? 0 : 1)
}

interface Props {
  lineas: Linea[]
  escritos: Record<string, string>
  onEscrito: (clave: string, texto: string) => void
  lineaValida: (l: Linea) => boolean
  importeDe: (l: Linea) => number
  /** Sin ellas, todas las líneas van cobradas y no hay casillas (el alta). */
  marcadas?: string[]
  onAlternar?: (clave: string) => void
  /** Lo que se dice si no hay nada que pagar. */
  vacio?: string
  /** El total de lo marcado, o NaN si algún importe falta. */
  total: number
}

/** La lista de lo que se cobra, con su total: la misma en la ficha y en el alta. */
export default function ListaDeLineas({ lineas, escritos, onEscrito, lineaValida, importeDe, marcadas, onAlternar, vacio, total }: Props) {
  if (lineas.length === 0) {
    return <Typography variant="body2" color="text.secondary">{vacio ?? 'No tiene nada que pagar.'}</Typography>
  }
  return (
    <>
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {lineas.map((l) => {
          const marcada = marcadas ? marcadas.includes(l.clave) : true
          return (
            <Box component="li" key={l.clave} sx={{ display: 'grid', gridTemplateColumns: `${marcadas ? '40px ' : ''}minmax(0, 1fr) auto`, alignItems: 'center', gap: 1, borderBottom: 1, borderColor: 'divider', py: 0.5 }}>
              {marcadas && <Checkbox size="small" checked={marcada} onChange={() => onAlternar?.(l.clave)} slotProps={{ input: { 'aria-label': `Cobrar ${l.titulo}` } }} />}
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 14.5, fontWeight: 600 }}>{l.titulo}</Typography>
                <Typography variant="body2" color="text.secondary">{l.detalle}</Typography>
              </Box>
              {l.editable ? (
                <TextField
                  size="small" value={escritos[l.clave] ?? ''} placeholder={l.admiteCero ? '0,00' : 'Escríbelo'}
                  onChange={(e) => onEscrito(l.clave, e.target.value)}
                  error={marcada && !lineaValida(l)}
                  slotProps={{
                    htmlInput: { inputMode: 'decimal', 'aria-label': `Importe de ${l.titulo}`, style: { textAlign: 'right', width: 84, fontVariantNumeric: 'tabular-nums' } },
                    input: { endAdornment: <Typography component="span" sx={{ ml: 0.5 }}>€</Typography> },
                  }}
                />
              ) : (
                <Typography sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, pr: 1 }}>{euros(importeDe(l))}</Typography>
              )}
            </Box>
          )
        })}
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 1, pr: 1 }}>
        <Typography sx={{ fontWeight: 600 }}>Total</Typography>
        <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{Number.isFinite(total) ? euros(total) : '—'}</Typography>
      </Box>
    </>
  )
}
