import { useState } from 'react'
import {
  Alert, Box, Button, Checkbox, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { cobrarEnMesa, darDeAltaEnMesa, type DatosDeAlta } from '../../../lib/api/mesa'
import { CLAVE_CUOTAS_DE_HERMANO, leerCuotasDeHermano } from '../../../lib/api/cuotasDeHermano'
import type { Salida } from '../../../lib/api/salidas'
import { ESPERADO_DOCUMENTO, type TipoDocumento } from '../../../lib/validacion/identidad'
import { SelectorDocumento, documentoMal } from './CampoDocumento'
import BuscadorPersonas from './BuscadorPersonas'
import ListaDeLineas, { comoTexto, edadElUnoDeEnero, importeEscrito, type Linea } from './cobroEnMesa'
import { mensajeDeFallo, useClaveDeOperacion } from './enVivo'
import { euros, mensajeDe } from './formato'

/** Hasta esta edad el 1 de enero se paga la cuota pequeña (la misma cifra que `EDAD_CUOTA_MENOR` del servidor). */
const EDAD_CUOTA_MENOR = 11

/** Lo que sale de un alta: el aviso para la mesa y si quedó cobrada (entonces pasa a Túnicas). */
export interface AltaHecha {
  id: number
  nombre: string
  texto: string
  tono: 'success' | 'warning'
  cobrado: boolean
}

interface Props {
  onHecha: (alta: AltaHecha) => void
  onCancelar: () => void
  /** La salida de la mesa: el alta la apunta y cobra su cuota; el buscador del tutor pide su slug. */
  salida: Salida
}

type Quien = 'ADULTO' | 'MENOR'
type Tutor = { tipo: 'censo'; id: number; nombre: string } | { tipo: 'nuevo' } | null

const PARENTESCOS = [
  { valor: 'HIJO', etiqueta: 'Hijo o hija' },
  { valor: 'NIETO', etiqueta: 'Nieto o nieta' },
  { valor: 'SOBRINO', etiqueta: 'Sobrino o sobrina' },
  { valor: 'AHIJADO', etiqueta: 'Ahijado o ahijada' },
  { valor: 'OTRO', etiqueta: 'Otro' },
] as const

const VACIA = { nombre: '', primerApellido: '', segundoApellido: '', fechaNacimiento: '', sexo: '', tipoDocumento: 'DNI' as TipoDocumento, dni: '', telefono: '', email: '' }
const VACIO_TUTOR = { nombre: '', primerApellido: '', segundoApellido: '', tipoDocumento: 'DNI' as TipoDocumento, dni: '', telefono: '', email: '' }

/**
 * Dar de alta e inscribir en el momento a quien viene a salir y no está en el censo. Un
 * adulto abre su cuenta con su documento, correo y teléfono; un menor cuelga de la
 * de su tutor, que puede estar ya en el censo o abrirse aquí mismo. La ficha
 * nace en activo y sin número (Secretaría se lo pone al revisarla), apuntada
 * a la salida sin puesto, y con la invitación al área si se marca y hay correo.
 * Se cobra en el mismo paso, en efectivo: la cuota de hermano por su edad el
 * 1 de enero y la de la salida.
 */
export default function AltaEnMesa({ onHecha, onCancelar, salida }: Props) {
  const [quien, setQuien] = useState<Quien>('ADULTO')
  const [persona, setPersona] = useState(VACIA)
  const [tutor, setTutor] = useState<Tutor>(null)
  const [tutorNuevo, setTutorNuevo] = useState(VACIO_TUTOR)
  const [parentesco, setParentesco] = useState<DatosDeAlta['parentesco']>('HIJO')
  // Marcada por defecto, como en la ficha de Inscripción: solo sale si hay un correo al que mandarla.
  const [invitar, setInvitar] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cobro = useClaveDeOperacion()
  // Lo escrito a mano; sin tocar, vale el importe configurado.
  const [cuotaEscrita, setCuotaEscrita] = useState<string | null>(null)
  const [salidaEscrita, setSalidaEscrita] = useState<string | null>(null)

  // Los importes los pone Tesorería y solo ella los puede leer: para los demás cargos
  // (o con la configuración sin rellenar) la cuota se escribe aquí, como en la ficha.
  const cuotas = useQuery({ queryKey: CLAVE_CUOTAS_DE_HERMANO, queryFn: leerCuotasDeHermano, retry: false, staleTime: 5 * 60 * 1000 })

  const campo = (clave: keyof typeof VACIA, etiqueta: string, extra: object = {}) => (
    <TextField size="small" fullWidth label={etiqueta} value={persona[clave]} onChange={(e) => setPersona({ ...persona, [clave]: e.target.value })} {...extra} />
  )
  const campoTutor = (clave: keyof typeof VACIO_TUTOR, etiqueta: string, extra: object = {}) => (
    <TextField size="small" fullWidth required={clave !== 'segundoApellido'} label={etiqueta} value={tutorNuevo[clave]} onChange={(e) => setTutorNuevo({ ...tutorNuevo, [clave]: e.target.value })} {...extra} />
  )
  const opcional = (texto: string) => texto.trim() || undefined
  // Un menor cuelga de la cuenta de su tutor: su correo es el que cuenta. Con el tutor del censo no se sabe
  // aquí si lo tiene; la casilla sale y el servidor dice luego si la invitación pudo salir.
  const hayCorreo = quien === 'ADULTO'
    ? Boolean(persona.email.trim())
    : Boolean(persona.email.trim()) || tutor?.tipo === 'censo' || (tutor?.tipo === 'nuevo' && Boolean(tutorNuevo.email.trim()))
  const mandaInvitacion = hayCorreo && invitar

  const year = salida.anio
  const conDonativo = salida.cobro === 'DONATIVO'
  const salidaSinCuota = !conDonativo && salida.importeCuota === 0
  const nacimientoValido = /^\d{4}-\d{2}-\d{2}$/.test(persona.fechaNacimiento) && Number(persona.fechaNacimiento.slice(0, 4)) > 1900
  const edad = nacimientoValido ? Math.max(0, edadElUnoDeEnero(persona.fechaNacimiento, year)) : null
  const pequena = edad !== null && edad <= EDAD_CUOTA_MENOR
  const configurada = edad === null || !cuotas.data ? null : (pequena ? cuotas.data.hasta11 : cuotas.data.mayorDe11) ?? null
  const lineas: Linea[] = [
    ...(edad !== null ? [{
      clave: 'cuota-del-anio', tipo: 'cuota-del-anio' as const, titulo: `Cuota de hermano ${year}`,
      detalle: `${pequena ? '11 años o menos' : 'Mayor de 11 años'}: tenía ${edad} el 1 de enero`,
      deOtro: false, importe: configurada, editable: true, admiteCero: false, cuota: false,
    }] : []),
    ...(!salidaSinCuota ? [{
      clave: 'salida', tipo: 'salida' as const,
      titulo: conDonativo ? `Donativo de ${salida.nombre} ${year}` : `Cuota de salida · ${salida.nombre} ${year}`,
      detalle: conDonativo ? 'La voluntad: puede ser 0 y dejarse vacía' : 'Un solo precio para todos los puestos',
      deOtro: false, importe: conDonativo ? null : salida.importeCuota, editable: true, admiteCero: conDonativo, cuota: false,
    }] : []),
  ]
  const escritos: Record<string, string> = {
    'cuota-del-anio': cuotaEscrita ?? comoTexto(configurada),
    salida: salidaEscrita ?? comoTexto(conDonativo ? null : salida.importeCuota),
  }
  const importeDe = (l: Linea): number => {
    const n = importeEscrito(escritos[l.clave] ?? '')
    return n === null ? (l.admiteCero ? 0 : NaN) : n
  }
  const lineaValida = (l: Linea) => {
    const n = importeDe(l)
    return Number.isFinite(n) && n <= (l.tipo === 'salida' && conDonativo ? 1000 : 9999) && (l.admiteCero ? n >= 0 : n > 0)
  }
  const importesValidos = lineas.every(lineaValida)
  const total = importesValidos ? lineas.reduce((s, l) => s + Math.round(importeDe(l) * 100), 0) / 100 : NaN

  const enviar = async () => {
    setEnviando(true); setError(null)
    try {
      const alta = await darDeAltaEnMesa({
        nombre: persona.nombre.trim(),
        primerApellido: persona.primerApellido.trim(),
        segundoApellido: opcional(persona.segundoApellido),
        fechaNacimiento: persona.fechaNacimiento,
        sexo: (persona.sexo || undefined) as DatosDeAlta['sexo'],
        ...(persona.dni.trim() ? { tipoDocumento: persona.tipoDocumento, dni: persona.dni.trim() } : {}),
        telefono: opcional(persona.telefono),
        email: opcional(persona.email),
        // Con la salida, el alta apunta también (sin puesto) y a continuación se cobra.
        salida: salida.slug,
        ...(mandaInvitacion && { invitar: true }),
        ...(quien === 'MENOR' && { parentesco }),
        ...(quien === 'MENOR' && tutor?.tipo === 'censo' && { tutorHermanoId: tutor.id }),
        ...(quien === 'MENOR' && tutor?.tipo === 'nuevo' && {
          tutorNuevo: {
            nombre: tutorNuevo.nombre.trim(), primerApellido: tutorNuevo.primerApellido.trim(), segundoApellido: opcional(tutorNuevo.segundoApellido),
            tipoDocumento: tutorNuevo.tipoDocumento, dni: tutorNuevo.dni.trim(), telefono: tutorNuevo.telefono.trim(), email: tutorNuevo.email.trim(),
          },
        }),
      })
      const nombre = `${alta.nombre} ${alta.apellidos}`
      // Si apuntarlo o cobrarlo falla, el alta sigue hecha: se dice para que lo busquen en Inscripción, sin repetir el alta.
      let cobrado = false
      let sinCobrar = ''
      if (alta.solicitud) {
        try {
          const cuota = lineas.find((l) => l.tipo === 'cuota-del-anio')
          const deLaSalida = lineas.find((l) => l.tipo === 'salida')
          await cobrarEnMesa({
            hermanoId: alta.id,
            reciboIds: [],
            // La cuota de salida a 0 € no lleva línea: se manda con 0 para que la solicitud no quede «por cobrar».
            solicitudes: [{ solicitudId: alta.solicitud.solicitudId, importe: deLaSalida ? importeDe(deLaSalida) : 0 }],
            ...(cuota && { cuotaDelAnio: { year, importe: importeDe(cuota) } }),
            metodoPago: 'EFECTIVO',
            clave: cobro.clave,
          })
          cobro.renovar()
          cobrado = true
        } catch (e) {
          sinCobrar = mensajeDeFallo(e, 'No se ha podido cobrar.')
        }
      }
      const apuntado = alta.solicitud
        ? (cobrado ? `, apuntado y cobrado (${euros(total)}). Pasa a Túnicas` : `, apuntado, pero sin cobrar (${sinCobrar}) Búscalo en Inscripción para cobrarle`)
        : ', pero sin apuntar: búscalo y apúntalo'
      const invitacion = !mandaInvitacion ? ''
        : alta.invitacion === 'encolada' ? ' Le llega la invitación al área por correo.'
          : ' No se ha podido mandar la invitación: Secretaría se la manda luego.'
      onHecha({
        id: alta.id,
        nombre,
        // Sin número aunque el interruptor esté encendido: Secretaría lo revisa en Solicitudes y se lo pone.
        texto: `${nombre}, dado de alta${alta.numeroHermano === null ? ' (sin número: lo pone Secretaría)' : ` con el n.º ${alta.numeroHermano}`}${apuntado}.${invitacion}`,
        tono: !cobrado || (mandaInvitacion && alta.invitacion === 'no') ? 'warning' : 'success',
        cobrado,
      })
    } catch (e: unknown) {
      setError(mensajeDe(e, 'No se ha podido dar de alta.'))
    } finally {
      setEnviando(false)
    }
  }

  const listo = persona.nombre.trim() && persona.primerApellido.trim() && persona.fechaNacimiento
    && !documentoMal(persona.tipoDocumento, persona.dni)
    && (quien === 'ADULTO' ? persona.dni.trim() && persona.telefono.trim() && persona.email.trim() : tutor !== null)
    && !(quien === 'MENOR' && tutor?.tipo === 'nuevo' && documentoMal(tutorNuevo.tipoDocumento, tutorNuevo.dni))
    && importesValidos

  return (
    <Stack spacing={2} component="form" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
      <ToggleButtonGroup exclusive size="small" fullWidth value={quien} onChange={(_e, v: Quien | null) => v && setQuien(v)} aria-label="Quién se da de alta">
        <ToggleButton value="ADULTO">Adulto</ToggleButton>
        <ToggleButton value="MENOR">Menor de edad</ToggleButton>
      </ToggleButtonGroup>

      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <Box sx={{ gridColumn: '1 / -1' }}>{campo('nombre', 'Nombre', { required: true, autoFocus: true })}</Box>
        {campo('primerApellido', 'Primer apellido', { required: true })}
        {campo('segundoApellido', 'Segundo apellido')}
        {campo('fechaNacimiento', 'Nacimiento', { type: 'date', required: true, slotProps: { inputLabel: { shrink: true } } })}
        <TextField size="small" select label="Sexo" value={persona.sexo} onChange={(e) => setPersona({ ...persona, sexo: e.target.value })} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Sin indicar</MenuItem>
          <MenuItem value="HOMBRE">Hombre</MenuItem>
          <MenuItem value="MUJER">Mujer</MenuItem>
        </TextField>
        <SelectorDocumento valor={persona.tipoDocumento} onCambiar={(t) => setPersona({ ...persona, tipoDocumento: t })} />
        {campo('dni', quien === 'ADULTO' ? 'Número' : 'Número (si tiene)', {
          required: quien === 'ADULTO',
          error: documentoMal(persona.tipoDocumento, persona.dni),
          helperText: documentoMal(persona.tipoDocumento, persona.dni) ? ESPERADO_DOCUMENTO[persona.tipoDocumento] : undefined,
        })}
        {campo('telefono', quien === 'ADULTO' ? 'Teléfono' : 'Teléfono (si no, el del tutor)', { required: quien === 'ADULTO', slotProps: { htmlInput: { inputMode: 'tel' } } })}
        {campo('email', quien === 'ADULTO' ? 'Correo' : 'Correo (si no, el del tutor)', { type: 'email', required: quien === 'ADULTO' })}
      </Box>

      {hayCorreo && (
        <Box component="label" sx={{ display: 'grid', gridTemplateColumns: '40px minmax(0, 1fr)', alignItems: 'start', gap: 0.5, bgcolor: 'action.hover', borderRadius: 1, p: 1, cursor: 'pointer' }}>
          <Checkbox checked={invitar} onChange={(e) => setInvitar(e.target.checked)} sx={{ p: 0.75 }} />
          <Box sx={{ pt: 0.5 }}>
            <Typography sx={{ fontWeight: 600 }}>Mandarle la invitación para entrar al área</Typography>
            <Typography variant="body2" color="text.secondary">
              Pone su contraseña y completa lo que falta: bautismo, domicilio y foto. Vale 14 días.
            </Typography>
          </Box>
        </Box>
      )}
      {quien === 'ADULTO' && (
        <Typography variant="body2" color="text.secondary">
          Se le abre su cuenta con ese correo.{' '}
          {mandaInvitacion
            ? 'La invitación le llega al correo.'
            : 'Sin la invitación, Secretaría se la manda luego.'}
          {' '}Queda en activo para que pueda salir este año; Secretaría lo ve en Solicitudes, marcado «Alta en la mesa», para revisarlo y ponerle número.
        </Typography>
      )}

      {quien === 'MENOR' && (
        <Stack spacing={1.5}>
          <Typography sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'text.secondary' }}>Tutor</Typography>
          {tutor?.tipo === 'censo' ? (
            <Alert severity="success" icon={false} action={<Button color="inherit" size="small" onClick={() => setTutor(null)}>Cambiar</Button>}>
              Cuelga de la cuenta de {tutor.nombre}.
            </Alert>
          ) : tutor?.tipo === 'nuevo' ? (
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              <Box sx={{ gridColumn: '1 / -1' }}>{campoTutor('nombre', 'Nombre del tutor')}</Box>
              {campoTutor('primerApellido', 'Primer apellido')}
              {campoTutor('segundoApellido', 'Segundo apellido')}
              <SelectorDocumento valor={tutorNuevo.tipoDocumento} onCambiar={(t) => setTutorNuevo({ ...tutorNuevo, tipoDocumento: t })} />
              {campoTutor('dni', 'Número', {
                error: documentoMal(tutorNuevo.tipoDocumento, tutorNuevo.dni),
                helperText: documentoMal(tutorNuevo.tipoDocumento, tutorNuevo.dni) ? ESPERADO_DOCUMENTO[tutorNuevo.tipoDocumento] : undefined,
              })}
              {campoTutor('telefono', 'Teléfono', { slotProps: { htmlInput: { inputMode: 'tel' } } })}
              {campoTutor('email', 'Correo', { type: 'email' })}
              <Button size="small" onClick={() => setTutor(null)} sx={{ justifySelf: 'start' }}>Buscar tutor en el censo</Button>
            </Box>
          ) : (
            <>
              <BuscadorPersonas etiqueta="Buscar al tutor en el censo" salida={salida.slug} sinCensoImportado soloDeAlta onElegir={(p) => setTutor({ tipo: 'censo', id: p.id, nombre: `${p.nombre} ${p.apellidos}` })} />
              <Button size="small" onClick={() => setTutor({ tipo: 'nuevo' })} sx={{ alignSelf: 'start' }}>El tutor no está en el censo</Button>
            </>
          )}
          <TextField size="small" select label="Qué es del tutor" value={parentesco} onChange={(e) => setParentesco(e.target.value as DatosDeAlta['parentesco'])}>
            {PARENTESCOS.map((p) => <MenuItem key={p.valor} value={p.valor}>{p.etiqueta}</MenuItem>)}
          </TextField>
        </Stack>
      )}

      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <Typography component="legend" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'success.main', mb: 1 }}>Lo que paga hoy, en efectivo</Typography>
        <ListaDeLineas
          lineas={lineas}
          escritos={escritos}
          onEscrito={(clave, texto) => (clave === 'salida' ? setSalidaEscrita(texto) : setCuotaEscrita(texto))}
          lineaValida={lineaValida}
          importeDe={importeDe}
          total={total}
        />
        {edad === null && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>La cuota de hermano sale al poner la fecha de nacimiento.</Typography>}
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <Button onClick={onCancelar} disabled={enviando}>Cancelar</Button>
        <Button type="submit" variant="contained" disabled={enviando || !listo}>
          Dar de alta, apuntar y cobrar{Number.isFinite(total) ? ` ${euros(total)}` : ''}
        </Button>
      </Stack>
    </Stack>
  )
}
