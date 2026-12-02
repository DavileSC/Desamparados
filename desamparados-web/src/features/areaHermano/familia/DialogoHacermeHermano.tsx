import { useState } from 'react'
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Grid, TextField } from '@mui/material'
import Boton from '../../../components/Boton'
import { crearFichaPropia } from '../../../lib/api/perfil'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { esDniValido } from '../../../lib/validacion/identidad'
import { MAYORIA_DE_EDAD, aniosCumplidos } from '../../altas/public/schema'
import { hoy as hoyAqui } from '../../../lib/fechas'

interface Props {
  abierto: boolean
  onCerrar: () => void
  onHecho: (mensaje: string) => void
}

const VACIO = { nombre: '', primerApellido: '', segundoApellido: '', fechaNacimiento: '', dni: '' }

/**
 * Hacerse hermano sin abrir otra cuenta: para quien la abrió solo para
 * gestionar a los que tiene a su cargo y luego se anima.
 *
 * Es lo único que se apunta desde aquí. A un familiar se le apunta con
 * «Apuntar a un familiar», que es el alta completa, con la cuota.
 */
export default function DialogoHacermeHermano({ abierto, onCerrar, onHecho }: Props) {
  const [datos, setDatos] = useState(VACIO)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  /**
   * Cada vez que se abre, el formulario empieza limpio. Se ajusta durante el
   * render y no en un efecto, para no pintar una vuelta con lo de la vez
   * anterior; y solo al abrir, para que no se vacíe mientras se desvanece.
   */
  const [estabaAbierto, setEstabaAbierto] = useState(abierto)
  if (abierto !== estabaAbierto) {
    setEstabaAbierto(abierto)
    if (abierto) {
      setDatos(VACIO)
      setError(null)
    }
  }

  const cambiar = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) => {
    const valor = e.target.value
    setDatos((previos) => ({ ...previos, [campo]: valor }))
  }

  const guardar = async () => {
    setError(null)
    if (!datos.nombre.trim() || !datos.primerApellido.trim() || !datos.fechaNacimiento) {
      setError('Faltan el nombre, el primer apellido o la fecha de nacimiento.')
      return
    }
    if (aniosCumplidos(datos.fechaNacimiento) < MAYORIA_DE_EDAD) {
      setError(`Para tener ficha propia hacen falta ${MAYORIA_DE_EDAD} años cumplidos.`)
      return
    }
    if (!esDniValido(datos.dni)) {
      setError('Hace falta tu DNI o NIE, el mismo de la cuenta. Revisa que la letra corresponda con el número.')
      return
    }

    setGuardando(true)
    try {
      await crearFichaPropia({
        nombre: datos.nombre.trim(),
        primerApellido: datos.primerApellido.trim(),
        segundoApellido: datos.segundoApellido.trim(),
        fechaNacimiento: datos.fechaNacimiento,
        dni: datos.dni,
      })
      onHecho('Tu ficha queda pendiente de Secretaría. En cuanto la aprueben serás hermano.')
    } catch (e) {
      setError(e instanceof ErrorDeApi ? e.message : 'No se ha podido guardar. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open={abierto} onClose={onCerrar} fullWidth maxWidth="sm">
      <DialogTitle>Hacerme hermano</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0 }}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField fullWidth label="Nombre" value={datos.nombre} onChange={cambiar('nombre')} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth label="Fecha de nacimiento" type="date" value={datos.fechaNacimiento}
              onChange={cambiar('fechaNacimiento')}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoyAqui() } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField fullWidth label="Primer apellido" value={datos.primerApellido} onChange={cambiar('primerApellido')} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField fullWidth label="Segundo apellido" value={datos.segundoApellido} onChange={cambiar('segundoApellido')} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth label="Tu DNI/NIE" value={datos.dni} onChange={cambiar('dni')}
              helperText="El mismo de tu cuenta."
              slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
            />
          </Grid>
          {error && <Grid size={{ xs: 12 }}><Alert severity="error" role="alert">{error}</Alert></Grid>}
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Boton appVariant="outline" onClick={onCerrar}>Cancelar</Boton>
        <Boton onClick={() => void guardar()} disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </Boton>
      </DialogActions>
    </Dialog>
  )
}
