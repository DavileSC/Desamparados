import { useRef, useState } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, MenuItem, TextField } from '@mui/material'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import { MOTIVOS_BAJA, darDeBajaHermano, reactivarHermano, type FichaDelCenso, type MotivoBaja } from '../../../lib/api/hermanos'
import { situacionDe } from './situacion'

interface Props {
  ficha: FichaDelCenso
  /** La baja o la reactivación se hizo: el padre refresca la ficha y el censo, y enseña el mensaje del servidor. */
  onHecho: (mensaje: string) => Promise<void> | void
  onError: (mensaje: string) => void
}

/**
 * El día de Madrid (AAAA-MM-DD) de un instante: el censo razona en el día del
 * Grupo, igual que el servidor. Leído como día UTC, un alta de las 00:30 salía
 * el día anterior.
 */
const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })
const diaMadrid = (instante: Date) => formatoDia.format(instante)

/**
 * «Dar de baja» (ficha activa) o «Reactivar» (ficha de baja), con sus diálogos.
 * Una pendiente no tiene ninguno: se aprueba o se rechaza desde Solicitudes.
 * Vivía en la pantalla de edición; en la cabecera de la ficha se ve sin entrar
 * a editar.
 */
export default function BajaYReactivacion({ ficha, onHecho, onError }: Props) {
  const situacion = situacionDe(ficha)
  const nombreCompleto = `${ficha.nombre} ${ficha.apellidos}`
  const [dandoDeBaja, setDandoDeBaja] = useState(false)
  const [reactivando, setReactivando] = useState(false)
  const [fechaBaja, setFechaBaja] = useState('')
  const [fechaDefuncion, setFechaDefuncion] = useState('')
  const [motivo, setMotivo] = useState<MotivoBaja | ''>('')
  // Baja y reactivación comparten estado: mientras una está en marcha, ninguna responde.
  const [trabajando, setTrabajando] = useState(false)
  // Y una guarda síncrona: el diálogo tarda en cerrarse y un segundo clic en su botón llegaría antes que el estado.
  const enMarcha = useRef(false)

  if (situacion === 'pendiente') return null

  const hoy = diaMadrid(new Date())
  const alta = ficha.fechaAlta ? diaMadrid(new Date(ficha.fechaAlta)) : ''
  // La baja se compara con el alta guardada, que es con la que la compara el servidor.
  const fechaValida = !!fechaBaja && fechaBaja <= hoy && fechaBaja >= alta

  const abrirBaja = () => { setFechaBaja(hoy); setFechaDefuncion(''); setMotivo(''); setDandoDeBaja(true) }

  const trabajar = async (tarea: () => Promise<{ message: string }>, fallo: string) => {
    if (enMarcha.current) return
    enMarcha.current = true
    setTrabajando(true)
    try {
      const { message } = await tarea()
      await onHecho(message)
    } catch (e: unknown) {
      onError(e instanceof Error && e.message ? e.message : fallo)
    } finally {
      enMarcha.current = false
      setTrabajando(false)
    }
  }

  const darDeBaja = async () => {
    if (!motivo) return
    // El diálogo se cierra antes de esperar: si falla, el error sale en la ficha, no detrás de un diálogo.
    await trabajar(() => darDeBajaHermano(ficha.id, fechaBaja, motivo, fechaDefuncion || undefined), 'No se ha podido dar de baja al hermano.')
    setDandoDeBaja(false)
  }

  const reactivar = async () => {
    setReactivando(false)
    await trabajar(() => reactivarHermano(ficha.id), 'No se ha podido reactivar al hermano.')
  }

  return (
    <>
      {situacion === 'activo'
        ? <Button variant="outlined" color="error" disabled={trabajando} onClick={abrirBaja}>Dar de baja</Button>
        : <Button variant="outlined" disabled={trabajando} onClick={() => setReactivando(true)}>Reactivar</Button>}

      {/*
        La baja lleva fecha, y DialogoConfirmacion solo admite un mensaje de
        texto: por eso este diálogo es propio, con el mismo patrón (pregunta,
        «Volver» y la acción en rojo).
      */}
      <Dialog open={dandoDeBaja} onClose={() => { if (!trabajando) setDandoDeBaja(false) }} aria-labelledby="dialogo-baja">
        <DialogTitle id="dialogo-baja">¿Dar de baja a {nombreCompleto}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Sale del censo y pierde su número de hermano: si vuelve, se le dará uno nuevo al final de la lista.
            Si era el último perfil activo de su cuenta, la cuenta queda bloqueada.
          </DialogContentText>
          <TextField
            label="Fecha de baja"
            type="date"
            value={fechaBaja}
            onChange={(e) => setFechaBaja(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: alta, max: hoy } }}
            helperText="Por defecto, hoy. No puede ser anterior al alta ni posterior a hoy."
            error={!!fechaBaja && !fechaValida}
            fullWidth
            sx={{ mt: 3 }}
          />
          <TextField
            select
            label="Motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value as MotivoBaja)}
            helperText={motivo === 'FALLECIMIENTO'
              ? 'No se envía el correo de baja.'
              : motivo === 'IMPAGO'
                ? 'El correo de baja dirá que es por no constar el pago de las cuotas.'
                : 'Queda en la ficha y en la auditoría.'}
            fullWidth
            sx={{ mt: 2 }}
          >
            {(Object.entries(MOTIVOS_BAJA) as [MotivoBaja, string][]).map(([valor, texto]) => <MenuItem key={valor} value={valor}>{texto}</MenuItem>)}
          </TextField>
          {motivo === 'FALLECIMIENTO' && (
            <TextField
              label="Fecha del fallecimiento"
              type="date"
              value={fechaDefuncion}
              onChange={(e) => setFechaDefuncion(e.target.value)}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: alta, max: hoy } }}
              helperText="Si no es la de la baja. De ella salen sus aniversarios, en la pestaña «Difuntos»."
              fullWidth
              sx={{ mt: 2 }}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={trabajando} onClick={() => setDandoDeBaja(false)}>Volver</Button>
          <Button variant="contained" color="error" disabled={trabajando || !fechaValida || !motivo} onClick={() => void darDeBaja()}>
            {trabajando ? 'Dando de baja…' : 'Dar de baja'}
          </Button>
        </DialogActions>
      </Dialog>

      <DialogoConfirmacion
        abierto={reactivando}
        titulo={`¿Reactivar a ${nombreCompleto}?`}
        mensaje="Vuelve al censo con fecha de alta de hoy y un número nuevo al final de la lista, y su cuenta recupera el acceso a la web."
        textoConfirmar="Reactivar"
        onConfirmar={() => void reactivar()}
        onCancelar={() => setReactivando(false)}
      />
    </>
  )
}
