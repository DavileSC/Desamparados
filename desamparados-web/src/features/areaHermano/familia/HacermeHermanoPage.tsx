import { NOMBRE_DOCUMENTO } from '../../../lib/validacion/identidad'
import { useEffect, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Controller, useForm, useWatch, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import {
  Alert, Box, Checkbox, FormControl, FormControlLabel, FormHelperText, Grid, MenuItem, Skeleton, TextField, Typography,
} from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { Helmet } from 'react-helmet-async'
import ContenedorDePagina from '../../../components/ContenedorDePagina'
import Boton from '../../../components/Boton'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import { useAvisoAlCerrarLaPestana } from '../../../hooks/useAvisoAlCerrarLaPestana'
import { crearFichaPropia, datosDeLaCuenta } from '../../../lib/api/perfil'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { hoy as hoyAqui } from '../../../lib/fechas'
import { site } from '../../../config/site'
import { deLaCorporacion, laCorporacion } from '../../../domain/articulos'
import { ESTADO_CIVIL, SEXO } from '../perfil/etiquetas'
import { CLAVE_FICHAS } from '../perfil/fichasDeLaCuenta'
import { GOLD, SERIF } from '../../inicio/estilos'
import CampoDocumento from '../../altas/public/CampoDocumento'
import PasoCuota from '../../altas/public/PasoCuota'
import { useCuotaEnElAlta } from '../../altas/public/useCuotaEnElAlta'
import { temaTarjeta, FILETE_TARJETA, TARJETA } from '../../altas/public/temaTarjeta'
import {
  DOCUMENTOS_ALTA, ESTADOS_CIVILES, MAYORIA_DE_EDAD, SEXOS, aniosCumplidos, cuotaShape, documento, revisarCuota,
  textoLibre, textoOpcional, type CuotaFormData,
} from '../../altas/public/schema'

const BOTON_PIE = { borderRadius: '3px', height: 48, py: 0, whiteSpace: 'nowrap' } as const

/** Lo mismo que el alta pública, sin lo que ya tiene la cuenta (contacto, domicilio y acceso). */
const schema = z.object({
  nombre: textoLibre('El nombre'),
  primerApellido: textoLibre('El primer apellido'),
  segundoApellido: textoOpcional('El segundo apellido'),
  fechaNacimiento: z.string().min(1, 'La fecha de nacimiento es obligatoria')
    .refine((valor) => aniosCumplidos(valor) >= MAYORIA_DE_EDAD, `Para tener ficha propia hacen falta ${MAYORIA_DE_EDAD} años cumplidos`),
  sexo: z.enum(SEXOS).or(z.literal('')).refine(Boolean, 'Elige una opción'),
  estadoCivil: z.enum(ESTADOS_CIVILES).or(z.literal('')).refine(Boolean, 'Elige una opción'),
  fechaBautismo: z.string().min(1, 'La fecha de bautismo es obligatoria'),
  lugarBautismo: textoOpcional('El lugar de bautismo'),
  parroquiaBautismo: textoOpcional('La parroquia'),
  certificadoBautismo: documento('certificadoBautismo', 'El certificado'),
  foto: documento('foto', 'La foto'),
  ...cuotaShape,
  boletin: z.boolean(),
  autorizaImagen: z.boolean(),
  aceptarPolitica: z.boolean().refine((valor) => valor === true, { message: 'Debes aceptar la política de privacidad' }),
}).superRefine((datos, ctx) => {
  if (datos.fechaBautismo && (datos.fechaBautismo > hoyAqui() || (datos.fechaNacimiento && datos.fechaBautismo < datos.fechaNacimiento))) {
    ctx.addIssue({ code: 'custom', path: ['fechaBautismo'], message: 'No puede ser anterior al nacimiento ni posterior a hoy' })
  }
  revisarCuota(datos, ctx)
})

type FormData = z.infer<typeof schema>
type Campo = keyof FormData

const TODOS_LOS_PASOS: { titulo: string; campos: Campo[] }[] = [
  { titulo: 'Tus datos', campos: ['nombre', 'primerApellido', 'segundoApellido', 'fechaNacimiento', 'sexo', 'estadoCivil'] },
  { titulo: 'Bautismo y foto', campos: ['fechaBautismo', 'lugarBautismo', 'parroquiaBautismo', 'certificadoBautismo', 'foto'] },
  { titulo: 'La cuota', campos: ['formaPago', 'iban', 'titularidad', 'titularCuenta'] },
  { titulo: 'Revisar y enviar', campos: ['boletin', 'autorizaImagen', 'aceptarPolitica'] },
]

/**
 * Hacerse hermano sin abrir otra cuenta: para quien la abrió solo para los
 * que tiene a su cargo, o para un cargo que entró sin ficha.
 *
 * Antes era un diálogo con el nombre, el nacimiento y el DNI: la ficha llegaba
 * a Solicitudes «Lista» sin bautismo, sexo ni estado civil, y Secretaría no
 * recibía aviso. Ahora pide lo mismo que «Hazte hermano», con lo que ya está
 * en la cuenta escrito de partida, y el DNI fijo: es el de la cuenta.
 */
export default function HacermeHermanoPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [paso, setPaso] = useState(0)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [enviada, setEnviada] = useState(false)
  const hoy = hoyAqui()

  const cuenta = useQuery({ queryKey: ['hacerme-hermano', 'cuenta'], queryFn: datosDeLaCuenta })
  const datos = cuenta.data

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      nombre: '', primerApellido: '', segundoApellido: '', fechaNacimiento: '', sexo: '', estadoCivil: '',
      fechaBautismo: '', lugarBautismo: '', parroquiaBautismo: '', certificadoBautismo: null, foto: null,
      formaPago: '', iban: '', titularidad: 'PROPIA', titularCuenta: '',
      boletin: false, autorizaImagen: false, aceptarPolitica: false,
    },
    mode: 'onTouched',
  })
  const { register, handleSubmit, trigger, reset, control, setError, formState: { errors, isSubmitting, isDirty } } = form

  // Lo que ya sabe la cuenta, de partida; se puede corregir salvo el DNI.
  useEffect(() => {
    if (!datos) return
    reset((antes) => ({ ...antes, nombre: datos.nombre, primerApellido: datos.primerApellido, segundoApellido: datos.segundoApellido }))
  }, [datos, reset])

  const [nombre, primerApellido, segundoApellido, sexo, formaPago] = useWatch({
    control, name: ['nombre', 'primerApellido', 'segundoApellido', 'sexo', 'formaPago'],
  })
  const empezada = !enviada && isDirty
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => empezada && currentLocation.pathname !== nextLocation.pathname)
  useAvisoAlCerrarLaPestana(empezada)

  // Sin remesas, la cuota se paga en Secretaría y su paso no sale.
  const conCuota = useCuotaEnElAlta(() => form.setValue('formaPago', 'EFECTIVO'))
  const PASOS = conCuota ? TODOS_LOS_PASOS : TODOS_LOS_PASOS.filter((p) => !p.campos.includes('formaPago'))
  const esUltimo = paso === PASOS.length - 1
  const mover = (indice: number) => flushSync(() => setPaso(indice))

  const enviar = async (formulario: FormData) => {
    setErrorEnvio(null)
    try {
      await crearFichaPropia({
        ...formulario,
        dni: datos?.dni ?? '',
        tipoDocumento: datos?.tipoDocumento,
        // El esquema ya no deja pasar «sin elegir».
        sexo: formulario.sexo as 'HOMBRE' | 'MUJER',
        estadoCivil: formulario.estadoCivil as Exclude<FormData['estadoCivil'], ''>,
        pago: {
          forma: formulario.formaPago as 'DOMICILIACION' | 'EFECTIVO',
          iban: formulario.iban,
          titularidad: formulario.titularidad,
          titularCuenta: formulario.titularCuenta,
        },
      })
      // Sin el bloqueo de «¿dejar la solicitud a medias?»: ya está enviada.
      flushSync(() => setEnviada(true))
      void queryClient.invalidateQueries({ queryKey: CLAVE_FICHAS })
      navigate('/area-hermano/familia', {
        state: { aviso: 'Solicitud enviada. La Secretaría la revisará y verás tu ficha «Pendiente de Secretaría» hasta que la apruebe.' },
      })
    } catch (error) {
      if (error instanceof ErrorDeApi && Object.keys(error.fields).length > 0) {
        const rechazados = Object.entries(error.fields).filter(([campo]) => PASOS.some((p) => p.campos.includes(campo as Campo)))
        for (const [campo, mensaje] of rechazados) setError(campo as Campo, { type: 'server', message: mensaje })
        if (rechazados.length > 0) {
          mover(PASOS.findIndex((p) => p.campos.includes(rechazados[0][0] as Campo)))
          return
        }
      }
      setErrorEnvio(error instanceof ErrorDeApi ? error.message : 'No se ha podido enviar. Inténtalo de nuevo en unos minutos.')
    }
  }

  // Un fallo de un paso anterior (tras corregir otro) lleva a ese paso.
  const alFallar = (fallos: Partial<Record<Campo, unknown>>) => {
    const indice = PASOS.findIndex((p) => p.campos.some((c) => c in fallos))
    if (indice !== -1) mover(indice)
  }

  const alEnviar = async (evento: FormEvent<HTMLFormElement>) => {
    if (esUltimo) return handleSubmit(enviar, alFallar)(evento)
    evento.preventDefault()
    if (await trigger(PASOS[paso].campos, { shouldFocus: true })) mover(paso + 1)
  }

  const campo = (nombreCampo: Campo, ayuda?: string) => ({
    fullWidth: true,
    error: !!errors[nombreCampo],
    helperText: errors[nombreCampo]?.message ?? ayuda,
    ...register(nombreCampo),
  })
  const casilla = { slotProps: { typography: { sx: { fontSize: 16, lineHeight: 1.5, pt: '3px' } } }, sx: { alignItems: 'flex-start' } } as const
  const hermanoA = sexo === 'MUJER' ? 'hermana' : 'hermano'

  // Sin documento la cuenta está en su primer acceso y el área bloqueada: esto es por si llega; con ficha, ya está hecho.
  const noPuede = datos && (datos.yaTieneFicha
    ? 'Ya tienes tu ficha en esta cuenta: la ves en «Mi familia».'
    : !datos.dni ? 'Tu cuenta aún no tiene documento. Termina primero la revisión de tu ficha, que te lo pide.' : null)

  return (
    <>
      <Helmet><title>{`Hacerme hermano | ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <ContenedorDePagina>
        <Box sx={{ maxWidth: 760, mx: 'auto', py: { xs: 2, md: 4 } }}>
          <Typography component="h1" sx={{ fontFamily: SERIF, fontSize: { xs: 30, md: 38 }, lineHeight: 1.1, mb: 1 }}>
            Hacerme hermano
          </Typography>
          <Typography sx={{ color: 'text.secondary', mb: 3, maxWidth: '60ch' }}>
            {`Sin abrir otra cuenta. Secretaría revisa la solicitud como cualquier otra alta en ${laCorporacion()} y, hasta que la aprueba, en «Mi familia» la ves «Pendiente de Secretaría».`}
          </Typography>

          {cuenta.isError && <Alert severity="error">No se han podido leer los datos de tu cuenta. Vuelve a intentarlo en un rato.</Alert>}
          {noPuede && (
            <Alert severity="info" action={<Boton component={Link} to="/area-hermano/familia" appVariant="outline">Volver</Boton>}>{noPuede}</Alert>
          )}

          {!cuenta.isError && !noPuede && (
            <ThemeProvider theme={temaTarjeta}>
              <Box sx={{ ...TARJETA, p: { xs: '24px 20px', sm: '32px', md: '36px 44px' } }}>
                <Box component="form" noValidate onSubmit={(e) => void alEnviar(e)} sx={{ display: 'grid', gap: { xs: 2.5, md: 3 } }}>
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

                  <Box component="fieldset" aria-labelledby="paso-titulo" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
                    {!datos ? <Skeleton variant="rectangular" height={220} /> : (
                      <Grid container spacing={{ xs: 1.5, md: 2 }}>
                        {paso === 0 && (
                          <>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Nombre" autoComplete="given-name" {...campo('nombre')} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                              <TextField label="Fecha de nacimiento" type="date" autoComplete="bday" slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }} {...campo('fechaNacimiento')} />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Primer apellido" autoComplete="family-name" {...campo('primerApellido')} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Segundo apellido" autoComplete="off" {...campo('segundoApellido')} /></Grid>
                            <Grid size={{ xs: 12 }}>
                              <TextField label={NOMBRE_DOCUMENTO[datos.tipoDocumento ?? 'DNI']} value={datos.dni ?? ''} fullWidth slotProps={{ input: { readOnly: true } }} helperText="El de tu cuenta. Si no es el tuyo, díselo a Secretaría." />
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

                        {paso === 1 && (
                          <>
                            <Grid size={{ xs: 12, sm: 6 }}>
                              <TextField label="Fecha de bautismo" type="date" slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }} {...campo('fechaBautismo')} />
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
                                  etiqueta="Certificado de bautismo"
                                  ayuda={`Opcional: lo puedes entregar en Secretaría. ${DOCUMENTOS_ALTA.certificadoBautismo.tipos}, hasta ${DOCUMENTOS_ALTA.certificadoBautismo.megas} MB.`}
                                  aceptar={DOCUMENTOS_ALTA.certificadoBautismo.extensiones}
                                  valor={field.value}
                                  onCambiar={(fichero) => { field.onChange(fichero); void trigger('certificadoBautismo') }}
                                  error={errors.certificadoBautismo?.message}
                                />
                              )} />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                              <Controller control={control} name="foto" render={({ field }) => (
                                <CampoDocumento
                                  etiqueta="Tu foto"
                                  ayuda={`Para la credencial. Opcional. ${DOCUMENTOS_ALTA.foto.tipos}, hasta ${DOCUMENTOS_ALTA.foto.megas} MB.`}
                                  aceptar={DOCUMENTOS_ALTA.foto.extensiones}
                                  valor={field.value}
                                  onCambiar={(fichero) => { field.onChange(fichero); void trigger('foto') }}
                                  error={errors.foto?.message}
                                />
                              )} />
                            </Grid>
                            <Grid size={{ xs: 12 }}>
                              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Solo los ve la Secretaría {deLaCorporacion()}.</Typography>
                            </Grid>
                          </>
                        )}

                        {PASOS[paso].campos.includes('formaPago') && (
                          <PasoCuota
                            // Esta pieza solo ve los cuatro campos de la cuota.
                            form={form as unknown as UseFormReturn<CuotaFormData>}
                            explicacion="La cuota es anual. Puedes domiciliarla en tu banco o pagarla en Secretaría."
                          />
                        )}

                        {esUltimo && (
                          <>
                            <Grid size={{ xs: 12 }}>
                              <Box sx={{ p: { xs: 1.5, md: 2 }, borderLeft: `3px solid ${GOLD}`, backgroundColor: 'action.hover' }}>
                                <Typography sx={{ fontFamily: SERIF, fontSize: 18, lineHeight: 1.3 }}>
                                  {[nombre, primerApellido, segundoApellido].map((t) => t.trim()).filter(Boolean).join(' ')}
                                </Typography>
                                <Typography sx={{ fontSize: 14, color: 'text.secondary', overflowWrap: 'anywhere' }}>
                                  {`${datos.dni ?? 'sin documento'} · ${datos.email} · cuota ${formaPago === 'DOMICILIACION' ? 'domiciliada' : 'en Secretaría'}`}
                                </Typography>
                              </Box>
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
                    )}
                  </Box>

                  {errorEnvio && <Alert severity="error" role="alert">{errorEnvio}</Alert>}

                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, borderTop: `1px solid ${FILETE_TARJETA}`, pt: { xs: 2.5, md: 3 } }}>
                    {paso > 0 ? (
                      <Boton type="button" appVariant="outline" onClick={() => mover(paso - 1)} sx={{ ...BOTON_PIE, px: { xs: 2, sm: 3 } }}>Atrás</Boton>
                    ) : (
                      <Boton component={Link} to="/area-hermano/familia" appVariant="outline" sx={{ ...BOTON_PIE, px: { xs: 2, sm: 3 } }}>Volver a mi familia</Boton>
                    )}
                    <Boton type="submit" disabled={isSubmitting || !datos} sx={{ ...BOTON_PIE, px: { xs: 2.5, sm: 5 } }}>
                      {esUltimo ? (isSubmitting ? 'Enviando…' : `Hacerme ${hermanoA}`) : 'Continuar'}
                    </Boton>
                  </Box>
                </Box>
              </Box>
            </ThemeProvider>
          )}
        </Box>
      </ContenedorDePagina>
      <DialogoConfirmacion
        abierto={bloqueo.state === 'blocked'}
        titulo="¿Dejar la solicitud a medias?"
        mensaje="Si sales ahora se pierde lo que has rellenado."
        textoConfirmar="Salir sin enviar"
        textoCancelar="Seguir con la solicitud"
        peligro
        onConfirmar={() => bloqueo.proceed?.()}
        onCancelar={() => bloqueo.reset?.()}
      />
    </>
  )
}
