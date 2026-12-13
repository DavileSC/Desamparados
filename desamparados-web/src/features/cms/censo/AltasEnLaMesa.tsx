import { useState } from 'react'
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { altasEnLaMesa, darPorRevisadaLaAltaEnMesa, type AltaEnLaMesa } from '../../../lib/api/hermanos'
import { CLAVE_PANEL_HOY } from '../../../app/usePanelDeHoy'
import Pildora from '../listados/Pildora'

const CLAVE = ['hermanos', 'altas-en-mesa'] as const

const dia = (iso: string) => new Date(iso).toLocaleDateString('es-ES')

/**
 * Las fichas que se dieron de alta en la mesa de reparto, el día de la
 * salida: quedaron en activo y sin número para que pudieran salir, y aquí
 * esperan a que Secretaría las revise (los datos, el número). «Dar por
 * revisada» las saca de la lista; el número se pone en la ficha, como siempre.
 */
export default function AltasEnLaMesa() {
  const queryClient = useQueryClient()
  const { data } = useQuery({ queryKey: CLAVE, queryFn: altasEnLaMesa })
  const [procesando, setProcesando] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Defensivo: si la respuesta no es la lista, no hay nada que enseñar.
  const altas: AltaEnLaMesa[] = Array.isArray(data) ? data : []

  const revisar = async (alta: AltaEnLaMesa) => {
    setProcesando(alta.id); setError(null)
    try {
      await darPorRevisadaLaAltaEnMesa(alta.id)
      await queryClient.invalidateQueries({ queryKey: CLAVE })
      void queryClient.invalidateQueries({ queryKey: CLAVE_PANEL_HOY })
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se ha podido dar por revisada.')
    } finally {
      setProcesando(null)
    }
  }

  if (altas.length === 0) return null

  return (
    <Box component="section" aria-labelledby="altas-en-mesa-titulo" sx={{ mb: 4 }}>
      <Typography id="altas-en-mesa-titulo" component="h2" sx={{ fontSize: 15, fontWeight: 600, mb: 0.5 }}>
        Alta en la mesa ({altas.length})
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2, maxWidth: 720 }}>
        Se dieron de alta el día del reparto y ya pueden salir. Revisa sus datos, ponles número en su ficha y márcalas como revisadas.
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Stack spacing={1.5}>
        {altas.map((alta) => (
          <Paper key={alta.id} variant="outlined" sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600 }}>{alta.nombreCompleto}</Typography>
              <Typography variant="body2" color="text.secondary">
                Nació el {dia(alta.fechaNacimiento)} · dada de alta el {dia(alta.altaEnMesaEn)}
                {alta.tutorNombre && ` · cuelga de la cuenta de ${alta.tutorNombre}`}
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1, flexWrap: 'wrap' }}>
                <Pildora texto="Alta en la mesa" tono="info" />
                <Pildora texto="En activo · sin número" tono="aviso" />
              </Stack>
            </Box>
            <Stack direction="row" spacing={1}>
              <Button component={Link} to={`/cms/hermanos/${alta.id}/editar`}>Abrir la ficha</Button>
              <Button variant="outlined" disabled={procesando !== null} onClick={() => void revisar(alta)}>Dar por revisada</Button>
            </Stack>
          </Paper>
        ))}
      </Stack>
    </Box>
  )
}
