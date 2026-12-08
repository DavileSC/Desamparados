import { useEffect, useState } from 'react'
import { Box, ButtonBase, CircularProgress, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import { buscarHermanos, type AdminBrother } from '../../../lib/api/hermanos'

interface Props {
  onElegir: (hermano: AdminBrother) => void
}

const ESPERA_MS = 300
const RESULTADOS = 8

/**
 * Buscar en el censo al adulto que trae a los menores, por nombre o DNI. Es la
 * misma búsqueda del listado del censo (`/hermanos/admin/search`), limitada a
 * fichas activas: un tutor de baja o con la solicitud pendiente no puede
 * llevar a nadie, y el servidor lo rechazaría con un 409.
 */
export default function BuscadorDeTutor({ onElegir }: Props) {
  const [texto, setTexto] = useState('')
  const [resultados, setResultados] = useState<AdminBrother[] | null>(null)
  // La última búsqueda contestada: «buscando» es que la de ahora aún no lo está.
  const [contestada, setContestada] = useState('')
  const [error, setError] = useState(false)

  const q = texto.trim()
  const corta = q.length < 2
  const buscando = !corta && contestada !== q
  if (corta && resultados !== null) setResultados(null)

  useEffect(() => {
    if (corta) return
    let cancelado = false
    const espera = window.setTimeout(() => {
      buscarHermanos({ q, estado: 'activo' }, { pagina: 1, porPagina: RESULTADOS })
        // Solo titulares: la ficha de un menor o de un familiar cuelga de la cuenta de otro, y la API la rechaza.
        .then((r) => { if (!cancelado) { setResultados(r.data.filter((h) => h.esTitular)); setError(false) } })
        .catch(() => { if (!cancelado) setError(true) })
        .finally(() => { if (!cancelado) setContestada(q) })
    }, ESPERA_MS)
    return () => { cancelado = true; window.clearTimeout(espera) }
  }, [q, corta])

  return (
    <Stack spacing={1}>
      <TextField
        fullWidth
        label="Buscar al adulto en el censo"
        placeholder="Nombre, apellidos o DNI"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        slotProps={{
          input: {
            startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            endAdornment: buscando ? <InputAdornment position="end"><CircularProgress size={16} aria-label="Buscando" /></InputAdornment> : undefined,
          },
          htmlInput: { autoComplete: 'off' },
        }}
      />
      {error && <Typography variant="body2" color="error">No se ha podido buscar. Vuelve a intentarlo.</Typography>}
      {resultados && (
        <Box role="list" aria-label="Resultados de la búsqueda">
          {resultados.length === 0 && !buscando && (
            <Typography variant="body2" color="text.secondary" sx={{ px: 1.25, py: 1 }}>Nadie con «{q}» en el censo.</Typography>
          )}
          {resultados.map((h) => (
            <Box role="listitem" key={h.id}>
              <ButtonBase
                onClick={() => { onElegir(h); setTexto('') }}
                sx={{ width: '100%', minHeight: 48, justifyContent: 'space-between', gap: 1, textAlign: 'left', px: 1.25, py: 1, borderRadius: 1, '&:hover, &:focus-visible': { backgroundColor: 'action.hover' } }}
              >
                <Typography sx={{ fontWeight: 600, fontSize: 14.5, minWidth: 0, overflowWrap: 'anywhere' }}>{h.nombre} {h.apellidos}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
                  {[h.numeroHermano ? `n.º ${h.numeroHermano}` : null, h.dni].filter(Boolean).join(' · ')}
                </Typography>
              </ButtonBase>
            </Box>
          ))}
        </Box>
      )}
    </Stack>
  )
}
