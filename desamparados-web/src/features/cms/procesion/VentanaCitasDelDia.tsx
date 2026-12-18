import { useMemo, useState } from 'react'
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  InputAdornment, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'
import { useQuery } from '@tanstack/react-query'
import { citasDelDia, type CitaDelDia, type TurnoDeReparto } from '../../../lib/api/procesion'
import { diaEnMadrid } from '../../../lib/horaDeMadrid'
import { Dato, DatosDeFicha, Ficha, ListaDeFichas } from '../listados/Fichas'
import Pildora from '../listados/Pildora'
import { useEnFichas } from '../listados/useEnFichas'
import { estadoVisible } from './estadoDeCita'

const ZONA = 'Europe/Madrid'
const formatoDia = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const formatoHora = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' })
const formatoApuntada = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, day: 'numeric', month: 'short' })
const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)
// Sin tildes ni mayúsculas: en la mesa se busca como se oye, no como se escribe.
const llano = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const origenEscrito = (o: CitaDelDia['origen']) => (o === 'WEB' ? 'Por la web' : o === 'MESA' ? 'En la mesa' : null)

interface Props { turno: TurnoDeReparto; ahora: number; onCerrar: () => void }

/** Quién eligió un día de reparto y si ya vino. Solo lectura: el nombre y poco más. */
export default function VentanaCitasDelDia({ turno, ahora, onCerrar }: Props) {
  const enFichas = useEnFichas()
  const [busqueda, setBusqueda] = useState('')
  const [verAnuladas, setVerAnuladas] = useState(false)
  const { data, isPending, isError, error } = useQuery({ queryKey: ['citas-del-dia', turno.id], queryFn: () => citasDelDia(turno.id), staleTime: 0 })

  const instante = useMemo(() => new Date(ahora), [ahora])
  const pasado = new Date(turno.horaFin).getTime() < ahora
  const hoy = diaEnMadrid(turno.fecha) === diaEnMadrid(instante)
  const filas = useMemo(() => (data ?? []).map((c) => ({ ...c, visible: estadoVisible(c.estado, turno, instante) })), [data, turno, instante])
  const vivas = filas.filter((c) => c.estado !== 'CANCELADA')
  const anuladas = filas.length - vivas.length

  const vinieron = vivas.filter((c) => c.visible.texto === 'Vino').length
  const noVinieron = vivas.filter((c) => c.visible.texto === 'No vino').length
  const porVenir = vivas.length - vinieron - noVinieron
  const resumen = [
    vinieron > 0 && `${vinieron} ${vinieron === 1 ? 'vino' : 'vinieron'}`,
    noVinieron > 0 && `${noVinieron} ${noVinieron === 1 ? 'no vino' : 'no vinieron'}`,
    porVenir > 0 && `${porVenir} por venir`,
  ].filter(Boolean).join(', ')

  const buscado = llano(busqueda.trim())
  const visibles = (verAnuladas ? filas : vivas).filter((c) => !buscado || llano(c.nombre).includes(buscado))

  const titulo = `${mayuscula(formatoDia.format(new Date(turno.fecha)))}${pasado ? ' · pasado' : hoy ? ' · hoy' : ''}`
  const horario = `De ${formatoHora.format(new Date(turno.horaInicio))} a ${formatoHora.format(new Date(turno.horaFin))} · ${vivas.length} ${vivas.length === 1 ? 'cita' : 'citas'}`
  const vacio = busqueda.trim() ? 'Nadie con ese nombre este día.' : 'Nadie ha elegido este día todavía.'

  const cuando = (c: CitaDelDia) => `${formatoApuntada.format(new Date(c.apuntadaEl)).replace('.', '')}${origenEscrito(c.origen) ? ` · ${origenEscrito(c.origen)}` : ''}`
  const puesto = (c: CitaDelDia) => c.puesto ?? <Box component="span" sx={{ color: 'text.secondary' }}>Sin puesto</Box>

  return (
    <Dialog open onClose={onCerrar} fullScreen={enFichas} maxWidth="md" fullWidth aria-labelledby="citas-del-dia-titulo">
      <DialogTitle id="citas-del-dia-titulo" sx={{ pr: 7 }}>
        {titulo}
        <Typography sx={{ fontSize: 14, color: 'text.secondary', fontWeight: 400 }}>{horario}</Typography>
        <IconButton aria-label="Cerrar" onClick={onCerrar} sx={{ position: 'absolute', right: 8, top: 8 }}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent>
        {isPending && <CircularProgress aria-label="Cargando las citas" />}
        {isError && <Alert severity="error">{error instanceof Error ? error.message : 'No se han podido cargar las citas.'}</Alert>}
        {data && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 1, mt: 0.5 }}>
              <TextField
                type="search" size="small" placeholder="Buscar por nombre" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                sx={{ flex: '1 1 240px', maxWidth: 360 }}
                slotProps={{
                  htmlInput: { 'aria-label': 'Buscar en este día' },
                  input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
                }}
              />
              {resumen && <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{resumen}.</Typography>}
            </Box>
            {anuladas > 0 && (
              <FormControlLabel sx={{ mb: 1 }} control={<Checkbox checked={verAnuladas} onChange={(e) => setVerAnuladas(e.target.checked)} />} label={`Ver anuladas (${anuladas})`} />
            )}
            {enFichas ? (
              <ListaDeFichas etiqueta="Citas del día" vacia={visibles.length === 0 ? vacio : undefined}>
                {visibles.map((c) => (
                  <Ficha
                    key={c.id}
                    acciones={<Pildora texto={c.visible.texto} tono={c.visible.tono} />}
                    titulo={<Typography sx={{ fontWeight: 600 }}>{c.nombre}</Typography>}
                  >
                    <DatosDeFicha>
                      <Dato etiqueta="Puesto">{puesto(c)}</Dato>
                      <Dato etiqueta="Se apuntó">{cuando(c)}</Dato>
                    </DatosDeFicha>
                  </Ficha>
                ))}
              </ListaDeFichas>
            ) : (
              <Table size="small" aria-label="Citas del día">
                <TableHead>
                  <TableRow>
                    <TableCell>Nombre</TableCell>
                    <TableCell>Puesto</TableCell>
                    <TableCell>Se apuntó</TableCell>
                    <TableCell>Estado</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibles.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell sx={{ fontWeight: 600 }}>{c.nombre}</TableCell>
                      <TableCell>{puesto(c)}</TableCell>
                      <TableCell>
                        {formatoApuntada.format(new Date(c.apuntadaEl)).replace('.', '')}
                        {origenEscrito(c.origen) && <Typography component="div" sx={{ fontSize: 12, color: 'text.secondary' }}>{origenEscrito(c.origen)}</Typography>}
                      </TableCell>
                      <TableCell><Pildora texto={c.visible.texto} tono={c.visible.tono} /></TableCell>
                    </TableRow>
                  ))}
                  {visibles.length === 0 && (
                    <TableRow><TableCell colSpan={4} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>{vacio}</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onCerrar}>Cerrar</Button></DialogActions>
    </Dialog>
  )
}
