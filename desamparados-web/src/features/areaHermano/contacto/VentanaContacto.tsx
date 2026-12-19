import { useState } from 'react'
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography, useMediaQuery, useTheme } from '@mui/material'
import Boton from '../../../components/Boton'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { escribirASecretaria } from '../../../lib/api/contactoDelArea'

const MAX_ASUNTO = 160
const MIN_MENSAJE = 10
const MAX_MENSAJE = 5000

interface Props {
  abierta: boolean
  onCerrar: () => void
}

/**
 * Escribir a Secretaría desde el área, sin salir de la web. No hay Para ni De:
 * el destino es el buzón del Grupo y quien escribe lo pone el servidor con la
 * sesión, así que aquí solo se piden el asunto y el mensaje.
 */
export default function VentanaContacto({ abierta, onCerrar }: Props) {
  const theme = useTheme()
  const pantallaCompleta = useMediaQuery(theme.breakpoints.down('sm'))
  const [asunto, setAsunto] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Como en el servidor: los espacios de los bordes no cuentan para el mínimo.
  const asuntoLimpio = asunto.trim()
  const mensajeLimpio = mensaje.trim()
  const vale = asuntoLimpio.length > 0 && mensajeLimpio.length >= MIN_MENSAJE

  const enviar = async () => {
    if (!vale || enviando) return
    setError(null)
    setEnviando(true)
    try {
      await escribirASecretaria({ asunto: asuntoLimpio, mensaje: mensajeLimpio })
      setEnviado(true)
    } catch (e) {
      // Se conserva lo escrito: un 429 o un fallo del correo no pueden costar el mensaje.
      setError(e instanceof ErrorDeApi ? e.message : 'No se ha podido enviar el mensaje. Inténtalo de nuevo más tarde.')
    } finally {
      setEnviando(false)
    }
  }

  // Se vacía al terminar de cerrarse y no al cerrar: mientras se desvanece se sigue viendo lo que había.
  const vaciar = () => {
    setAsunto('')
    setMensaje('')
    setEnviado(false)
    setError(null)
  }

  return (
    <Dialog
      open={abierta}
      onClose={enviando ? undefined : onCerrar}
      fullWidth
      maxWidth="sm"
      fullScreen={pantallaCompleta}
      aria-labelledby="titulo-contacto"
      slotProps={{ transition: { onExited: vaciar } }}
    >
      {enviado ? (
        <>
          <DialogTitle id="titulo-contacto">Mensaje enviado</DialogTitle>
          <DialogContent>
            <Typography>Secretaría lo ha recibido y te contestará a tu correo.</Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Boton onClick={onCerrar} sx={{ minHeight: 44 }}>Cerrar</Boton>
          </DialogActions>
        </>
      ) : (
        <>
          <DialogTitle id="titulo-contacto">Escribir a Secretaría</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
            <Typography sx={{ color: 'text.secondary', fontSize: 15 }}>Te contestaremos a tu correo.</Typography>
            <TextField
              fullWidth label="Asunto" value={asunto} onChange={(e) => setAsunto(e.target.value)}
              slotProps={{ htmlInput: { maxLength: MAX_ASUNTO } }}
            />
            <TextField
              fullWidth multiline minRows={6} label="Mensaje" value={mensaje} onChange={(e) => setMensaje(e.target.value)}
              helperText="Al menos 10 caracteres."
              slotProps={{ htmlInput: { maxLength: MAX_MENSAJE } }}
            />
            {error && <Alert severity="error" role="alert">{error}</Alert>}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
            <Boton appVariant="outline" onClick={onCerrar} disabled={enviando} sx={{ minHeight: 44 }}>Cancelar</Boton>
            <Boton onClick={() => void enviar()} disabled={!vale || enviando} sx={{ minHeight: 44 }}>
              {enviando ? 'Enviando…' : 'Enviar'}
            </Boton>
          </DialogActions>
        </>
      )}
    </Dialog>
  )
}
