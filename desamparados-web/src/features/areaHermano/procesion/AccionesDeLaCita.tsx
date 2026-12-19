import { useState } from 'react'
import { Box, MenuItem, TextField, Typography } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import Boton from '../../../components/Boton'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import { anularCita, cambiarDia, type FichaEnLaProcesion, type SalidaDelHermano } from '../../../lib/api/procesion'
import { conArticulo } from '../../../domain/articulos'
import { useSalidas } from '../../procesion/useSalidas'
import { articuloDe, CLAVE_MI_PROCESION, dia, horas, mensaje } from './formato'

const botonChico = { py: 0.5, px: 1.75, fontSize: 13 } as const

interface Props {
  ficha: FichaEnLaProcesion
  salida: SalidaDelHermano
  onHecho: (mensaje: string) => void
  onError: (mensaje: string) => void
}

/**
 * Lo que se puede hacer con la cita de una ficha, igual en Procesión y en
 * Avisos: cambiar de día, cancelar (dejar de salir ese año) o, si ya está
 * pagada, la línea que manda a Tesorería. No pinta nada si la ficha no tiene
 * una cita viva sin papeleta.
 *
 * Con la cita RESERVADA el selector de día está plegado tras «Cambiar de día»;
 * con la que no pasó (NO_PRESENTADO) sale desplegado, porque es lo único que
 * tiene sentido hacer.
 */
export default function AccionesDeLaCita({ ficha, salida, onHecho, onError }: Props) {
  const qc = useQueryClient()
  const { data: catalogo = [] } = useSalidas()
  const [desplegado, setDesplegado] = useState(false)
  const [diaNuevo, setDiaNuevo] = useState<number | ''>('')
  const [cambiando, setCambiando] = useState(false)
  const [anulando, setAnulando] = useState(false)
  // Un toque en «Cancelar» perdía el día reservado, que puede tener aforo: se pregunta antes.
  const [confirmando, setConfirmando] = useState(false)

  const { papeleta, solicitud } = ficha.porSalida[salida.salida]
  const cita = solicitud?.cita ?? null
  if (papeleta || !solicitud || !cita || (cita.estado !== 'RESERVADA' && cita.estado !== 'NO_PRESENTADO')) return null

  const articulo = articuloDe(catalogo, salida.salida)
  const noPaso = cita.estado === 'NO_PRESENTADO'
  const diasLibres = salida.dias.filter((d) => d.id !== cita.turno.id && (d.capacidad === null || d.genteApuntada < d.capacidad))
  const puedeCambiar = salida.abierto && diasLibres.length > 0
  const selectorAbierto = puedeCambiar && (noPaso || desplegado)

  const cambiar = async () => {
    if (diaNuevo === '') return
    setCambiando(true)
    try {
      await cambiarDia(cita.id, diaNuevo)
      const turno = salida.dias.find((d) => d.id === diaNuevo)
      void qc.invalidateQueries({ queryKey: CLAVE_MI_PROCESION })
      onHecho(`${ficha.nombre} pasará a recoger la papeleta el ${turno ? `${dia(turno).toLowerCase()}, ${horas(turno)}` : 'día elegido'}.`)
      setDesplegado(false)
      setDiaNuevo('')
    } catch (e: unknown) {
      onError(mensaje(e, 'No se ha podido cambiar el día.'))
    } finally {
      setCambiando(false)
    }
  }

  const cancelar = async () => {
    setConfirmando(false)
    setAnulando(true)
    try {
      await anularCita(cita.id)
      void qc.invalidateQueries({ queryKey: CLAVE_MI_PROCESION })
      onHecho(`Solicitud cancelada: ${ficha.nombre} ya no sale en ${conArticulo(articulo, salida.nombre)}.`)
    } catch (e: unknown) {
      onError(mensaje(e, 'No se ha podido cancelar.'))
    } finally {
      setAnulando(false)
    }
  }

  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      {noPaso && (
        <Typography sx={{ fontSize: 14, color: 'warning.main' }}>
          {`No pasó el ${dia(cita.turno).toLowerCase()}. ${puedeCambiar ? 'Elige otro día para recogerla:' : 'Habla con Secretaría para recogerla.'}`}
        </Typography>
      )}

      {selectorAbierto && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
          <TextField
            select size="small" label="Otro día" value={diaNuevo}
            onChange={(ev) => setDiaNuevo(Number(ev.target.value))}
            sx={{ minWidth: 260 }}
          >
            {diasLibres.map((d) => <MenuItem key={d.id} value={d.id}>{`${dia(d)}, ${horas(d)}`}</MenuItem>)}
          </TextField>
          <Boton appVariant="primary" onClick={() => void cambiar()} disabled={diaNuevo === '' || cambiando} sx={botonChico}>
            {cambiando ? 'Cambiando…' : 'Cambiar de día'}
          </Boton>
          {!noPaso && <Boton appVariant="outline" onClick={() => setDesplegado(false)} disabled={cambiando} sx={botonChico}>Volver</Boton>}
        </Box>
      )}

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
        {!noPaso && puedeCambiar && !selectorAbierto && (
          <Boton appVariant="outline" onClick={() => setDesplegado(true)} sx={botonChico}>Cambiar de día</Boton>
        )}
        {!solicitud.pagada && (
          <Boton appVariant="outline" onClick={() => setConfirmando(true)} disabled={anulando} aria-label={`Cancelar la solicitud de ${ficha.nombre}`} sx={botonChico}>
            {anulando ? 'Cancelando…' : 'Cancelar'}
          </Boton>
        )}
      </Box>
      {solicitud.pagada && (
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>Para anularla y que te devuelvan el dinero, escribe a Tesorería.</Typography>
      )}

      <DialogoConfirmacion
        abierto={confirmando}
        titulo={`¿Cancelar la solicitud de ${ficha.nombre}?`}
        mensaje={`${ficha.nombre} dejará de salir en ${conArticulo(articulo, salida.nombre)}${cita.estado === 'RESERVADA' ? ` y se pierde el día reservado (${dia(cita.turno).toLowerCase()}, ${horas(cita.turno)})` : ''}. Para volver habrá que pedirla otra vez.`}
        textoConfirmar="Cancelar la solicitud"
        textoCancelar="Volver"
        peligro
        onConfirmar={() => void cancelar()}
        onCancelar={() => setConfirmando(false)}
      />
    </Box>
  )
}
