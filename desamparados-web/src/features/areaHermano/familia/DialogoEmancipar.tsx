import { useState } from 'react'
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField, Typography } from '@mui/material'
import Boton from '../../../components/Boton'
import CampoContrasena from '../../../components/CampoContrasena'
import { LONGITUD_MINIMA } from '../../../lib/politicaDeContrasena'
import { emanciparFicha, type ApiProfile } from '../../../lib/api/perfil'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { ESPERADO_DOCUMENTO, NOMBRE_DOCUMENTO, TIPOS_DOCUMENTO, documentoValido, type TipoDocumento } from '../../../lib/validacion/identidad'

interface Props {
  ficha: ApiProfile | null
  onCerrar: () => void
  onHecho: (mensaje: string) => void
}

/**
 * Darle cuenta propia a quien ya tiene 18.
 *
 * Es una puerta de salida, no un ajuste: la ficha deja de colgar de esta cuenta
 * y pasa a ser suya, con su correo y su contraseña. Quien la gestionaba deja de
 * verla, y por eso se avisa antes de hacerlo.
 */
export default function DialogoEmancipar({ ficha, onCerrar, onHecho }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [dni, setDni] = useState('')
  const [tipo, setTipo] = useState<TipoDocumento>('DNI')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  /**
   * Cada vez que se abre con una ficha, el formulario empieza limpio. Se
   * ajusta durante el render y no en un efecto: React lo resuelve antes de
   * pintar, así que no hay una primera vuelta enseñando lo que se escribió la
   * vez anterior.
   *
   * Solo se limpia al abrir, nunca al cerrar: mientras el diálogo se
   * desvanece se sigue viendo lo que había, en vez de vaciarse de golpe.
   */
  const [ultimaFicha, setUltimaFicha] = useState(ficha)
  if (ficha !== ultimaFicha) {
    setUltimaFicha(ficha)
    if (ficha) {
      setEmail('')
      setPassword('')
      setDni(ficha.dni ?? '')
      setTipo(ficha.tipoDocumento ?? 'DNI')
      setError(null)
    }
  }

  const guardar = async () => {
    if (!ficha) return
    setError(null)
    if (!email.trim()) { setError('Hace falta un correo suyo, distinto del tuyo.'); return }
    if (password.length < LONGITUD_MINIMA) { setError(`La contraseña necesita al menos ${LONGITUD_MINIMA} caracteres.`); return }
    if (dni && !documentoValido(tipo, dni)) { setError(`${ESPERADO_DOCUMENTO[tipo]}.`); return }

    setGuardando(true)
    try {
      await emanciparFicha(ficha.id, { newEmail: email.trim(), newPassword: password, ...(dni ? { newDni: dni, newTipoDocumento: tipo } : {}) })
      onHecho(`${ficha.nombre} ya tiene su propia cuenta. A partir de ahora entra con su correo y gestiona sus datos.`)
    } catch (e) {
      setError(e instanceof ErrorDeApi ? e.message : 'No se ha podido crear la cuenta. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open={ficha !== null} onClose={onCerrar} fullWidth maxWidth="sm">
      <DialogTitle>Darle cuenta propia a {ficha?.nombre}</DialogTitle>
      <DialogContent>
        <Typography sx={{ color: 'text.secondary', fontSize: 15, mb: 2 }}>
          Su ficha dejará de estar a tu cargo: pasará a gestionarla él mismo con el correo y la contraseña que pongáis
          aquí. Tú dejarás de verla en «Mi familia». Su número de hermano y su historial no cambian.
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth label="Su email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              helperText="Uno suyo: será con el que entre, y no puede ser el tuyo."
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CampoContrasena
              fullWidth label="Su contraseña" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              helperText={`Al menos ${LONGITUD_MINIMA} caracteres. Podrá cambiarla al entrar.`}
            />
          </Grid>
          <Grid size={{ xs: 5, sm: 4 }}>
            <TextField select fullWidth label="Documento" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDocumento)}>
              {TIPOS_DOCUMENTO.map((t) => <MenuItem key={t} value={t}>{NOMBRE_DOCUMENTO[t]}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 7, sm: 8 }}>
            <TextField
              fullWidth label="Número" value={dni} onChange={(e) => setDni(e.target.value)}
              // La API lo exige si la ficha no lo trae: sin DNI no hay cuenta propia.
              helperText={ficha?.dni ? 'El de su ficha.' : 'Hace falta para su cuenta propia.'}
              slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
            />
          </Grid>
          {error && <Grid size={{ xs: 12 }}><Alert severity="error" role="alert">{error}</Alert></Grid>}
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Boton appVariant="outline" onClick={onCerrar}>Cancelar</Boton>
        <Boton onClick={() => void guardar()} disabled={guardando}>
          {guardando ? 'Creando…' : 'Crear su cuenta'}
        </Boton>
      </DialogActions>
    </Dialog>
  )
}
