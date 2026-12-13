import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Typography } from '@mui/material'
import Boton from '../../../components/Boton'
import type { AvisoDePapeletas } from './useAvisoPapeletas'

const leer = (almacen: () => Storage, clave: string) => { try { return almacen().getItem(clave) } catch { return null } }
const guardar = (almacen: () => Storage, clave: string, valor: string) => { try { almacen().setItem(clave, valor) } catch { /* sin almacenamiento: no se recuerda */ } }
const local = () => localStorage
const sesion = () => sessionStorage

/** Por cuenta, salida y año: el año que viene la clave cambia y la ventana vuelve a salir. */
const claveSilencio = (usuarioId: number, aviso: Pick<AvisoDePapeletas, 'salida' | 'year'>) =>
  `aviso-papeletas:${usuarioId}:${aviso.salida}:${aviso.year}`

/** «Ahora no» dura lo que la sesión del navegador. */
const claveDeSesion = (usuarioId: number, aviso: Pick<AvisoDePapeletas, 'salida' | 'year'>) => `${claveSilencio(usuarioId, aviso)}:ahora-no`

/** Al entrar en el área, mientras falte alguien por pedir su papeleta. */
export default function VentanaPapeletas({ aviso, usuarioId }: { aviso: AvisoDePapeletas; usuarioId: number }) {
  const navigate = useNavigate()
  const [cerrada, setCerrada] = useState(() => leer(sesion, claveDeSesion(usuarioId, aviso)) !== null)
  const [noVolver, setNoVolver] = useState(false)
  const silenciada = leer(local, claveSilencio(usuarioId, aviso)) !== null
  const hayTitular = aviso.fichas.some((f) => f.ficha.esTitular)

  const cerrar = () => {
    guardar(sesion, claveDeSesion(usuarioId, aviso), '1')
    if (noVolver) guardar(local, claveSilencio(usuarioId, aviso), '1')
    setCerrada(true)
  }
  const pedir = () => { cerrar(); navigate('/area-hermano/procesion') }

  return (
    <Dialog open={!cerrada && !silenciada} onClose={cerrar} fullWidth maxWidth="xs" aria-labelledby="titulo-aviso-papeletas">
      <DialogTitle id="titulo-aviso-papeletas" component="div" sx={{ pb: 1 }}>
        <Typography variant="overline" sx={{ display: 'block', color: 'text.secondary' }}>Procesión {aviso.year}</Typography>
        <Typography component="h2" variant="h5">
          {hayTitular ? 'Ya puedes pedir tu papeleta de sitio' : 'Ya se pueden pedir las papeletas de sitio'}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Typography sx={{ mb: 2 }}>Está abierta la solicitud. En tu cuenta falta por pedirla:</Typography>
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1 }}>
          {aviso.fichas.map(({ ficha, pedida }) => (
            <Box component="li" key={ficha.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <span>{ficha.nombre}{ficha.esTitular ? ' (tú)' : ''}</span>
              <Typography component="span" sx={{ color: pedida ? 'text.secondary' : 'secondary.main', fontWeight: 600 }}>{pedida ? '✓ Pedida' : 'Sin pedir'}</Typography>
            </Box>
          ))}
        </Box>
        <FormControlLabel
          sx={{ mt: 2, minHeight: 44 }}
          control={<Checkbox checked={noVolver} onChange={(e) => setNoVolver(e.target.checked)} />}
          label="No volver a mostrar este año"
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, flexWrap: 'wrap', gap: 1 }}>
        <Boton appVariant="outline" onClick={cerrar} sx={{ minHeight: 44 }}>Ahora no</Boton>
        <Boton onClick={pedir} sx={{ minHeight: 44 }}>Pedir las papeletas</Boton>
      </DialogActions>
    </Dialog>
  )
}
