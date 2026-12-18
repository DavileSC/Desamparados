import { useState } from 'react'
import { TextField, Typography } from '@mui/material'
import VentanaFormulario from '../VentanaFormulario'
import { errorFecha, errorImporte } from '../contabilidad/apunte'
import { dia } from '../contabilidad/filtros'
import { euros } from '../../../lib/euros'
import { useAhora } from '../../../hooks/useAhora'
import type { SentidoTraspaso } from '../../../lib/api/cuentas'
import { fraseDeTraspaso, importeTecleado } from './frases'

export interface DatosDeTraspaso { sentido: SentidoTraspaso; importe: number; fecha: string; nota: string }

interface Props {
  sentido: SentidoTraspaso
  /** Lo que hay en el sitio de donde sale el dinero, en euros. */
  disponible: number
  guardando: boolean
  error: string | null
  onGuardar: (datos: DatosDeTraspaso) => void
  onCerrar: () => void
}

/** «Llevar efectivo al banco» y «Sacar del banco»: el dinero cambia de sitio, no entra ni sale. */
export default function VentanaTraspaso({ sentido, disponible, guardando, error, onGuardar, onCerrar }: Props) {
  const hoy = dia(useAhora())
  const alBanco = sentido === 'A_BANCO'
  const [importe, setImporte] = useState('')
  const [fecha, setFecha] = useState(hoy)
  const [nota, setNota] = useState('')
  const cifra = importeTecleado(importe)
  const fallos = { importe: errorImporte(importe), fecha: errorFecha(fecha) }

  return (
    <VentanaFormulario
      abierto
      titulo={alBanco ? 'Llevar efectivo al banco' : 'Sacar del banco'}
      sucio={importe !== '' || nota !== ''}
      guardando={guardando}
      puedeGuardar={cifra !== null && !fallos.fecha}
      textoGuardar={fraseDeTraspaso(sentido, cifra)}
      error={error}
      onGuardar={() => { if (cifra !== null) onGuardar({ sentido, importe: cifra, fecha, nota }) }}
      onCerrar={onCerrar}
    >
      <Typography variant="body2" color="text.secondary">
        {alBanco ? 'En la caja' : 'En el banco'} hay {euros(disponible)}.
        {cifra !== null && cifra > disponible && ' Es más de lo que consta: puede que falte apuntar algo.'}
      </Typography>
      <TextField
        label="¿Cuánto?"
        value={importe}
        onChange={(e) => setImporte(e.target.value)}
        error={Boolean(fallos.importe)}
        helperText={fallos.importe ?? undefined}
        autoFocus
        fullWidth
        slotProps={{
          htmlInput: { inputMode: 'decimal', 'aria-label': '¿Cuánto?', style: { fontSize: 32, fontWeight: 500 } },
          input: { endAdornment: <Typography sx={{ fontSize: 24, color: 'text.secondary' }}>€</Typography> },
        }}
      />
      <TextField
        type="date"
        label="¿Qué día?"
        value={fecha}
        onChange={(e) => setFecha(e.target.value)}
        error={Boolean(fallos.fecha)}
        helperText={fallos.fecha ?? undefined}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }}
        fullWidth
      />
      <TextField label="Nota (si quieres)" value={nota} onChange={(e) => setNota(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} fullWidth />
    </VentanaFormulario>
  )
}
