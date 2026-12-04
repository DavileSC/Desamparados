import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import { Alert, Box, Grid, Skeleton, Typography } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { Helmet } from 'react-helmet-async'
import ContenedorDePagina from '../../../components/ContenedorDePagina'
import Boton from '../../../components/Boton'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import { useAvisoAlCerrarLaPestana } from '../../../hooks/useAvisoAlCerrarLaPestana'
import { altaDesdeLaCuenta, PARENTESCOS, PARENTESCOS_ADULTO } from '../../../lib/api/auth'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { fichaPropia, misFichas } from '../../../lib/api/perfil'
import { hoy as hoyAqui } from '../../../lib/fechas'
import { site } from '../../../config/site'
import { useAuthStore } from '../../altas/auth/store'
import { GOLD, SERIF } from '../../inicio/estilos'
import { ListaFamilia, PantallaFamiliar } from '../../altas/public/PasoFamilia'
import { adultoParaLaApi, menorParaLaApi, nombreDe, useEditorFamilia } from '../../altas/public/familia'
import PasoCuota from '../../altas/public/PasoCuota'
import { useCuotaEnElAlta } from '../../altas/public/useCuotaEnElAlta'
import { temaTarjeta, FILETE_TARJETA, TARJETA } from '../../altas/public/temaTarjeta'
import {
  cuotaShape, familiaShape, revisarCuota, revisarFamilia, type CuotaFormData, type FamiliaFormData,
} from '../../altas/public/schema'
import { CLAVE_FICHAS } from '../perfil/fichasDeLaCuenta'

const BOTON_PIE = { borderRadius: '3px', height: 48, py: 0, whiteSpace: 'nowrap' } as const

const TODOS_LOS_PASOS = ['Tu familia', 'La cuota', 'Revisar y enviar'] as const

type ApuntarFormData = FamiliaFormData & CuotaFormData

const etiqueta = (lista: readonly { value: string; label: string }[], valor: string) =>
  (lista.find((p) => p.value === valor)?.label ?? '').toLowerCase()

/**
 * Apuntar a familiares desde la cuenta: la misma solicitud que «Hazte
 * hermano», sin los pasos que ya están hechos (los datos propios, el
 * domicilio, el contacto y el acceso). Quedan la familia, la cuota y enviar.
 *
 * Antes el perfil creaba la ficha de un menor allí mismo, y la de una cuenta
 * con cargo no salía en Solicitudes. Ahora todo entra por el mismo camino y
 * Secretaría lo ve junto, por familias.
 */
export default function ApuntarFamiliaPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const email = useAuthStore((s) => s.hermano?.email ?? '')
  const [paso, setPaso] = useState(0)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [enviada, setEnviada] = useState(false)

  const fichas = useQuery({ queryKey: ['apuntar-familia', 'fichas'], queryFn: () => misFichas() })
  const lista = fichas.data?.data ?? []
  const propia = fichaPropia(lista)
  const hoy = hoyAqui()

  const schema = z.object({ ...familiaShape, ...cuotaShape }).superRefine((datos, ctx) => {
    revisarFamilia(datos, ctx, { propio: { dni: propia?.dni ?? '', email }, exigir: 'alguien' })
    revisarCuota(datos, ctx)
  })

  const form = useForm<ApuntarFormData>({
    resolver: zodResolver(schema),
    // Sin nadie puesto: desde la cuenta se apunta tanto a un hijo como a la
    // pareja, y los dos botones están a mano.
    defaultValues: { menores: [], adultos: [], formaPago: '', iban: '', titularidad: 'PROPIA', titularCuenta: '' },
    mode: 'onTouched',
  })
  const { handleSubmit, trigger, control, formState: { isSubmitting } } = form
  // Desde la cuenta, el correo de cada adulto va con sus datos y le llega una
  // invitación: quien la manda está solo delante de su pantalla.
  const formFamilia = form as unknown as UseFormReturn<FamiliaFormData>
  const editor = useEditorFamilia(formFamilia, false)
  const { edicion } = editor
  const [menores, adultos, formaPago] = useWatch({ control, name: ['menores', 'adultos', 'formaPago'] })
  const empezada = !enviada && (menores.length > 0 || adultos.length > 0)
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => empezada && currentLocation.pathname !== nextLocation.pathname)
  useAvisoAlCerrarLaPestana(empezada)

  // Sin remesas, la cuota se paga en Secretaría y su paso no sale.
  const conCuota = useCuotaEnElAlta(() => form.setValue('formaPago', 'EFECTIVO'))
  const PASOS: readonly (typeof TODOS_LOS_PASOS)[number][] = conCuota ? TODOS_LOS_PASOS : TODOS_LOS_PASOS.filter((p) => p !== 'La cuota')
  const enPaso = PASOS[paso]
  const mover = (indice: number) => flushSync(() => setPaso(indice))

  const avanzar = async () => {
    const campos = enPaso === 'Tu familia' ? (['menores', 'adultos'] as const) : (['formaPago', 'iban', 'titularidad', 'titularCuenta'] as const)
    if (await trigger([...campos], { shouldFocus: true })) mover(paso + 1)
  }

  const enviar = async (datos: ApuntarFormData) => {
    setErrorEnvio(null)
    try {
      const { message } = await altaDesdeLaCuenta({
        menores: datos.menores.map(menorParaLaApi),
        adultos: datos.adultos.map(adultoParaLaApi),
        pago: datos.formaPago
          ? { forma: datos.formaPago, iban: datos.iban, titularidad: datos.titularidad, titularCuenta: datos.titularCuenta }
          : undefined,
      })
      // Sin el bloqueo de «¿dejar la solicitud a medias?»: ya está enviada.
      flushSync(() => setEnviada(true))
      void queryClient.invalidateQueries({ queryKey: CLAVE_FICHAS })
      navigate('/area-hermano/familia', { state: { aviso: message } })
    } catch (error) {
      setErrorEnvio(error instanceof ErrorDeApi ? error.message : 'No se ha podido enviar la solicitud. Inténtalo de nuevo en unos minutos.')
    }
  }

  // Un fallo de un paso anterior (tras corregir otro) lleva a ese paso.
  const alFallar = (fallos: Partial<Record<keyof ApuntarFormData, unknown>>) => {
    if ('menores' in fallos || 'adultos' in fallos) mover(0)
    else mover(PASOS.indexOf('La cuota'))
  }

  const alEnviar = (evento: FormEvent<HTMLFormElement>) => {
    if (edicion) {
      evento.preventDefault()
      void editor.adelante()
      return
    }
    if (paso === PASOS.length - 1) return handleSubmit(enviar, alFallar)(evento)
    evento.preventDefault()
    void avanzar()
  }

  const nombrePropio = propia ? `${propia.nombre} ${propia.apellidos}`.trim() : email
  const enElGrupo = lista
    .filter((f) => f.id !== propia?.id || propia.activo)
    .map((f) => (f.activo ? `${f.nombre} ${f.apellidos}` : `${f.nombre} ${f.apellidos} (en Secretaría)`))

  const nuevos = [
    ...menores.map((m) => ({ nombre: nombreDe(m), es: `Menor · ${etiqueta(PARENTESCOS, m.parentesco)}` })),
    ...adultos.map((a) => ({ nombre: nombreDe(a), es: `Adulto · ${etiqueta(PARENTESCOS_ADULTO, a.parentesco)} · invitación a ${a.email.trim()}` })),
  ]

  return (
    <>
      <Helmet><title>{`Apuntar a un familiar | ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <ContenedorDePagina>
        <Box sx={{ maxWidth: 760, mx: 'auto', py: { xs: 2, md: 4 } }}>
          <Typography component="h1" sx={{ fontFamily: SERIF, fontSize: { xs: 30, md: 38 }, lineHeight: 1.1, mb: 1 }}>
            Apuntar a un familiar
          </Typography>
          <Typography sx={{ color: 'text.secondary', mb: 3, maxWidth: '60ch' }}>
            Secretaría revisa la solicitud como cualquier otra alta y, hasta que la aprueba, en «Mi familia» la ves
            «Pendiente de Secretaría».
          </Typography>

          <ThemeProvider theme={temaTarjeta}>
            <Box sx={{ ...TARJETA, p: { xs: '24px 20px', sm: '32px', md: '36px 44px' } }}>
              <Box component="form" noValidate onSubmit={alEnviar} sx={{ display: 'grid', gap: { xs: 2.5, md: 3 } }}>
                <Box>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{`Paso ${paso + 1} de ${PASOS.length}`}</Typography>
                  <Typography id="paso-titulo" component="h2" sx={{ scrollMarginTop: 96, fontFamily: SERIF, fontSize: { xs: 24, md: 28 }, lineHeight: 1.2, mt: 0.25 }}>
                    {edicion
                      ? `${nombreDe((edicion.lista === 'menores' ? menores : adultos)[edicion.indice]) || (edicion.lista === 'menores' ? 'Nuevo menor' : 'Nuevo adulto')} · ${edicion.pantalla === 0 ? 'sus datos' : 'bautismo y documentos'}`
                      : PASOS[paso]}
                  </Typography>
                  <Box aria-hidden="true" sx={{ display: 'grid', gridTemplateColumns: `repeat(${PASOS.length}, 1fr)`, gap: '6px', mt: 2 }}>
                    {PASOS.map((titulo, indice) => (
                      <Box key={titulo} sx={{ height: 3, backgroundColor: indice <= paso ? GOLD : FILETE_TARJETA }} />
                    ))}
                  </Box>
                </Box>

                <Box component="fieldset" aria-labelledby="paso-titulo" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
                  {enPaso === 'Tu familia' && (fichas.isPending ? <Skeleton variant="rectangular" height={160} /> : (
                    <>
                      <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary', mb: 1.5, maxWidth: '60ch' }}>
                        {`Entras como ${nombrePropio}. Tu domicilio, tu contacto y tu acceso ya están: ${conCuota ? 'solo faltan los familiares, la cuota y enviar' : 'solo faltan los familiares y enviar'}.`}
                      </Typography>
                      {edicion ? (
                        <PantallaFamiliar
                          // Una por persona y pantalla: si no, React aprovecha los <input> de la anterior y no vuelve lo escrito.
                          key={`${edicion.lista}-${edicion.indice}-${edicion.pantalla}`}
                          form={formFamilia}
                          edicion={edicion}
                          hoy={hoy}
                          primerApellidoDelTitular={propia?.primerApellido ?? ''}
                          segundoApellidoDelTitular={propia?.segundoApellido ?? ''}
                          conAccesoAparte={false}
                        />
                      ) : (
                        <ListaFamilia
                          form={formFamilia}
                          editor={editor}
                          titular={null}
                          yaEnElGrupo={enElGrupo}
                          conAccesoAparte={false}
                          explicacion="Añade a quien quieras apuntar. Los menores van a tu cargo; cada adulto tendrá su propia cuenta y le llegará una invitación."
                        />
                      )}
                    </>
                  ))}
                  {enPaso === 'La cuota' && (
                    <Grid container spacing={{ xs: 1.5, md: 2 }}>
                      <PasoCuota
                        form={form as unknown as UseFormReturn<CuotaFormData>}
                        explicacion="La cuota de tus familiares es anual. Puedes domiciliarla en tu banco o pagarla en Secretaría."
                      />
                    </Grid>
                  )}
                  {enPaso === 'Revisar y enviar' && (
                    <Box sx={{ display: 'grid', gap: 1.5 }}>
                      {nuevos.map((persona, i) => (
                        <Box key={i} sx={{ p: { xs: 1.5, md: 2 }, border: '1px solid', borderColor: FILETE_TARJETA, borderRadius: '3px' }}>
                          <Typography sx={{ fontFamily: SERIF, fontSize: 17, lineHeight: 1.3 }}>{persona.nombre}</Typography>
                          <Typography sx={{ fontSize: 13.5, color: 'text.secondary', overflowWrap: 'anywhere' }}>{persona.es}</Typography>
                        </Box>
                      ))}
                      <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
                        {`Cuota: ${formaPago === 'DOMICILIACION' ? 'domiciliada' : 'en Secretaría'}.`}
                        {adultos.length > 0 && ` A cada adulto le llegará un correo para completar su parte: bautismo, foto, su consentimiento y su contraseña.`}
                      </Typography>
                    </Box>
                  )}
                </Box>

                {errorEnvio && <Alert severity="error" role="alert">{errorEnvio}</Alert>}

                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, borderTop: `1px solid ${FILETE_TARJETA}`, pt: { xs: 2.5, md: 3 } }}>
                  {edicion ? (
                    <Boton type="button" appVariant="outline" onClick={editor.atras} sx={{ ...BOTON_PIE, px: { xs: 2, sm: 3 } }}>Atrás</Boton>
                  ) : paso > 0 ? (
                    <Boton type="button" appVariant="outline" onClick={() => mover(paso - 1)} sx={{ ...BOTON_PIE, px: { xs: 2, sm: 3 } }}>Atrás</Boton>
                  ) : (
                    <Boton component={Link} to="/area-hermano/familia" appVariant="outline" sx={{ ...BOTON_PIE, px: { xs: 2, sm: 3 } }}>Volver a mi familia</Boton>
                  )}
                  <Boton type="submit" disabled={isSubmitting || fichas.isPending} sx={{ ...BOTON_PIE, px: { xs: 2.5, sm: 5 } }}>
                    {edicion
                      ? edicion.pantalla === 0 ? 'Continuar' : edicion.nueva ? 'Añadir a la solicitud' : 'Guardar'
                      : paso === PASOS.length - 1 ? (isSubmitting ? 'Enviando…' : 'Enviar solicitud') : 'Continuar'}
                  </Boton>
                </Box>
              </Box>
            </Box>
          </ThemeProvider>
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
