import { useState, type ComponentProps } from 'react'
import { Alert, Box, Button, Divider, FormControl, FormControlLabel, FormLabel, MenuItem, Paper, Radio, RadioGroup, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import { Helmet } from 'react-helmet-async'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { CLAVE_PANEL_HOY } from '../../app/usePanelDeHoy'
import { useModulos } from '../../hooks/useModulos'
import { darDeAltaEnSecretaria, type AdminBrother, type CorreoDelAlta, type CuerpoDeAltaEnSecretaria, type RespuestaDeAltaEnSecretaria } from '../../lib/api/hermanos'
import type { EstadoCivil, Sexo, TitularidadCuenta } from '../../lib/api/perfil'
import {
  ESPERADO_DOCUMENTO, NOMBRE_DOCUMENTO, TIPOS_DOCUMENTO, documentoValido, esCodigoPostalValido, esIbanValido, esTelefonoValido, esTextoValido,
  normalizarDocumento, normalizarIban, normalizarTelefono, type TipoDocumento,
} from '../../lib/validacion/identidad'
import { ESTADO_CIVIL, SEXO } from '../areaHermano/perfil/etiquetas'
import { site } from '../../config/site'
import { ANCHO_EDICION } from './PantallaEdicion'
import BuscadorDeTutor from './censo/BuscadorDeTutor'
import MenoresDelAlta, { menorCompleto, menorParaLaApi, menorVacio, type ApellidosSugeridos, type MenorEscrito } from './censo/MenoresDelAlta'

type Caso = 'ADULTO' | 'MENORES'
type Tutor = { tipo: 'censo'; id: number; nombre: string } | { tipo: 'nuevo' } | null

const ADULTO_VACIO = {
  nombre: '', primerApellido: '', segundoApellido: '', tipoDocumento: 'DNI' as TipoDocumento, dni: '', fechaNacimiento: '',
  sexo: '' as '' | Sexo, estadoCivil: '' as '' | EstadoCivil, telefono: '', email: '',
  direccion: '', poblacion: '', codigoPostal: '', provincia: '',
  fechaBautismo: '', lugarBautismo: '', parroquiaBautismo: '',
}
const TUTOR_VACIO = { nombre: '', primerApellido: '', segundoApellido: '', tipoDocumento: 'DNI' as TipoDocumento, dni: '', telefono: '', email: '' }

const TITULARIDAD: Record<TitularidadCuenta, string> = {
  PROPIA: 'Sí, es titular',
  FAMILIAR_HERMANO: 'No, es un familiar hermano o hermana',
  OTRA_PERSONA: 'No, es otra persona',
}

/** Cómo se cuenta lo del correo al volver al censo (maqueta 2): lo que ha pasado de verdad, según el servidor. */
const AVISO_DEL_CORREO: Record<CorreoDelAlta, string> = {
  invitacion: 'Le llegará un correo para poner su contraseña.',
  'aviso-al-tutor': 'Se le ha avisado por correo de que tiene menores nuevos.',
  'sin-correo': 'No tiene cuenta. Si luego quiere entrar al área de hermanos, usará «Ya soy hermano».',
  'area-apagada': 'El área de hermanos está apagada: invítalo más adelante desde «Primer acceso».',
  'correo-fallido': 'El correo no ha salido: avísale tú o, si su cuenta es nueva, invítalo desde «Primer acceso».',
}

const correoValido = (valor: string) => z.email().max(254).safeParse(valor.trim()).success
const documentoMal = (tipo: TipoDocumento, numero: string) => !!numero.trim() && !documentoValido(tipo, numero)
const opcional = (texto: string) => texto.trim() || undefined

const Titulo = ({ children }: { children: string }) => <Typography variant="h6" component="h2" sx={{ mb: 2 }}>{children}</Typography>
const Rejilla = ({ children }: { children: React.ReactNode }) => (
  <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>{children}</Box>
)
const Ancho = ({ children }: { children: React.ReactNode }) => <Box sx={{ gridColumn: '1 / -1' }}>{children}</Box>

/**
 * Secretaría da de alta a quien se presenta en persona: un adulto (con los
 * menores a su cargo si los trae) o solo menores con el adulto que los trae.
 * La ficha nace activa, sin pasar por Solicitudes. Al guardar se vuelve al
 * censo con la ficha abierta y el aviso de qué ha pasado con el correo.
 */
export default function AltaEnSecretariaPage() {
  const navegar = useNavigate()
  const queryClient = useQueryClient()
  // La API no deja domiciliar sin remesas: ni se ofrece.
  const conRemesas = useModulos().activo('remesas')
  const [caso, setCaso] = useState<Caso>('ADULTO')
  const [adulto, setAdulto] = useState(ADULTO_VACIO)
  const [forma, setForma] = useState<'EFECTIVO' | 'DOMICILIACION'>('EFECTIVO')
  const [iban, setIban] = useState('')
  const [titularidad, setTitularidad] = useState<TitularidadCuenta>('PROPIA')
  const [titularCuenta, setTitularCuenta] = useState('')
  const [tutor, setTutor] = useState<Tutor>(null)
  const [tutorNuevo, setTutorNuevo] = useState(TUTOR_VACIO)
  const [menores, setMenores] = useState<MenorEscrito[]>([])
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cambiarCaso = (nuevo: Caso) => {
    setCaso(nuevo)
    setError(null)
    // Con solo menores no puede quedar la lista vacía: se empieza con uno.
    if (nuevo === 'MENORES' && menores.length === 0) setMenores([menorVacio()])
  }

  // Los apellidos que se proponen a un hijo: los del adulto de este alta.
  const sugeridos: ApellidosSugeridos = caso === 'ADULTO'
    ? { primer: adulto.primerApellido, segundo: adulto.segundoApellido }
    : tutor?.tipo === 'nuevo' ? { primer: tutorNuevo.primerApellido, segundo: tutorNuevo.segundoApellido } : { primer: '', segundo: '' }

  const campo = (clave: keyof typeof ADULTO_VACIO, etiqueta: string, extra: Partial<ComponentProps<typeof TextField>> = {}) => (
    <TextField fullWidth label={etiqueta} value={adulto[clave]} onChange={(e) => setAdulto({ ...adulto, [clave]: e.target.value })} {...extra} />
  )
  const campoTutor = (clave: keyof typeof TUTOR_VACIO, etiqueta: string, extra: Partial<ComponentProps<typeof TextField>> = {}) => (
    <TextField fullWidth required={clave !== 'segundoApellido'} label={etiqueta} value={tutorNuevo[clave]} onChange={(e) => setTutorNuevo({ ...tutorNuevo, [clave]: e.target.value })} {...extra} />
  )
  const selectorDocumento = (valor: TipoDocumento, onCambiar: (t: TipoDocumento) => void, etiqueta = 'Documento') => (
    <TextField select fullWidth label={etiqueta} value={valor} onChange={(e) => onCambiar(e.target.value as TipoDocumento)}>
      {TIPOS_DOCUMENTO.map((t) => <MenuItem key={t} value={t}>{NOMBRE_DOCUMENTO[t]}</MenuItem>)}
    </TextField>
  )

  const dniMal = documentoMal(adulto.tipoDocumento, adulto.dni)
  const telefonoMal = !!adulto.telefono.trim() && !esTelefonoValido(adulto.telefono)
  const postalMal = !!adulto.codigoPostal.trim() && !esCodigoPostalValido(adulto.codigoPostal)
  const correoMal = !!adulto.email.trim() && !correoValido(adulto.email)
  const ibanMal = !!iban.trim() && !esIbanValido(iban)
  const tutorDniMal = documentoMal(tutorNuevo.tipoDocumento, tutorNuevo.dni)
  const tutorTelefonoMal = !!tutorNuevo.telefono.trim() && !esTelefonoValido(tutorNuevo.telefono)
  const tutorCorreoMal = !!tutorNuevo.email.trim() && !correoValido(tutorNuevo.email)

  const adultoListo = [adulto.nombre, adulto.primerApellido, adulto.dni, adulto.fechaNacimiento, adulto.sexo, adulto.estadoCivil, adulto.telefono, adulto.direccion, adulto.poblacion, adulto.codigoPostal, adulto.provincia]
    .every((v) => v.trim() !== '')
    && !dniMal && !telefonoMal && !postalMal && !correoMal
    && [adulto.nombre, adulto.primerApellido, adulto.segundoApellido, adulto.direccion, adulto.poblacion, adulto.provincia].every((v) => !v.trim() || esTextoValido(v))
    && (forma === 'EFECTIVO' || (!!iban.trim() && !ibanMal && (titularidad === 'PROPIA' || !!titularCuenta.trim())))
  const tutorListo = tutor?.tipo === 'censo'
    || (tutor?.tipo === 'nuevo'
      && [tutorNuevo.nombre, tutorNuevo.primerApellido, tutorNuevo.dni, tutorNuevo.telefono, tutorNuevo.email].every((v) => v.trim() !== '')
      && !tutorDniMal && !tutorTelefonoMal && !tutorCorreoMal)
  const menoresListos = menores.every((m) => menorCompleto(m, sugeridos))
  const listo = caso === 'ADULTO' ? adultoListo && menoresListos : tutorListo && menores.length > 0 && menoresListos

  const construirCuerpo = (): CuerpoDeAltaEnSecretaria => {
    const paraLaApi = menores.map((m) => menorParaLaApi(m, sugeridos))
    if (caso === 'MENORES') {
      return {
        tutor: tutor?.tipo === 'censo'
          ? { hermanoId: tutor.id }
          : {
            nuevo: {
              nombre: tutorNuevo.nombre.trim(), primerApellido: tutorNuevo.primerApellido.trim(), segundoApellido: opcional(tutorNuevo.segundoApellido),
              tipoDocumento: tutorNuevo.tipoDocumento, dni: normalizarDocumento(tutorNuevo.dni, tutorNuevo.tipoDocumento),
              telefono: normalizarTelefono(tutorNuevo.telefono), email: tutorNuevo.email.trim(),
            },
          },
        menores: paraLaApi,
      }
    }
    return {
      adulto: {
        nombre: adulto.nombre.trim(), primerApellido: adulto.primerApellido.trim(), segundoApellido: opcional(adulto.segundoApellido),
        tipoDocumento: adulto.tipoDocumento, dni: normalizarDocumento(adulto.dni, adulto.tipoDocumento),
        fechaNacimiento: adulto.fechaNacimiento, sexo: adulto.sexo as Sexo, estadoCivil: adulto.estadoCivil as EstadoCivil,
        telefono: normalizarTelefono(adulto.telefono), email: opcional(adulto.email),
        direccion: adulto.direccion.trim(), poblacion: adulto.poblacion.trim(), codigoPostal: adulto.codigoPostal.trim(), provincia: adulto.provincia.trim(),
        fechaBautismo: opcional(adulto.fechaBautismo), lugarBautismo: opcional(adulto.lugarBautismo), parroquiaBautismo: opcional(adulto.parroquiaBautismo),
        pago: forma === 'EFECTIVO'
          ? { forma }
          : { forma, iban: normalizarIban(iban), titularidad, ...(titularidad !== 'PROPIA' ? { titularCuenta: titularCuenta.trim() } : {}) },
      },
      ...(paraLaApi.length > 0 ? { menores: paraLaApi } : {}),
    }
  }

  const enviar = async () => {
    if (enviando || !listo) return
    setEnviando(true); setError(null)
    try {
      const respuesta: RespuestaDeAltaEnSecretaria = await darDeAltaEnSecretaria(construirCuerpo())
      void queryClient.invalidateQueries({ queryKey: CLAVE_PANEL_HOY })
      void queryClient.invalidateQueries({ queryKey: ['hermanos'] })
      const fichas = respuesta.hermanoIds.length
      const aviso = `Alta hecha: ${fichas === 1 ? '1 ficha' : `${fichas} fichas`}. ${AVISO_DEL_CORREO[respuesta.correo]}`
      navegar(`/cms/hermanos?ficha=${respuesta.titularId ?? respuesta.hermanoIds[0]}`, { state: { aviso } })
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'No se ha podido dar de alta.')
      setEnviando(false)
    }
  }

  return (
    <>
      <Helmet><title>{`Dar de alta | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <Box sx={{ maxWidth: ANCHO_EDICION, mx: 'auto' }}>
        <Button component={Link} to="/cms/hermanos" size="small" startIcon={<ChevronLeftIcon />} sx={{ mb: 1, color: 'text.secondary', minHeight: 44 }}>
          Volver al censo
        </Button>
        <Typography variant="h2" component="h1" sx={{ mb: 0.5 }}>Dar de alta</Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
          Para quien se presenta en Secretaría. La ficha nace activa, sin pasar por Solicitudes.
        </Typography>

        <Paper component="form" sx={{ p: { xs: 1.5, sm: 2.5, md: 4 } }} noValidate onSubmit={(e) => { e.preventDefault(); void enviar() }}>
          <ToggleButtonGroup exclusive fullWidth value={caso} onChange={(_e, v: Caso | null) => v && cambiarCaso(v)} aria-label="Quién se da de alta" sx={{ mb: 4, '& .MuiToggleButton-root': { minHeight: 48 } }}>
            <ToggleButton value="ADULTO">Un adulto</ToggleButton>
            <ToggleButton value="MENORES">Solo menores</ToggleButton>
          </ToggleButtonGroup>

          {caso === 'ADULTO' ? (
            <Stack spacing={4}>
              <Box>
                <Titulo>Datos personales</Titulo>
                <Rejilla>
                  <Ancho>{campo('nombre', 'Nombre', { required: true, autoComplete: 'off' })}</Ancho>
                  {campo('primerApellido', 'Primer apellido', { required: true })}
                  {campo('segundoApellido', 'Segundo apellido')}
                  {selectorDocumento(adulto.tipoDocumento, (t) => setAdulto({ ...adulto, tipoDocumento: t }))}
                  {campo('dni', 'Número del documento', { required: true, error: dniMal, helperText: dniMal ? ESPERADO_DOCUMENTO[adulto.tipoDocumento] : undefined })}
                  {campo('fechaNacimiento', 'Fecha de nacimiento', { type: 'date', required: true, slotProps: { inputLabel: { shrink: true } } })}
                  <TextField select fullWidth required label="Sexo" value={adulto.sexo} onChange={(e) => setAdulto({ ...adulto, sexo: e.target.value as Sexo })}>
                    {(Object.entries(SEXO) as [Sexo, string][]).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                  </TextField>
                  <TextField select fullWidth required label="Estado civil" value={adulto.estadoCivil} onChange={(e) => setAdulto({ ...adulto, estadoCivil: e.target.value as EstadoCivil })}>
                    {(Object.entries(ESTADO_CIVIL) as [EstadoCivil, string][]).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                  </TextField>
                </Rejilla>
              </Box>
              <Divider />
              <Box>
                <Titulo>Contacto</Titulo>
                <Rejilla>
                  {campo('telefono', 'Teléfono móvil', { required: true, error: telefonoMal, helperText: telefonoMal ? 'Nueve dígitos' : undefined, slotProps: { htmlInput: { inputMode: 'tel' } } })}
                  {campo('email', 'Correo electrónico (opcional)', {
                    type: 'email', error: correoMal,
                    helperText: correoMal ? 'Revisa el correo' : 'Con correo se le abre cuenta y le llega la invitación. Sin él, solo queda la ficha.',
                  })}
                  <Ancho>{campo('direccion', 'Dirección', { required: true })}</Ancho>
                  {campo('poblacion', 'Población', { required: true })}
                  {campo('codigoPostal', 'Código postal', { required: true, error: postalMal, helperText: postalMal ? 'Cinco dígitos' : undefined, slotProps: { htmlInput: { inputMode: 'numeric' } } })}
                  {campo('provincia', 'Provincia', { required: true })}
                </Rejilla>
              </Box>
              <Divider />
              <Box>
                <Titulo>Bautismo (opcional)</Titulo>
                <Rejilla>
                  {campo('fechaBautismo', 'Fecha de bautismo', { type: 'date', slotProps: { inputLabel: { shrink: true } } })}
                  {campo('lugarBautismo', 'Bautizado/a en')}
                  <Ancho>{campo('parroquiaBautismo', 'Parroquia de bautismo')}</Ancho>
                </Rejilla>
              </Box>
              <Divider />
              <Box>
                <Titulo>Cuota</Titulo>
                <Stack spacing={2}>
                  <TextField select fullWidth label="Forma de pago" value={forma} onChange={(e) => setForma(e.target.value as typeof forma)}>
                    <MenuItem value="EFECTIVO">En Secretaría, en efectivo</MenuItem>
                    {conRemesas && <MenuItem value="DOMICILIACION">Domiciliación bancaria</MenuItem>}
                  </TextField>
                  {forma === 'DOMICILIACION' && (
                    <>
                      <TextField
                        fullWidth required label="IBAN" value={iban} onChange={(e) => setIban(e.target.value)} autoComplete="off"
                        placeholder="ES00 0000 0000 0000 0000 0000" error={ibanMal}
                        helperText={ibanMal ? 'Revisa el IBAN: los dígitos de control no cuadran' : undefined}
                        slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
                      />
                      <FormControl>
                        <FormLabel id="alta-titularidad" sx={{ fontSize: 15, color: 'text.primary', '&.Mui-focused': { color: 'text.primary' } }}>¿Es titular de la cuenta?</FormLabel>
                        <RadioGroup aria-labelledby="alta-titularidad" value={titularidad} onChange={(e) => setTitularidad(e.target.value as TitularidadCuenta)}>
                          {(Object.entries(TITULARIDAD) as [TitularidadCuenta, string][]).map(([v, t]) => <FormControlLabel key={v} value={v} control={<Radio />} label={t} />)}
                        </RadioGroup>
                      </FormControl>
                      {titularidad !== 'PROPIA' && (
                        <TextField fullWidth required label="Nombre y apellidos del titular" value={titularCuenta} onChange={(e) => setTitularCuenta(e.target.value)} autoComplete="off" />
                      )}
                    </>
                  )}
                </Stack>
              </Box>
              <Divider />
              <Box>
                <Titulo>Menores a su cargo (opcional)</Titulo>
                <MenoresDelAlta menores={menores} onCambiar={setMenores} sugeridos={sugeridos} conAdulto />
              </Box>
            </Stack>
          ) : (
            <Stack spacing={4}>
              <Box>
                <Titulo>Adulto que los trae</Titulo>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Puede ser padre, madre, abuelo, tío, padrino… Los menores entran en su familia.
                </Typography>
                {tutor?.tipo === 'censo' ? (
                  <Alert severity="success" icon={false} action={<Button color="inherit" size="small" onClick={() => setTutor(null)}>Cambiar</Button>}>
                    Los menores entran en la familia de {tutor.nombre}. Se le avisará por correo de que tiene menores nuevos.
                  </Alert>
                ) : tutor?.tipo === 'nuevo' ? (
                  <Stack spacing={2}>
                    <Alert severity="info">No es hermano: se le abre una cuenta, sin ficha, para llevar a sus menores. Le llegará una invitación por correo.</Alert>
                    <Rejilla>
                      <Ancho>{campoTutor('nombre', 'Nombre')}</Ancho>
                      {campoTutor('primerApellido', 'Primer apellido')}
                      {campoTutor('segundoApellido', 'Segundo apellido')}
                      {selectorDocumento(tutorNuevo.tipoDocumento, (t) => setTutorNuevo({ ...tutorNuevo, tipoDocumento: t }))}
                      {campoTutor('dni', 'Número del documento', { error: tutorDniMal, helperText: tutorDniMal ? ESPERADO_DOCUMENTO[tutorNuevo.tipoDocumento] : undefined })}
                      {campoTutor('telefono', 'Teléfono móvil', { error: tutorTelefonoMal, helperText: tutorTelefonoMal ? 'Nueve dígitos' : undefined, slotProps: { htmlInput: { inputMode: 'tel' } } })}
                      {campoTutor('email', 'Correo electrónico', { type: 'email', error: tutorCorreoMal, helperText: tutorCorreoMal ? 'Revisa el correo' : undefined })}
                    </Rejilla>
                    <Button onClick={() => setTutor(null)} sx={{ alignSelf: 'start', minHeight: 44 }}>Buscarlo en el censo</Button>
                  </Stack>
                ) : (
                  <Stack spacing={1.5}>
                    <BuscadorDeTutor onElegir={(h: AdminBrother) => setTutor({ tipo: 'censo', id: h.id, nombre: `${h.nombre} ${h.apellidos}` })} />
                    <Button onClick={() => setTutor({ tipo: 'nuevo' })} sx={{ alignSelf: 'start', minHeight: 44 }}>No es hermano</Button>
                  </Stack>
                )}
              </Box>
              <Divider />
              <Box>
                <Titulo>Menores</Titulo>
                <MenoresDelAlta menores={menores} onCambiar={setMenores} sugeridos={sugeridos} conAdulto={false} />
              </Box>
            </Stack>
          )}

          <Stack spacing={2} sx={{ mt: 4 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1.5} sx={{ '& .MuiButton-root': { minHeight: 48 } }}>
              <Button component={Link} to="/cms/hermanos" disabled={enviando}>Cancelar</Button>
              <Button type="submit" variant="contained" disabled={enviando || !listo}>{enviando ? 'Dando de alta…' : 'Dar de alta'}</Button>
            </Stack>
          </Stack>
        </Paper>
      </Box>
    </>
  )
}
