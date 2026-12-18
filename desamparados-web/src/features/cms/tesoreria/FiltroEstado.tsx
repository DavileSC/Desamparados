import { Box, ButtonBase } from '@mui/material'
import type { AdminReceiptStatus, ResumenRecibos } from '../../../lib/api/tesoreria'
import { ESTADOS_RECIBO } from './estados'

/** `todos` es un valor de la dirección, no un estado: significa «sin filtrar por estado». */
export type EleccionEstado = AdminReceiptStatus | 'todos'

interface Props {
  /** `null` mientras llega: las píldoras salen sin cifra. */
  resumen: ResumenRecibos | null
  /** Con módulo de remesas, lo remesado sigue por cobrar: se suma a la cuenta. */
  conRemesas: boolean
  /** El estado en vigor; `''` es «Todos». */
  elegido: AdminReceiptStatus | ''
  onElegir: (estado: EleccionEstado) => void
}

/**
 * Qué recibos se ven, en cuatro píldoras: lo que la tesorera busca es lo que
 * falta por cobrar, lo cobrado y lo devuelto. Un estado raro que llega en un
 * enlace viejo (exento, anulado…) sale como una quinta, pulsada, para que se
 * vea por qué la lista es esa.
 */
export default function FiltroEstado({ resumen, conRemesas, elegido, onElegir }: Props) {
  const estados = resumen?.estados
  const cuenta = (e: AdminReceiptStatus) => estados?.[e]?.cuenta
  const porCobrar = cuenta('PENDIENTE') === undefined ? undefined : (cuenta('PENDIENTE') ?? 0) + (conRemesas ? cuenta('REMESADO') ?? 0 : 0)

  const pildoras: { clave: EleccionEstado; etiqueta: string; cuenta?: number; pulsada: boolean }[] = [
    { clave: 'PENDIENTE', etiqueta: 'Por cobrar', cuenta: porCobrar, pulsada: elegido === 'PENDIENTE' },
    { clave: 'PAGADO', etiqueta: 'Cobrados', cuenta: cuenta('PAGADO'), pulsada: elegido === 'PAGADO' },
    { clave: 'DEVUELTO', etiqueta: 'Devueltos', cuenta: cuenta('DEVUELTO'), pulsada: elegido === 'DEVUELTO' },
    { clave: 'todos', etiqueta: 'Todos', pulsada: elegido === '' },
  ]
  if (elegido && !['PENDIENTE', 'PAGADO', 'DEVUELTO'].includes(elegido)) {
    pildoras.push({ clave: elegido, etiqueta: ESTADOS_RECIBO[elegido].plural, cuenta: cuenta(elegido), pulsada: true })
  }

  return (
    <Box role="group" aria-label="Qué recibos" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
      {pildoras.map((p) => (
        <ButtonBase
          key={p.clave}
          onClick={() => onElegir(p.clave)}
          aria-pressed={p.pulsada}
          sx={{
            minHeight: 40, px: 2, borderRadius: 20, border: 1, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
            borderColor: p.pulsada ? 'text.primary' : 'divider',
            bgcolor: p.pulsada ? 'text.primary' : 'background.paper',
            color: p.pulsada ? 'background.paper' : 'text.primary',
            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 2 },
          }}
        >
          {p.etiqueta}{p.cuenta !== undefined ? ` · ${p.cuenta}` : ''}
        </ButtonBase>
      ))}
    </Box>
  )
}
