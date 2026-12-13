import { useState } from 'react'
import { Alert, Box, Button, Checkbox, Stack, TextField, Typography } from '@mui/material'
import { cancelarSolicitud, corregirFicha, inscribirEnMesa, type FichaDeMesa } from '../../../lib/api/mesa'
import type { Salida } from '../../../lib/api/salidas'
import Pildora from '../listados/Pildora'
import { SelectorDocumento, documentoMal } from './CampoDocumento'
import { ESPERADO_DOCUMENTO } from '../../../lib/validacion/identidad'
import { AvisoSituacion, type Aviso } from './piezas'
import { leyenda, useDatosPersona } from './datosDeLaFicha'
import { mensajeDeFallo, useClaveDeOperacion } from './enVivo'

/** Lo que Apuntar recuerda de quien acaba de apuntar, para la lista «Apuntados aquí hoy». */
export interface ApuntadoAqui {
  id: number
  nombre: string
  detalle: string
}

interface Props {
  ficha: FichaDeMesa
  salida: Salida
  role: string
  onHecho: (aviso: Aviso) => void
  onRecargar: () => void
  onApuntado: (quien: ApuntadoAqui) => void
}

const NOMBRE_SITUACION = { activo: 'En activo', baja: 'De baja', pendiente: 'Alta pendiente' } as const

/**
 * Apuntar: dos personas en la mesa, sin puesto ni cobro. Se confirma el
 * contacto con quien está delante, se le manda (si procede) la invitación al
 * área y se le apunta a la salida; el puesto lo decide Túnicas y el dinero,
 * Tesorería. Aquí solo se tocan el teléfono, el correo y el documento (lo
 * único que el cargo «Mesa: apuntar» puede corregir), y por eso no hay más campos.
 */
export default function ZonaApuntar({ ficha, salida, role, onHecho, onRecargar, onApuntado }: Props) {
  const { datos, setDatos, correccion, contactoCompleto } = useDatosPersona(ficha)
  // Marcada por defecto: lo normal es que quien viene sin cuenta la reciba.
  const [invitar, setInvitar] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { clave, renovar } = useClaveDeOperacion()
  const quien = `${ficha.nombre} ${ficha.primerApellido ?? ficha.apellidos}`.trim()
  const salioAntes = ficha.salidaAnterior ?? (ficha.anterior ? { anio: ficha.anterior.year, puesto: ficha.anterior.puesto } : null)

  if (ficha.papeleta) {
    return <Alert severity="info">Ya recogió su papeleta: {ficha.papeleta.puesto}.</Alert>
  }
  if (ficha.solicitud) {
    return <Alert severity="info">Ya está apuntado{ficha.solicitud.cobrada ? ' y pagado' : ': que pase a Tesorería'}.</Alert>
  }

  const dniMal = contactoCompleto && documentoMal(datos.tipoDocumento, datos.dni)
  const activo = ficha.situacion === 'activo'
  const conInvitacion = ficha.invitable
  const mandaInvitacion = conInvitacion && invitar

  const apuntar = async () => {
    setEnviando(true); setError(null)
    try {
      const cambios = correccion()
      if (Object.keys(cambios).length > 0) await corregirFicha(ficha.id, cambios)
      const r = await inscribirEnMesa({
        hermanoId: ficha.id,
        salida: ficha.salida,
        clave,
        ...(mandaInvitacion && { invitar: true }),
      })
      renovar()
      const invitacionFallida = mandaInvitacion && r.invitacion === 'no'
      const aparte = mandaInvitacion
        ? (r.invitacion === 'encolada' ? ' Le llega la invitación al área por correo.' : ' No se ha podido mandar la invitación: Secretaría se la manda luego.')
        : ''
      const detalle = ficha.cuentaWeb === 'activa' ? 'Ya tenía cuenta' : mandaInvitacion ? (invitacionFallida ? 'Invitación sin enviar' : 'Invitación enviada') : 'Sin invitación'
      onApuntado({ id: ficha.id, nombre: quien, detalle })
      onHecho({
        tono: invitacionFallida ? 'warning' : 'success',
        texto: `${quien}, apuntado. Que pase a Tesorería.${aparte}`,
        // Un clic de más se deshace desde el aviso.
        deshacer: async (): Promise<Aviso> => { await cancelarSolicitud(r.solicitudId); return { tono: 'info', texto: `Deshecho: ${quien} ya no está apuntado.` } },
      })
    } catch (e) {
      setError(mensajeDeFallo(e, 'No se ha podido apuntar.'))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Stack spacing={2} component="form" onSubmit={(e) => { e.preventDefault(); if (activo && !enviando && !dniMal) void apuntar() }}>
      <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pildora texto={ficha.cuentaWeb === 'sin-cuenta' ? 'Sin cuenta en la web' : 'Ya tiene cuenta en la web'} tono={ficha.cuentaWeb === 'sin-cuenta' ? 'aviso' : 'neutro'} />
        <Pildora texto={NOMBRE_SITUACION[ficha.situacion]} tono={activo ? 'ok' : 'aviso'} />
      </Stack>

      {!activo && (
        <AvisoSituacion ficha={ficha} role={role} onRecargar={onRecargar} />
      )}

      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        <Typography component="legend" sx={{ gridColumn: '1 / -1', ...leyenda }}>Contacto y documento</Typography>
        <TextField
          size="small" label="Teléfono" value={datos.telefono} onChange={(e) => setDatos({ ...datos, telefono: e.target.value })}
          slotProps={{ htmlInput: { inputMode: 'tel', readOnly: !contactoCompleto } }}
        />
        <TextField
          size="small" label="Correo" value={datos.email} onChange={(e) => setDatos({ ...datos, email: e.target.value })}
          slotProps={{ htmlInput: { readOnly: !contactoCompleto } }}
        />
        <Box sx={{ opacity: contactoCompleto ? 1 : 0.7 }}>
          {contactoCompleto
            ? <SelectorDocumento valor={datos.tipoDocumento} onCambiar={(t) => setDatos({ ...datos, tipoDocumento: t })} />
            : <TextField size="small" fullWidth label="Documento" value={datos.tipoDocumento} slotProps={{ htmlInput: { readOnly: true } }} />}
        </Box>
        <TextField
          size="small" label="Número" value={datos.dni} onChange={(e) => setDatos({ ...datos, dni: e.target.value })}
          error={dniMal} helperText={dniMal ? ESPERADO_DOCUMENTO[datos.tipoDocumento] : undefined}
          slotProps={{ htmlInput: { readOnly: !contactoCompleto } }}
        />
      </Box>

      {activo && conInvitacion && (
        <Box component="label" sx={{ display: 'grid', gridTemplateColumns: '40px minmax(0, 1fr)', alignItems: 'start', gap: 0.5, bgcolor: 'action.hover', borderRadius: 1, p: 1, cursor: 'pointer' }}>
          <Checkbox checked={invitar} onChange={(e) => setInvitar(e.target.checked)} sx={{ p: 0.75 }} />
          <Box sx={{ pt: 0.5 }}>
            <Typography sx={{ fontWeight: 600 }}>Mandarle la invitación para entrar al área</Typography>
            <Typography variant="body2" color="text.secondary">
              Le llega al correo un enlace para poner su contraseña y revisar sus datos. Vale 14 días.
            </Typography>
          </Box>
        </Box>
      )}
      {activo && !conInvitacion && ficha.cuentaWeb === 'sin-cuenta' && (
        <Typography variant="body2" color="text.secondary">Sin correo en su ficha no se le puede mandar la invitación al área.</Typography>
      )}

      <Box sx={{ borderTop: 1, borderColor: 'divider', pt: 1.5 }}>
        <Typography sx={leyenda}>{salida.nombre} {ficha.year}</Typography>
        <Typography>
          El puesto se decide en Túnicas.
          {salioAntes && <> En {salioAntes.anio} salió de <b>{salioAntes.puesto}</b>.</>}
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      {activo && (
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <Button type="submit" variant="contained" size="large" disabled={enviando} sx={{ bgcolor: '#1d6f6a', '&:hover': { bgcolor: '#17605b' } }}>
            {enviando ? 'Un momento…' : 'Apuntar y mandar a Tesorería'}
          </Button>
        </Stack>
      )}
    </Stack>
  )
}
