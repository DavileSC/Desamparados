import { useState } from 'react'
import { CircularProgress, TextField, Typography } from '@mui/material'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import VentanaFormulario from '../VentanaFormulario'
import { CLAVE_CUOTAS_DE_HERMANO, guardarCuotasDeHermano, leerCuotasDeHermano, type ImportesCuotaHermano } from '../../../lib/api/cuotasDeHermano'

interface Props {
  abierto: boolean
  onCerrar: () => void
  onGuardado: (texto: string) => void
}

const mensaje = (e: unknown, porDefecto: string) => (e instanceof Error ? e.message : porDefecto)

/** «30» o «30,5» o vacío: lo que se escribe en el campo, para enseñarlo como se tecleó. */
const comoTexto = (n: number | null) => (n === null ? '' : String(n).replace('.', ','))

/** Vacío es sin importe; si no, euros mayores que 0 con dos decimales como mucho, como admite la API. */
function leer(texto: string): number | null | undefined {
  const limpio = texto.trim().replace(',', '.')
  if (limpio === '') return null
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(limpio)) return undefined
  const n = Number(limpio)
  return n > 0 ? n : undefined
}

/**
 * Los importes de la cuota de hermano por edad: la mesa de reparto los
 * propone al cobrar, según la edad cumplida el 1 de enero. Vacíos, la mesa
 * pide escribirlos a mano.
 */
export default function VentanaCuotasDeHermano({ abierto, onCerrar, onGuardado }: Props) {
  const queryClient = useQueryClient()
  const consulta = useQuery({ queryKey: CLAVE_CUOTAS_DE_HERMANO, queryFn: leerCuotasDeHermano, enabled: abierto })
  return (
    <VentanaDeImportes
      // Se monta otra vez con lo guardado, para que los campos empiecen con ello.
      key={consulta.data ? `${consulta.data.mayorDe11}-${consulta.data.hasta11}` : 'cargando'}
      abierto={abierto}
      guardados={consulta.data ?? null}
      errorAlCargar={consulta.isError}
      onCerrar={onCerrar}
      onGuardar={async (importes) => {
        await guardarCuotasDeHermano(importes)
        await queryClient.invalidateQueries({ queryKey: CLAVE_CUOTAS_DE_HERMANO })
        onGuardado('Importes de la cuota de hermano guardados.')
      }}
    />
  )
}

function VentanaDeImportes({ abierto, guardados, errorAlCargar, onCerrar, onGuardar }: {
  abierto: boolean
  guardados: ImportesCuotaHermano | null
  errorAlCargar: boolean
  onCerrar: () => void
  onGuardar: (importes: ImportesCuotaHermano) => Promise<void>
}) {
  const [mayor, setMayor] = useState(comoTexto(guardados?.mayorDe11 ?? null))
  const [menor, setMenor] = useState(comoTexto(guardados?.hasta11 ?? null))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mayorDe11 = leer(mayor)
  const hasta11 = leer(menor)
  const valido = guardados !== null && mayorDe11 !== undefined && hasta11 !== undefined
  const sucio = guardados !== null && (mayorDe11 !== guardados.mayorDe11 || hasta11 !== guardados.hasta11)

  const guardar = async () => {
    if (!valido) return
    setGuardando(true); setError(null)
    try {
      await onGuardar({ mayorDe11, hasta11 })
      onCerrar()
    } catch (e) {
      setError(mensaje(e, 'No se han podido guardar los importes.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <VentanaFormulario
      abierto={abierto}
      titulo="Cuotas de hermano"
      textoGuardar="Guardar"
      sucio={sucio}
      guardando={guardando}
      puedeGuardar={valido && sucio}
      error={errorAlCargar ? 'No se han podido cargar los importes.' : error}
      onGuardar={() => void guardar()}
      onCerrar={onCerrar}
    >
      <Typography variant="body2" color="text.secondary">
        Lo que la mesa de reparto propone al cobrar la cuota del año. Cuenta la edad cumplida el 1 de enero. Si un importe se deja vacío, la mesa pide escribirlo.
      </Typography>
      {guardados === null && !errorAlCargar ? <CircularProgress aria-label="Cargando los importes" /> : (
        <>
          <TextField
            label="Mayores de 11 años (€)" value={mayor} onChange={(e) => setMayor(e.target.value)} placeholder="Sin importe"
            error={mayorDe11 === undefined} helperText={mayorDe11 === undefined ? 'Un importe mayor que 0, con dos decimales como mucho' : ' '}
            slotProps={{ htmlInput: { inputMode: 'decimal' } }} fullWidth
          />
          <TextField
            label="11 años o menos (€)" value={menor} onChange={(e) => setMenor(e.target.value)} placeholder="Sin importe"
            error={hasta11 === undefined} helperText={hasta11 === undefined ? 'Un importe mayor que 0, con dos decimales como mucho' : ' '}
            slotProps={{ htmlInput: { inputMode: 'decimal' } }} fullWidth
          />
        </>
      )}
    </VentanaFormulario>
  )
}
