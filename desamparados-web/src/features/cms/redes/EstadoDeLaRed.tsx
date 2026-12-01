import type { ReactNode } from 'react'
import { Alert, Box, Button, Link as EnlaceMui, Stack, Typography } from '@mui/material'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { NOMBRE_DE_LA_RED, type Red } from './borradores'

const fechaLarga = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

interface Props {
  red: Red
  /** undefined mientras se pregunta al servidor. */
  cuenta: { conectada: boolean; usuario: string | null } | undefined
  /** Lo que el servidor apuntó de la cuenta: el token caducado, las claves de solo lectura. */
  avisoDeLaCuenta: string | null
  onConectar: () => void
  /** Cuándo se mandó y dónde verla; null si no se ha mandado nunca. */
  mandada: { el: string; enlace: string | null } | null
  /** La noticia está publicada en la web: desde aquí se puede mandar (o volver a mandar). */
  publicada: boolean
  /** Lo que impide mandarla ahora; null si se puede. */
  problema: string | null
  enviando: boolean
  /** Por qué falló el último intento, para decirlo aquí y dejar reintentarlo. */
  fallo: string | null
  onMandar: () => void
  /** Lo que se ofrece sin cuenta conectada, además de conectarla (X: abrirlo con el post escrito). */
  sinCuenta?: ReactNode
}

/**
 * Arriba de cada pestaña de red: a qué cuenta va, si ya se mandó, qué pasó
 * la última vez y, en una noticia ya publicada, el botón para mandarla.
 * Un borrador se manda con el botón de arriba de la ficha, al publicarlo.
 */
export default function EstadoDeLaRed({ red, cuenta, avisoDeLaCuenta, onConectar, mandada, publicada, problema, enviando, fallo, onMandar, sinCuenta }: Props) {
  const nombre = NOMBRE_DE_LA_RED[red]
  if (!cuenta) return null
  return (
    <Stack spacing={1.25} sx={{ mb: 2.5 }}>
      {cuenta.conectada ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Se publica en @{cuenta.usuario} ·{' '}
          <EnlaceMui component="button" type="button" variant="body2" onClick={onConectar}>cambiar</EnlaceMui>
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>No hay ninguna cuenta de {nombre} conectada.</Typography>
          <Button size="small" variant="outlined" onClick={onConectar}>Conectar {nombre}</Button>
          {sinCuenta}
        </Box>
      )}

      {avisoDeLaCuenta && (
        <Alert severity="warning">
          {avisoDeLaCuenta}{' '}
          <EnlaceMui component="button" type="button" onClick={onConectar}>Volver a conectar</EnlaceMui>
        </Alert>
      )}

      {fallo && (
        <Alert severity="error" action={publicada && cuenta.conectada ? <Button color="inherit" size="small" disabled={enviando || problema !== null} onClick={onMandar}>Reintentar</Button> : undefined}>
          No se ha podido mandar a {nombre}: {fallo}
        </Alert>
      )}

      {mandada ? (
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2">Mandada el {fechaLarga(mandada.el)}.</Typography>
          {mandada.enlace && (
            <Button size="small" href={mandada.enlace} target="_blank" rel="noopener" startIcon={<OpenInNewIcon />}>Ver en {nombre}</Button>
          )}
          {publicada && cuenta.conectada && (
            <Button size="small" color="inherit" disabled={enviando || problema !== null} onClick={onMandar}>
              {enviando ? 'Mandando…' : 'Mandar otra vez'}
            </Button>
          )}
        </Box>
      ) : publicada && cuenta.conectada && !fallo && (
        <Box>
          <Button size="small" variant="outlined" disabled={enviando || problema !== null} onClick={onMandar}>
            {enviando ? 'Mandando…' : `Publicar en ${nombre}`}
          </Button>
        </Box>
      )}
    </Stack>
  )
}
