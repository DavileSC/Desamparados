import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Alert, Box, Checkbox, FormControl, FormControlLabel, FormHelperText, Grid, MenuItem, Skeleton, TextField, Typography,
} from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import MetaDePagina from '../../../components/MetaDePagina'
import ContenedorDePagina from '../../../components/ContenedorDePagina'
import Boton from '../../../components/Boton'
import CampoContrasena from '../../../components/CampoContrasena'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import { bajoLaBarra } from '../../../components/barra/estilos'
import { LONGITUD_MINIMA, contrasenaNueva } from '../../../lib/politicaDeContrasena'
import { completarAltaInvitada, datosAltaInvitada, renunciarAltaInvitada, type CompletarAltaInvitada } from '../../../lib/api/auth'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { hoy as hoyAqui } from '../../../lib/fechas'
import { deLaCorporacion, laCorporacion } from '../../../domain/articulos'
import { ESTADO_CIVIL, SEXO } from '../../areaHermano/perfil/etiquetas'
import { GOLD, SERIF } from '../../inicio/estilos'
import FondoDeSolicitud from './FondoDeSolicitud'
import CampoDocumento from './CampoDocumento'
import { reducirFoto } from '../../../lib/reducirFoto'
import { temaTarjeta, FILETE_TARJETA, TARJETA } from './temaTarjeta'
import {
  DOCUMENTOS_ALTA, ESTADOS_CIVILES, MAYORIA_DE_EDAD, SEXOS, aniosCumplidos, documento, textoLibre, textoOpcional,
} from './schema'

const ENLACE = /^[a-f0-9]{64}$/i
const ESCRITORIO = '@media (min-width:1024px)'
const BOTON_PIE = { borderRadius: '3px', height: 48, py: 0, whiteSpace: 'nowrap' } as const

/**
 * Lo que pone el adulto invitado. Nombre, apellidos y nacimiento los escribió
 * quien le apuntó y él los puede corregir; el DNI no, que es con lo que
 * Secretaría lo identifica (`completarAltaInvitadaSchema` en el servidor).
 */
const completarSchema = z.object({
  nombre: textoLibre('El nombre'),
  primerApellido: textoLibre('El primer apellido'),
  segundoApellido: textoOpcional('El segundo apellido'),
  fechaNacimiento: z.string().min(1, 'La fecha de nacimiento es obligatoria')
    .refine((valor) => aniosCumplidos(valor) >= MAYORIA_DE_EDAD, `Para hacerte hermano por tu cuenta hacen falta ${MAYORIA_DE_EDAD} años`),
  sexo: z.enum(SEXOS).or(z.literal('')).refine(Boolean, 'Elige una opción'),
  estadoCivil: z.enum(ESTADOS_CIVILES).or(z.literal('')).refine(Boolean, 'Elige una opción'),
  // Sin ella también se completa: Secretaría la pide al revisar (desde el 03-12-2026).
  fechaBautismo: z.string(),
  lugarBautismo: textoOpcional('El lugar de bautismo'),
  parroquiaBautismo: textoOpcional('La parroquia'),
  certificadoBautismo: documento('certificadoBautismo', 'El certificado'),
  foto: documento('foto', 'La foto'),
  password: contrasenaNueva,
  boletin: z.boolean(),
  autorizaImagen: z.boolean(),
  aceptarPolitica: z.boolean().refine((valor) => valor === true, { message: 'Debes aceptar la política de privacidad' }),
}).superRefine((datos, ctx) => {
  if (datos.fechaBautismo && (datos.fechaBautismo > hoyAqui() || (datos.fechaNacimiento && datos.fechaBautismo < datos.fechaNacimiento))) {
    ctx.addIssue({ code: 'custom', path: ['fechaBautismo'], message: 'No puede ser anterior al nacimiento ni posterior a hoy' })
  }
})

type CompletarFormData = z.infer<typeof completarSchema>
type Campo = keyof CompletarFormData

const PASOS: { titulo: string; campos: Campo[] }[] = [
  { titulo: 'Tus datos', campos: ['nombre', 'primerApellido', 'segundoApellido', 'fechaNacimiento', 'sexo', 'estadoCivil'] },
  { titulo: 'Bautismo y foto', campos: ['fechaBautismo', 'lugarBautismo', 'parroquiaBautismo', 'certificadoBautismo', 'foto'] },
  { titulo: 'Acceso', campos: ['password', 'boletin', 'autorizaImagen', 'aceptarPolitica'] },
]

const SIN_FOCO: Campo[] = ['sexo', 'estadoCivil', 'certificadoBautismo', 'foto', 'boletin', 'autorizaImagen', 'aceptarPolitica']

const dia = (iso: string) => iso.split('-').reverse().join('-')

/**
 * Adonde lleva la invitación del adulto que otro apuntó en su alta familiar.
 *
 * Lo que es suyo lo pone y lo acepta él: su bautismo, su foto, la política de
 * privacidad, lo de su imagen y su contraseña. Lo que escribió quien le apuntó
 * (nombre, apellidos, nacimiento) lo ve y lo puede corregir. Al terminar no
 * entra: la cuenta espera a que Secretaría apruebe a la familia, como
 * cualquier alta. Y si no quiere, lo dice aquí y se borran sus datos.
 */
export default function CompletarAltaPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const valido = ENLACE.test(token)
  const [paso, setPaso] = useState(0)
  const [corregirPedido, setCorregir] = useState(false)
  const [hecho, setHecho] = useState<{ titulo: string; mensaje: string } | null>(null)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [renunciando, setRenunciando] = useState<'preguntar' | 'enviando' | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  const invitacion = useQuery({
    queryKey: ['alta-invitada', token],
    queryFn: () => datosAltaInvitada(token),
    enabled: valido,
    retry: false,
    // El enlace se gasta al usarlo: no tiene sentido volver a preguntar.
    staleTime: Infinity,
  })

  const {
    register, handleSubmit, setFocus, trigger, reset, control, setError,
    formState: { errors, isSubmitting },
  } = useForm<CompletarFormData>({
    resolver: zodResolver(completarSchema),
    defaultValues: {
      nombre: '', primerApellido: '', segundoApellido: '', fechaNacimiento: '', sexo: '', estadoCivil: '',
      fechaBautismo: '', lugarBautismo: '', parroquiaBautismo: '', certificadoBautismo: null, foto: null,
      password: '', boletin: false, autorizaImagen: false, aceptarPolitica: false,
    },
    mode: 'onTouched',
  })

  // Lo que escribió quien le apuntó, de partida.
  const datos = invitacion.data
  useEffect(() => {
    if (!datos) return
    reset((antes) => ({
      ...antes,
      nombre: datos.nombre,
      primerApellido: datos.primerApellido,
      segundoApellido: datos.segundoApellido,
      fechaNacimiento: datos.fechaNacimiento ?? '',
      // Lo demás que ya se escribió en el alta, para no pisarlo al completar.
      sexo: datos.sexo ?? '',
      estadoCivil: datos.estadoCivil ?? '',
      fechaBautismo: datos.fechaBautismo ?? '',
      lugarBautismo: datos.lugarBautismo ?? '',
      parroquiaBautismo: datos.parroquiaBautismo ?? '',
    }))
  }, [datos, reset])
  // Sin fecha de nacimiento no hay nada que confirmar: se abre para escribirla.
  const corregir = corregirPedido || (datos !== undefined && !datos.fechaNacimiento)

  useEffect(() => { if (hecho) titulo.current?.focus({ preventScroll: true }) }, [hecho])

  const [nombre, primerApellido, segundoApellido, fechaNacimiento, sexo] = useWatch({
    control, name: ['nombre', 'primerApellido', 'segundoApellido', 'fechaNacimiento', 'sexo'],
  })
  const hermanoA = sexo === 'MUJER' ? 'hermana' : 'hermano'
  const esUltimo = paso === PASOS.length - 1
  const hoy = hoyAqui()

  const irAlPaso = (indice: number, campo?: Campo) => {
    flushSync(() => setPaso(indice))
    const destino = campo ?? PASOS[indice].campos[0]
    if (!SIN_FOCO.includes(destino)) setFocus(destino)
  }

  const avanzar = async () => {
    // Un fallo en los datos que se corrigen se enseña abriendo «Corregir».
    const valido = await trigger(PASOS[paso].campos, { shouldFocus: false })
    if (valido) { irAlPaso(paso + 1); return }
    if (paso === 0) setCorregir(true)
  }

  const enviar = async (formulario: CompletarFormData) => {
    setErrorEnvio(null)
    try {
      const { message } = await completarAltaInvitada({
        ...formulario,
        token,
        // El esquema ya no deja pasar «sin elegir».
        sexo: formulario.sexo as CompletarAltaInvitada['sexo'],
        estadoCivil: formulario.estadoCivil as CompletarAltaInvitada['estadoCivil'],
      })
      setHecho({ titulo: `Gracias, ${formulario.nombre.trim()}.`, mensaje: message })
    } catch (error) {
      if (error instanceof ErrorDeApi && Object.keys(error.fields).length > 0) {
        const rechazados = Object.entries(error.fields).filter(([campo]) => PASOS.some((p) => p.campos.includes(campo as Campo)))
        for (const [campo, mensaje] of rechazados) setError(campo as Campo, { type: 'server', message: mensaje })
        if (rechazados.length > 0) {
          const campo = rechazados[0][0] as Campo
          if (PASOS[0].campos.includes(campo)) setCorregir(true)
          irAlPaso(PASOS.findIndex((p) => p.campos.includes(campo)), campo)
          return
        }
      }
      setErrorEnvio(error instanceof ErrorDeApi ? error.message : 'No se ha podido enviar. Inténtalo de nuevo en unos minutos.')
    }
  }

  const alFallar = (fallos: Partial<Record<Campo, unknown>>) => {
    const indice = PASOS.findIndex((p) => p.campos.some((c) => c in fallos))
    if (indice === -1) return
    if (indice === 0) setCorregir(true)
    irAlPaso(indice, PASOS[indice].campos.find((c) => c in fallos))
  }

  const alEnviar = (evento: FormEvent<HTMLFormElement>) => {
    if (esUltimo) return handleSubmit(enviar, alFallar)(evento)
    evento.preventDefault()
    void avanzar()
  }

  const renunciar = async () => {
    setRenunciando('enviando')
    try {
      const { message } = await renunciarAltaInvitada(token)
      setHecho({ titulo: 'Hecho', mensaje: message })
    } catch (error) {
      setErrorEnvio(error instanceof ErrorDeApi ? error.message : 'No se ha podido borrar. Inténtalo de nuevo en unos minutos.')
    } finally {
      setRenunciando(null)
    }
  }

  const campo = (nombreCampo: Campo, ayuda?: string) => ({
    fullWidth: true,
    error: !!errors[nombreCampo],
    helperText: errors[nombreCampo]?.message ?? ayuda,
    ...register(nombreCampo),
  })

  const caducado = !valido || invitacion.isError
  const casilla = { slotProps: { typography: { sx: { fontSize: 16, lineHeight: 1.5, pt: '3px' } } }, sx: { alignItems: 'flex-start' } } as const

  const tarjeta = () => {
    if (hecho) {
      return (
        <Box role="status" aria-live="polite">
          <Typography ref={titulo} tabIndex={-1} component="h2" sx={{ fontFamily: SERIF, fontSize: { xs: 26, md: 32 }, lineHeight: 1.15, outline: 'none', mb: 1.5 }}>
            {hecho.titulo}
          </Typography>
          <Typography sx={{ fontSize: 16, lineHeight: 1.65, maxWidth: '58ch', mb: 3 }}>{hecho.mensaje}</Typography>
          <Boton component={Link} to="/" sx={{ borderRadius: '3px' }}>Volver a la portada</Boton>
        </Box>
      )
    }
    if (caducado) {
      return (
        <Box>
          <Typography component="h2" sx={{ fontFamily: SERIF, fontSize: { xs: 26, md: 32 }, lineHeight: 1.15, mb: 1.5 }}>El enlace ya no vale</Typography>
          <Typography sx={{ fontSize: 16, lineHeight: 1.65, maxWidth: '58ch', mb: 3, color: 'text.secondary' }}>
            {invitacion.error instanceof ErrorDeApi
              ? invitacion.error.message
              : 'El enlace no es válido o ha caducado. Pide a la Secretaría que te lo vuelva a enviar.'}
          </Typography>
          <Boton component={Link} to="/contacto" sx={{ borderRadius: '3px' }}>Escribir a Secretaría</Boton>
        </Box>
      )
    }

    return (
      <Box component="form" noValidate onSubmit={alEnviar} sx={{ display: 'grid', gap: { xs: 2.5, md: 3 } }}>
        <Box>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{`Paso ${paso + 1} de ${PASOS.length}`}</Typography>
          <Typography id="paso-titulo" component="h2" sx={{ fontFamily: SERIF, fontSize: { xs: 24, md: 28 }, lineHeight: 1.2, mt: 0.25 }}>
            {PASOS[paso].titulo}
          </Typography>
          <Box aria-hidden="true" sx={{ display: 'grid', gridTemplateColumns: `repeat(${PASOS.length}, 1fr)`, gap: '6px', mt: 2 }}>
            {PASOS.map((p, indice) => (
              <Box key={p.titulo} sx={{ height: 3, backgroundColor: indice <= paso ? GOLD : FILETE_TARJETA }} />
            ))}
          </Box>
        </Box>

        {/* Los pasos, uno a la vista; los demás, inertes. */}
        <Box sx={{ display: 'grid' }}>
          {PASOS.map((p, indice) => {
            const activo = indice === paso
            return (
              <Box
                key={p.titulo}
                component="fieldset"
                aria-labelledby={activo ? 'paso-titulo' : undefined}
                inert={!activo}
                sx={{ gridArea: '1 / 1', visibility: activo ? 'visible' : 'hidden', border: 0, m: 0, p: 0, minWidth: 0 }}
              >
                <Grid container spacing={{ xs: 1.5, md: 2 }}>
                  {indice === 0 && (
                    <>
                      <Grid size={{ xs: 12 }}>
                        {corregir ? (
                          <Grid container spacing={{ xs: 1.5, md: 2 }}>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Nombre" autoComplete="given-name" {...campo('nombre')} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Primer apellido" autoComplete="family-name" {...campo('primerApellido')} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Segundo apellido" autoComplete="off" {...campo('segundoApellido')} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                              <TextField label="Fecha de nacimiento" type="date" autoComplete="bday" slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }} {...campo('fechaNacimiento')} />
                            </Grid>
                            <Grid size={{ xs: 12 }}>
                              <TextField label="DNI/NIE" value={datos?.dni ?? ''} fullWidth slotProps={{ input: { readOnly: true } }} helperText="Si no es el tuyo, díselo a Secretaría: es con lo que te identifica." />
                            </Grid>
                          </Grid>
                        ) : (
                          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, p: { xs: 1.5, md: 2 }, borderLeft: `3px solid ${GOLD}`, backgroundColor: 'action.hover' }}>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography sx={{ fontFamily: SERIF, fontSize: 18, lineHeight: 1.3 }}>
                                {datos ? [nombre, primerApellido, segundoApellido].map((t) => t.trim()).filter(Boolean).join(' ') : <Skeleton width={200} />}
                              </Typography>
                              <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
                                {datos ? [datos.dni, fechaNacimiento ? dia(fechaNacimiento) : null].filter(Boolean).join(' · ') : <Skeleton width={160} />}
                              </Typography>
                            </Box>
                            <Boton type="button" appVariant="outline" onClick={() => setCorregir(true)} sx={{ borderRadius: '3px', height: 36 }} disabled={!datos}>
                              Corregir
                            </Boton>
                          </Box>
                        )}
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <Controller control={control} name="sexo" render={({ field }) => (
                          <TextField select label="Sexo" fullWidth {...field} error={!!errors.sexo} helperText={errors.sexo?.message}>
                            {SEXOS.map((valor) => <MenuItem key={valor} value={valor}>{SEXO[valor]}</MenuItem>)}
                          </TextField>
                        )} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <Controller control={control} name="estadoCivil" render={({ field }) => (
                          <TextField select label="Estado civil" fullWidth {...field} error={!!errors.estadoCivil} helperText={errors.estadoCivil?.message}>
                            {ESTADOS_CIVILES.map((valor) => <MenuItem key={valor} value={valor}>{ESTADO_CIVIL[valor]}</MenuItem>)}
                          </TextField>
                        )} />
                      </Grid>
                    </>
                  )}

                  {indice === 1 && (
                    <>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="Fecha de bautismo (opcional)" type="date" slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }} {...campo('fechaBautismo')} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="Bautizado/a en" autoComplete="off" {...campo('lugarBautismo', 'La localidad. Opcional.')} />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <TextField label="Parroquia" autoComplete="off" {...campo('parroquiaBautismo', 'Opcional.')} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <Controller control={control} name="certificadoBautismo" render={({ field }) => (
                          <CampoDocumento
                            etiqueta="Partida de bautismo"
                            ayuda={datos?.conPartida
                              ? 'Ya llegó con la solicitud. Sube otra solo si quieres cambiarla.'
                              : `Opcional: la puedes entregar en Secretaría. ${DOCUMENTOS_ALTA.certificadoBautismo.ayuda} Hasta ${DOCUMENTOS_ALTA.certificadoBautismo.megas} MB.`}
                            aceptar={DOCUMENTOS_ALTA.certificadoBautismo.extensiones}
                            valor={field.value}
                            onCambiar={async (fichero) => { field.onChange(fichero ? await reducirFoto(fichero) : null); void trigger('certificadoBautismo') }}
                            error={errors.certificadoBautismo?.message}
                          />
                        )} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <Controller control={control} name="foto" render={({ field }) => (
                          <CampoDocumento
                            etiqueta="Tu foto"
                            ayuda={datos?.conFoto
                              ? 'Ya llegó con la solicitud. Sube otra solo si quieres cambiarla.'
                              : `Para la credencial. Opcional. ${DOCUMENTOS_ALTA.foto.ayuda} Hasta ${DOCUMENTOS_ALTA.foto.megas} MB.`}
                            aceptar={DOCUMENTOS_ALTA.foto.extensiones}
                            valor={field.value}
                            onCambiar={async (fichero) => { field.onChange(fichero ? await reducirFoto(fichero) : null); void trigger('foto') }}
                            error={errors.foto?.message}
                          />
                        )} />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Solo los ve la Secretaría {deLaCorporacion()}.</Typography>
                      </Grid>
                    </>
                  )}

                  {indice === 2 && (
                    <>
                      <Grid size={{ xs: 12 }}>
                        <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary', maxWidth: '60ch' }}>
                          Con tu correo y esta contraseña entrarás al área de hermanos cuando Secretaría apruebe la solicitud.
                        </Typography>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 8 }}>
                        {/* El usuario del gestor de contraseñas: así guarda la nueva con su correo. */}
                        <TextField label="Tu correo" value={datos?.email ?? ''} autoComplete="username" fullWidth slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 8 }}>
                        <CampoContrasena label="Contraseña" autoComplete="new-password" {...campo('password', `Al menos ${LONGITUD_MINIMA} caracteres. Evita palabras evidentes y secuencias.`)} />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <FormControlLabel control={<Checkbox {...register('boletin')} sx={{ mt: '-6px' }} />} label="Quiero recibir el boletín de noticias por correo" {...casilla} />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <FormControlLabel
                          control={<Checkbox {...register('autorizaImagen')} sx={{ mt: '-6px' }} />}
                          label={`Autorizo que se publiquen en la web y en las redes ${deLaCorporacion()} las fotos de cultos y salidas en que aparezca`}
                          {...casilla}
                        />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <FormControl error={!!errors.aceptarPolitica} sx={{ mt: 0.5 }}>
                          <FormControlLabel
                            control={<Checkbox {...register('aceptarPolitica')} sx={{ mt: '-6px' }} />}
                            label={<>Acepto la{' '}<Box component={Link} to="/politica-privacidad" target="_blank" rel="noopener" sx={{ color: 'secondary.main', textDecoration: 'underline', textUnderlineOffset: 3 }}>política de privacidad</Box></>}
                            {...casilla}
                          />
                          <FormHelperText sx={{ ml: '33px', mt: 0.25, fontSize: 13 }}>
                            {errors.aceptarPolitica?.message ?? `Usamos tus datos solo para tramitar el alta y tu relación con ${laCorporacion()}.`}
                          </FormHelperText>
                        </FormControl>
                      </Grid>
                    </>
                  )}
                </Grid>
              </Box>
            )
          })}
        </Box>

        {errorEnvio && <Alert severity="error" role="alert">{errorEnvio}</Alert>}

        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, borderTop: `1px solid ${FILETE_TARJETA}`, pt: { xs: 2.5, md: 3 } }}>
          {paso > 0
            ? <Boton type="button" appVariant="outline" onClick={() => irAlPaso(paso - 1)} sx={{ ...BOTON_PIE, px: { xs: 2, sm: 3 } }}>Atrás</Boton>
            : <span />}
          <Boton type="submit" disabled={isSubmitting || !datos} sx={{ ...BOTON_PIE, px: { xs: 2.5, sm: 5 } }}>
            {esUltimo ? (isSubmitting ? 'Enviando…' : 'Completar mi alta') : 'Continuar'}
          </Boton>
        </Box>
      </Box>
    )
  }

  return (
    <>
      <MetaDePagina titulo="Completa tu alta" descripcion={`Completa tu solicitud de alta como hermano ${deLaCorporacion()}.`} />
      <Box
        component="section"
        aria-labelledby="completar-alta-titulo"
        sx={{
          position: 'relative',
          isolation: 'isolate',
          display: 'grid',
          alignContent: 'center',
          minHeight: { xs: 'calc(100svh - 56px)', sm: 'calc(100svh - 64px)' },
          py: { xs: 4, md: 5 },
          [ESCRITORIO]: { minHeight: '100svh', pt: bajoLaBarra(40) },
        }}
      >
        <FondoDeSolicitud />
        <ContenedorDePagina>
          <Box
            sx={{
              display: 'grid',
              alignItems: 'start',
              columnGap: { md: 6, lg: 10 },
              rowGap: { xs: 3, md: 4 },
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 7fr)' },
            }}
          >
            <Box>
              <Typography
                id="completar-alta-titulo"
                component="h1"
                sx={{ fontFamily: SERIF, fontSize: 'clamp(38px, 4.4vw, 60px)', lineHeight: 1.05, letterSpacing: '-0.02em', mb: { xs: 1.5, md: 2.5 } }}
              >
                Completa tu alta
              </Typography>
              {!caducado && !hecho && (
                <Typography sx={{ fontSize: { xs: 15, md: 17 }, lineHeight: 1.7, color: 'text.secondary', maxWidth: '44ch' }}>
                  {datos?.quien
                    ? `${datos.quien} te ha apuntado en la solicitud de vuestra familia. Lo que es tuyo lo confirmas tú.`
                    : 'Te han apuntado en la solicitud de tu familia. Lo que es tuyo lo confirmas tú.'}
                </Typography>
              )}
            </Box>

            <Box>
              <ThemeProvider theme={temaTarjeta}>
                <Box sx={{ ...TARJETA, p: { xs: '24px 20px', sm: '32px', md: '36px 44px' } }}>{tarjeta()}</Box>
              </ThemeProvider>
              {!caducado && !hecho && (
                <Box sx={{ mt: 2, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary', maxWidth: '52ch' }}>
                    En «Acceso» aceptas la política de privacidad, decides lo de tu imagen y pones tu contraseña. El enlace vale 14 días.
                  </Typography>
                  <Box
                    component="button"
                    type="button"
                    onClick={() => setRenunciando('preguntar')}
                    disabled={!datos || renunciando !== null}
                    sx={{ background: 'none', border: 0, p: 0, font: 'inherit', fontSize: 14, color: 'text.secondary', textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}
                  >
                    {`No quiero hacerme ${hermanoA}`}
                  </Box>
                </Box>
              )}
            </Box>
          </Box>
        </ContenedorDePagina>
      </Box>
      <DialogoConfirmacion
        abierto={renunciando === 'preguntar'}
        titulo="¿Borrar tu parte de la solicitud?"
        mensaje={`Se borran tus datos y no entrarás como ${hermanoA}. El resto de tu familia sigue adelante. No se puede deshacer.`}
        textoConfirmar="Borrar mis datos"
        textoCancelar="Seguir con el alta"
        peligro
        onConfirmar={() => void renunciar()}
        onCancelar={() => setRenunciando(null)}
      />
    </>
  )
}
