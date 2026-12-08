import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Controller, useForm, useWatch, type FieldErrors, type FieldValues, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Box, FormControl, FormHelperText, Grid, TextField, Typography } from '@mui/material'
import { bajoLaBarra } from '../../../components/barra/estilos'
import { ThemeProvider } from '@mui/material/styles'
import MetaDePagina from '../../../components/MetaDePagina'
import { Link, useBlocker, useSearchParams } from 'react-router-dom'
import ContenedorDePagina from '../../../components/ContenedorDePagina'
import { Revela } from '../../../components/SeccionAnimada'
import Boton from '../../../components/Boton'
import CampoContrasena from '../../../components/CampoContrasena'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import { useAvisoAlCerrarLaPestana } from '../../../hooks/useAvisoAlCerrarLaPestana'
import { LONGITUD_MINIMA } from '../../../lib/politicaDeContrasena'
import { register as apiRegister } from '../../../lib/api/auth'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { MEGAS_POR_ENVIO, pesoDe } from '../../../lib/reducirFoto'
import type { TipoDocumento } from '../../../lib/validacion/identidad'
import { GOLD, SERIF, ceja } from '../../inicio/estilos'
import {
  conFichaPropia, conMenores, membershipSchema,
  type Camino, type FamiliaFormData, type MembershipFormData,
} from './schema'
import { esDeLaTabla, provinciaDeCodigoPostal } from '../../../lib/provincias'
import { temaTarjeta, FILETE_TARJETA, TARJETA } from './temaTarjeta'
import ProcesoAlta from './ProcesoAlta'
import SolicitudRecibida from './SolicitudRecibida'
import EleccionCamino from './EleccionCamino'
import { sinYaSoyHermano, useYaSoyHermano } from './modoYaSoyHermano'
import {
  AccesoDeFamiliar, Casilla, ListaFamilia, PantallaFamiliar, TextoPolitica,
} from './PasoFamilia'
import { adultoParaLaApi, camposDeFamiliar, menorParaLaApi, nombreDe, useEditorFamilia, type Lista } from './familia'
import {
  CamposBautismo, CamposDocumentos, Desplegable, NumeroDocumento, SelectorDocumento,
} from './CamposDePersona'
import { OPCIONES_ESTADO_CIVIL, OPCIONES_SEXO, campoDe } from './formularioDePersona'
import FondoDeSolicitud from './FondoDeSolicitud'
import { CAMPOS_API, VALORES_INICIALES, campoDeFamiliar, pasosDe, type Campo } from './pasos'
import { deLaCorporacion, laCorporacion } from '../../../domain/articulos'
import { site } from '../../../config/site'
import { hoy as hoyAqui } from '../../../lib/fechas'
import { useModulos } from '../../../hooks/useModulos'

// Mismo umbral que el navbar (`DESKTOP_NAV_MIN`): por debajo la barra va en
// flujo y mide 56 px en móvil y 64 en tableta; desde ahí es fija (`ALTO_BARRA_ESCRITORIO`) y se
// pone encima de la página, así que la sección la deja pasar con su relleno.
const ESCRITORIO = '@media (min-width:1024px)'

/** Fuera de la pantalla pero en el árbol: un robot lo rellena, una persona no lo ve. */
const TRAMPA_OCULTA = { position: 'absolute', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' } as const

/** Botones del pie de la tarjeta: misma altura los dos y sin partir el texto en móvil. */
const BOTON_PIE = { borderRadius: '3px', height: 48, py: 0, whiteSpace: 'nowrap' } as const

/** Campos que no son una casilla con foco: el cambio de paso no se lo pasa. */
const SIN_FOCO = new Set(['camino', 'menores', 'adultos', 'foto', 'certificadoBautismo', 'sexo', 'estadoCivil', 'tipoDocumento'])

/** Los campos de un adulto que van en su pantalla de acceso, no en «Tu familia». */
/** Quién rellena el acceso de otro adulto: él, o quien manda si «no está ahora». */
const cabeceraDelAcceso = (adulto?: { nombre: string; presente: boolean }) => {
  const nombre = adulto?.nombre.trim() || 'esa persona'
  return adulto && !adulto.presente ? `Lo rellenas tú por ${nombre}` : `Lo rellena ${nombre}`
}

const DEL_ACCESO_ADULTO = new Set(['email', 'presente', 'password', 'repetir', 'boletin', 'autorizaImagen', 'aceptarPolitica'])

/** «Lucía», «Lucía y Pablo», «Lucía, Pablo y Ana». */
const enumerar = (nombres: string[]) =>
  nombres.length <= 1 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`

type Enviada = { nombre: string; email: string; soloMenores: boolean; adultos: { nombre: string; conAcceso: boolean }[]; faltanDocumentos: boolean }

export default function HazteHermanoPage() {
  const [paso, setPaso] = useState(0)
  // Las salidas son de cada corporación (y sin Procesión no hay ninguna): la
  // frase de entrada las nombra en genérico, o no las nombra.
  const conSalidas = useModulos().activo('procesion')
  const nombreEnMenu = 'Hazte hermano'
  const yaSoyHermano = useYaSoyHermano()
  const [camino, setCamino] = useState<Camino | null>(null)
  const [enviada, setEnviada] = useState<Enviada | null>(null)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const form = useForm<MembershipFormData>({
    resolver: zodResolver(membershipSchema),
    defaultValues: VALORES_INICIALES,
    // Cada campo avisa al salir de él, no al final con diez errores de golpe.
    mode: 'onTouched',
  })
  const {
    register, handleSubmit, setError, setFocus, trigger, reset, getValues, setValue, control,
    formState: { errors, isSubmitting },
  } = form
  // Las piezas comunes ven el formulario por la parte que les toca.
  const libre = form as unknown as UseFormReturn<FieldValues>
  const formFamilia = form as unknown as UseFormReturn<FamiliaFormData>
  const editor = useEditorFamilia(formFamilia, true)
  const { edicion } = editor

  const [adultos, menores, nombrePropio] = useWatch({ control, name: ['adultos', 'menores', 'nombre'] })
  const PASOS = pasosDe(camino, camino === 'HERMANO_Y_MENORES' ? adultos.map((a) => a.nombre) : [])
  const esUltimo = paso === PASOS.length - 1
  const pasoActual = PASOS[paso] ?? PASOS[0]

  /*
   * El paso va también en la dirección (`?paso=`): en el móvil, el gesto de
   * «atrás» para volver un paso salía de la página y se llevaba la solicitud
   * entera (datos, foto y partida). Ahora «atrás» vuelve al paso anterior. El
   * paso manda en el estado (para poder enfocar el campo en el acto); la
   * dirección lo sigue, y un cambio que venga de ella (atrás, adelante) se
   * aplica si es un paso al que ya se llegó.
   */
  const [params, setParams] = useSearchParams()
  const pasoEnLaDireccion = Number(params.get('paso') ?? 0)
  const ultimaDireccion = useRef(pasoEnLaDireccion)
  const [alcanzado, setAlcanzado] = useState(0)
  const dirigir = (indice: number, reemplazar = false) => {
    ultimaDireccion.current = indice
    setParams((p) => { if (indice === 0) p.delete('paso'); else p.set('paso', String(indice)); return p }, { replace: reemplazar })
  }
  /** Cambia de paso ya (para poder enfocar después) y lo apunta en la dirección. */
  const mover = (indice: number) => {
    flushSync(() => { setPaso(indice); setAlcanzado((a) => Math.max(a, indice)) })
    if (indice !== pasoEnLaDireccion) dirigir(indice)
  }
  useEffect(() => {
    if (ultimaDireccion.current === pasoEnLaDireccion) return
    ultimaDireccion.current = pasoEnLaDireccion
    if (Number.isInteger(pasoEnLaDireccion) && pasoEnLaDireccion >= 0 && pasoEnLaDireccion <= alcanzado && (pasoEnLaDireccion === 0 || camino)) {
      // Volver con el gesto del móvil desde la pantalla de un familiar lo deja en la lista.
      if (edicion) editor.atras()
      setPaso(pasoEnLaDireccion)
    } else dirigir(paso, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia la dirección: lo demás se lee tal como está en ese momento
  }, [pasoEnLaDireccion])
  // Al llegar con un `?paso=` (una recarga, un enlace) no hay nada rellenado: se empieza por el principio.
  useEffect(() => {
    if (pasoEnLaDireccion !== 0) dirigir(0, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al entrar
  }, [])

  // Empezada y sin enviar, salir de la página (un enlace, cerrar la pestaña) pregunta antes.
  const empezada = camino !== null && enviada === null
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => empezada && currentLocation.pathname !== nextLocation.pathname)
  useAvisoAlCerrarLaPestana(empezada)

  /**
   * El código postal dice la provincia y la comunidad: se rellenan solas, salvo
   * que la persona haya escrito otra cosa a mano (entonces se respeta). La
   * comunidad no se pregunta: sale siempre del código postal.
   */
  const alCambiarCodigoPostal = (valor: string) => {
    const hallada = provinciaDeCodigoPostal(valor)
    if (!hallada) return
    if (esDeLaTabla(getValues('provincia'))) setValue('provincia', hallada.provincia)
    if (esDeLaTabla(getValues('comunidadAutonoma'))) setValue('comunidadAutonoma', hallada.comunidad)
  }

  const indiceDe = (clave: string) => PASOS.findIndex((p) => p.clave === clave)

  const irAlPaso = (indice: number) => {
    mover(indice)
    const primero = PASOS[indice]?.campos[0]
    if (primero && !SIN_FOCO.has(primero) && !primero.includes('.')) setFocus(primero)
    else if (primero?.startsWith('adultos.')) setFocus(primero)
  }

  /**
   * Lleva a donde está un campo que falla: su paso o, si es de un familiar,
   * la pantalla de ese familiar (sus datos o su bautismo) o la de su acceso.
   */
  const irA = (campo: string) => {
    const familiar = /^(menores|adultos)\.(\d+)\.(\w+)/.exec(campo)
    if (familiar) {
      const [, lista, posicion, suyo] = familiar
      const indice = Number(posicion)
      if (lista === 'adultos' && DEL_ACCESO_ADULTO.has(suyo)) {
        irAlPaso(indiceDe(`acceso-${indice}`))
        return
      }
      mover(indiceDe('familia'))
      editor.editar(lista as Lista, indice, ['fechaBautismo', 'lugarBautismo', 'parroquiaBautismo', 'foto', 'certificadoBautismo'].includes(suyo) ? 1 : 0)
      return
    }
    const destino = PASOS.findIndex((p) => p.campos.includes(campo as Campo))
    mover(destino === -1 ? 0 : destino)
    if (!SIN_FOCO.has(campo)) setFocus(campo as Campo)
  }

  /** El primer campo que falla, en el orden de las pantallas. */
  const primeroQueFalla = (fallos: FieldErrors<MembershipFormData>): string | null => {
    // Los de un familiar, por su ruta entera: para llevar a su pantalla.
    const rutas = Object.entries(fallos).flatMap(([clave, fallo]) =>
      Array.isArray(fallo)
        ? fallo.flatMap((suyo, i) => (suyo ? Object.keys(suyo).map((campo) => `${clave}.${i}.${campo}`) : []))
        : [clave])
    const orden = (ruta: string) => {
      const familiar = /^adultos\.(\d+)\.(\w+)/.exec(ruta)
      if (familiar && DEL_ACCESO_ADULTO.has(familiar[2])) return indiceDe(`acceso-${familiar[1]}`)
      if (/^(menores|adultos)\./.test(ruta)) return indiceDe('familia')
      return PASOS.findIndex((p) => p.campos.includes(ruta as Campo))
    }
    return rutas.filter((r) => orden(r) !== -1).sort((a, b) => orden(a) - orden(b))[0] ?? null
  }

  const avanzar = async () => {
    // En «Tu familia», cada adulto se revisa sin su acceso: lo pone él en su
    // pantalla, más adelante.
    const campos = pasoActual.clave === 'familia'
      ? (['menores', ...adultos.flatMap((_, i) => camposDeFamiliar('adultos', i))] as Campo[])
      : pasoActual.campos
    if (!(await trigger(campos, { shouldFocus: true }))) return
    irAlPaso(paso + 1)
  }

  const retroceder = () => irAlPaso(paso - 1)

  /** Elegir camino es, además, el «Continuar» de esa pantalla: no hay nada más que rellenar ahí. */
  const elegirCamino = (elegido: Camino) => {
    setCamino(elegido)
    setValue('camino', elegido)
    // Quien solo apunta a menores no trae adultos (el servidor no lo admite
    // sin hacerse hermano): si los había de antes de cambiar de idea, fuera.
    if (elegido === 'SOLO_MENORES') setValue('adultos', [])
    mover(1)
    // Se viene a apuntar a un menor: su primera pantalla sale ya, sin pulsar «Añadir».
    if (elegido === 'SOLO_MENORES' && getValues('menores').length === 0) editor.anadir('menores')
    else if (elegido !== 'SOLO_MENORES') setFocus('nombre')
  }

  /** «Atrás» en la pantalla de un familiar; sin nadie en «Un menor a mi cargo», vuelve a la entrada. */
  const atrasEnFamiliar = () => {
    editor.atras()
    if (camino === 'SOLO_MENORES' && getValues('menores').length === 0) mover(0)
  }

  const onSubmit = async (data: MembershipFormData) => {
    setErrorEnvio(null)
    const propia = conFichaPropia(data.camino)
    const familia = conMenores(data.camino)
    const menoresDelAlta = familia ? data.menores : []
    const adultosDelAlta = data.camino === 'HERMANO_Y_MENORES' ? data.adultos : []

    // Lo que no cabe en un envío se dice antes de mandarlo, no con un error del servidor.
    const ficheros = [
      ...(propia ? [data.foto, data.certificadoBautismo] : []),
      ...[...menoresDelAlta, ...adultosDelAlta].flatMap((p) => [p.foto, p.certificadoBautismo]),
    ]
    if (pesoDe(ficheros) > MEGAS_POR_ENVIO * 1024 * 1024) {
      setErrorEnvio(`Entre todos los documentos pasan de ${MEGAS_POR_ENVIO} MB y no caben en un envío. Quita alguno y tráelo a Secretaría, o súbelo después desde tu perfil.`)
      return
    }

    try {
      await apiRegister({
        email: data.email,
        password: data.password,
        tipoDocumento: data.tipoDocumento as TipoDocumento,
        dni: data.dni,
        nombre: data.nombre,
        primerApellido: data.primerApellido,
        segundoApellido: data.segundoApellido,
        fechaNacimiento: data.fechaNacimiento,
        telefono: data.telefono,
        direccion: data.direccion,
        poblacion: data.ciudad,
        codigoPostal: data.codigoPostal,
        provincia: data.provincia,
        comunidadAutonoma: data.comunidadAutonoma,
        pais: data.pais,
        boletin: data.boletin,
        autorizaImagen: propia ? data.autorizaImagen : false,
        autorizaImagenMenores: data.autorizaImagenMenores,
        titular: propia && data.sexo && data.estadoCivil
          ? {
              sexo: data.sexo, estadoCivil: data.estadoCivil,
              fechaBautismo: data.fechaBautismo, lugarBautismo: data.lugarBautismo, parroquiaBautismo: data.parroquiaBautismo,
            }
          : undefined,
        foto: propia ? data.foto : null,
        certificadoBautismo: propia ? data.certificadoBautismo : null,
        menores: menoresDelAlta.length ? menoresDelAlta.map(menorParaLaApi) : undefined,
        adultos: adultosDelAlta.length ? adultosDelAlta.map(adultoParaLaApi) : undefined,
        comentarioAdicional: data.comentarioAdicional,
        ...(yaSoyHermano ? { diceQueYaEsHermano: true } : {}),
      })
      setEnviada({
        nombre: data.nombre.trim(),
        email: data.email.trim(),
        soloMenores: !propia,
        adultos: adultosDelAlta.map((a) => ({ nombre: a.nombre.trim(), conAcceso: a.presente })),
        // Los de quien no está los sube él al completar su alta: no cuentan aquí.
        faltanDocumentos: [...(propia ? [data] : []), ...menoresDelAlta, ...adultosDelAlta.filter((a) => a.presente)]
          .some((p) => !p.foto || !p.certificadoBautismo),
      })
      reset()
      setCamino(null)
      setPaso(0)
      setAlcanzado(0)
      dirigir(0, true)
    } catch (error) {
      if (error instanceof ErrorDeApi && Object.keys(error.fields).length > 0) {
        // El servidor dice qué campo falla; enseñarlo bajo su casilla, en su
        // pantalla, en vez de un «Error de validación» suelto que no dice qué corregir.
        const rechazados: string[] = []
        for (const [campoApi, mensaje] of Object.entries(error.fields)) {
          const campo = CAMPOS_API[campoApi] ?? campoDeFamiliar(campoApi)
          if (!campo) continue
          setError(campo, { type: 'server', message: mensaje })
          rechazados.push(campo)
        }
        if (rechazados.length > 0) {
          const primero = primeroQueFalla(form.formState.errors) ?? rechazados[0]
          irA(primero)
          return
        }
      }
      setErrorEnvio(error instanceof ErrorDeApi ? error.message : 'No se ha podido enviar la solicitud. Inténtalo de nuevo en unos minutos.')
    }
  }

  // Un campo de una pantalla anterior puede fallar al validar todo el conjunto
  // (por ejemplo, tras un error del servidor corregido a medias): se vuelve a él.
  const onInvalido = (fallos: FieldErrors<MembershipFormData>) => {
    const primero = primeroQueFalla(fallos)
    if (primero) irA(primero)
  }

  // Intro en un campo = «Continuar» en las pantallas intermedias, no enviar.
  const alEnviar = (evento: FormEvent<HTMLFormElement>) => {
    if (edicion) {
      evento.preventDefault()
      void editor.adelante()
      return
    }
    if (esUltimo) return handleSubmit(onSubmit, onInvalido)(evento)
    evento.preventDefault()
    void avanzar()
  }

  const hoy = hoyAqui()
  const propia = camino !== null && conFichaPropia(camino)
  const nombresMenores = menores.map((m) => m.nombre.trim()).filter(Boolean)

  // La cabecera de la tarjeta: en la pantalla de un familiar, quién es y cuál de sus dos pantallas.
  const enFamiliar = pasoActual.clave === 'familia' && edicion
  const familiarEditado = enFamiliar ? (edicion.lista === 'menores' ? menores : adultos)[edicion.indice] : null
  const titulo = enFamiliar
    ? edicion.pantalla === 1 ? 'Bautismo y documentos' : edicion.lista === 'menores' ? 'Datos del menor' : 'Sus datos'
    // Quien ya es hermano no «se apunta»: lo que hace es darse de alta en la web.
    : yaSoyHermano && pasoActual.clave === 'camino' ? '¿A quién das de alta?' : pasoActual.titulo
  const quien = enFamiliar
    ? `${camino === 'SOLO_MENORES' ? '' : 'Tu familia · '}${familiarEditado?.nombre.trim() || (edicion.lista === 'menores' ? 'Nuevo menor' : 'Nuevo adulto')}, ${edicion.pantalla + 1} de 2`
    : pasoActual.clave.startsWith('acceso-') ? cabeceraDelAcceso(adultos[Number(pasoActual.clave.slice(7))]) : null
  const despues = !enFamiliar && !esUltimo && paso > 0 ? PASOS[paso + 1]?.titulo : null
  const total = PASOS.length - 1

  const textoAcceso = camino === 'SOLO_MENORES'
    ? `Con este correo entrarás para llevar ${nombresMenores.length === 1 ? 'la ficha' : 'las fichas'} de ${enumerar(nombresMenores) || 'los menores'}: sus datos, sus papeletas y los avisos.`
    : camino === 'HERMANO_Y_MENORES' && nombresMenores.length > 0
      ? `Con este correo entrarás tú, y desde tu cuenta llevarás ${nombresMenores.length === 1 ? 'la ficha' : 'las fichas'} de ${enumerar(nombresMenores)}.`
      : 'Con este correo y esta contraseña entrarás en el área de hermanos.'
  const fotoMenores = nombresMenores.length === 1 ? `aparezca ${nombresMenores[0]}` : `aparezcan ${enumerar(nombresMenores)}`

  /** El botón principal del pie, según la pantalla. */
  const textoSigue = (() => {
    if (enFamiliar) {
      if (edicion.pantalla === 0) return 'Continuar'
      if (!edicion.nueva) return 'Guardar'
      return camino === 'SOLO_MENORES' ? `Guardar a ${familiarEditado?.nombre.trim() || 'este menor'}` : 'Añadir a la familia'
    }
    if (esUltimo) return isSubmitting ? 'Enviando…' : 'Enviar solicitud'
    return 'Continuar'
  })()

  const adultoDelAcceso = pasoActual.clave.startsWith('acceso-') ? Number(pasoActual.clave.slice(7)) : null

  const politicaFallo = errors.aceptarPolitica

  const contenido = () => {
    switch (pasoActual.clave) {
      case 'camino':
        return <EleccionCamino valor={camino} onElegir={elegirCamino} yaSoyHermano={yaSoyHermano} />

      case 'datos':
        return (
          <Grid container spacing={{ xs: 1.5, md: 2 }}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Nombre" autoComplete="given-name" {...campoDe(libre, 'nombre')} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Primer apellido" autoComplete="family-name" {...campoDe(libre, 'primerApellido')} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Segundo apellido (opcional)" autoComplete="off" {...campoDe(libre, 'segundoApellido')} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Fecha de nacimiento"
                type="date"
                autoComplete="bday"
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }}
                {...campoDe(libre, 'fechaNacimiento')}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <SelectorDocumento form={libre} prefijo="" />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <NumeroDocumento form={libre} prefijo="" />
            </Grid>
            {propia && (
              <>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Desplegable form={libre} ruta="sexo" etiqueta="Sexo" opciones={OPCIONES_SEXO} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Desplegable form={libre} ruta="estadoCivil" etiqueta="Estado civil" opciones={OPCIONES_ESTADO_CIVIL} />
                </Grid>
              </>
            )}
          </Grid>
        )

      case 'domicilio':
        return (
          <Grid container spacing={{ xs: 1.5, md: 2 }}>
            <Grid size={{ xs: 12 }}>
              <TextField label="Dirección" autoComplete="street-address" {...campoDe(libre, 'direccion')} />
            </Grid>
            <Grid size={{ xs: 5, sm: 6 }}>
              <TextField
                label="Código postal"
                autoComplete="postal-code"
                slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 5 } }}
                {...campoDe(libre, 'codigoPostal', undefined, { onChange: (e: { target: { value: string } }) => alCambiarCodigoPostal(e.target.value) })}
              />
            </Grid>
            <Grid size={{ xs: 7, sm: 6 }}>
              <TextField label="Población" autoComplete="address-level2" {...campoDe(libre, 'ciudad')} />
            </Grid>
            {/* Controlados: la provincia se rellena sola desde el código postal, y
                un campo sin controlar no subiría la etiqueta al llenarse. */}
            {(['provincia', 'pais'] as const).map((nombre) => (
              <Grid key={nombre} size={{ xs: 12, sm: 6 }}>
                <Controller
                  control={control}
                  name={nombre}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label={nombre === 'provincia' ? 'Provincia (opcional)' : 'País (opcional)'}
                      autoComplete={nombre === 'provincia' ? 'address-level1' : 'country-name'}
                      fullWidth
                      error={!!errors[nombre]}
                      helperText={errors[nombre]?.message}
                    />
                  )}
                />
              </Grid>
            ))}
            <Grid size={{ xs: 12 }}>
              <TextField
                label="Teléfono"
                type="tel"
                autoComplete="tel"
                {...campoDe(libre, 'telefono', camino === 'SOLO_MENORES' ? 'Para avisarte del alta de los menores. No se publica.' : 'Para avisarte de tu alta. No se publica.')}
              />
            </Grid>
          </Grid>
        )

      case 'bautismo':
        return (
          <Grid container spacing={{ xs: 1.5, md: 2 }}>
            <Grid size={{ xs: 12 }}>
              <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary' }}>
                Nada es obligatorio. Si no tienes los datos a mano, déjalo en blanco: Secretaría te los pedirá.
              </Typography>
            </Grid>
            <CamposBautismo form={libre} prefijo="" hoy={hoy} />
          </Grid>
        )

      case 'documentos':
        return (
          <Grid container spacing={{ xs: 1.5, md: 2 }}>
            <Grid size={{ xs: 12 }}>
              <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary' }}>
                {`Los pedimos siempre, pero no son obligatorios: si ahora no los tienes, los puedes traer a Secretaría. Solo los ve la Secretaría ${deLaCorporacion()}.`}
              </Typography>
            </Grid>
            <CamposDocumentos form={libre} prefijo="" />
          </Grid>
        )

      case 'familia':
        return edicion ? (
          <PantallaFamiliar
            form={formFamilia}
            edicion={edicion}
            hoy={hoy}
            primerApellidoDelTitular={getValues('primerApellido')}
            segundoApellidoDelTitular={getValues('segundoApellido')}
            conAccesoAparte
          />
        ) : (
          <ListaFamilia
            form={formFamilia}
            editor={editor}
            conAccesoAparte
            soloMenores={camino === 'SOLO_MENORES'}
            titular={camino === 'SOLO_MENORES' ? null : { nombre: nombreDe(getValues()), detalle: 'Tú · ya están tus datos' }}
            explicacion={camino === 'SOLO_MENORES'
              ? 'Tú no entras en el censo: llevarás sus fichas desde tu cuenta. Puedes apuntar a varios en la misma solicitud.'
              : 'Añade a quien se apunta contigo. Cada adulto tendrá su propia cuenta; los menores van en la tuya.'}
          />
        )

      case 'acceso':
        return (
          <Grid container spacing={{ xs: 1.5, md: 2 }}>
            <Grid size={{ xs: 12 }}>
              <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary', maxWidth: '60ch' }}>
                {`${textoAcceso} Podrás entrar cuando Secretaría apruebe el alta.`}
              </Typography>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField label="Correo" type="email" autoComplete="email" {...campoDe(libre, 'email')} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <CampoContrasena
                label="Contraseña"
                autoComplete="new-password"
                {...campoDe(libre, 'password', `Al menos ${LONGITUD_MINIMA} caracteres. Evita palabras evidentes y secuencias.`)}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <CampoContrasena label="Repítela" autoComplete="new-password" {...campoDe(libre, 'repetir')} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <Casilla form={libre} ruta="boletin" texto="Quiero recibir el boletín de noticias por correo" />
              {/* Aparte de la política, y uno por persona: publicar la cara de alguien pide
                  su permiso, y el de quien lleva su ficha por los menores. */}
              {propia && (
                <Casilla
                  form={libre}
                  ruta="autorizaImagen"
                  texto={`Autorizo que se publiquen en la web y en las redes ${deLaCorporacion()} las fotos de cultos y salidas en que aparezca${camino === 'HERMANO_Y_MENORES' && nombresMenores.length ? ' yo' : ''}`}
                />
              )}
              {camino !== 'HERMANO' && nombresMenores.length > 0 && (
                <Casilla
                  form={libre}
                  ruta="autorizaImagenMenores"
                  texto={`En nombre de ${enumerar(nombresMenores)}, autorizo que se publiquen en la web y en las redes ${deLaCorporacion()} las fotos de cultos y salidas en que ${fotoMenores}`}
                />
              )}
              <FormControl error={!!politicaFallo} sx={{ mt: 0.5, display: 'flex' }}>
                <Casilla form={libre} ruta="aceptarPolitica" texto={<TextoPolitica />} />
                <FormHelperText sx={{ ml: '33px', mt: 0, fontSize: 13 }}>
                  {politicaFallo?.message ?? `Usamos tus datos solo para tramitar el alta y tu relación con ${laCorporacion()}.`}
                </FormHelperText>
              </FormControl>
            </Grid>
          </Grid>
        )

      default:
        return adultoDelAcceso !== null ? (
          <AccesoDeFamiliar
            form={formFamilia}
            indice={adultoDelAcceso}
            quienManda={nombrePropio.trim() || 'quien manda la solicitud'}
            politica={<TextoPolitica />}
          />
        ) : null
    }
  }

  return (
    <>
      <MetaDePagina
        titulo={yaSoyHermano ? 'Date de alta en la web' : nombreEnMenu}
        descripcion={`Solicita tu alta como hermano ${deLaCorporacion()} de ${site.titular}. Rellena la solicitud y Secretaría la revisa.`}
      />

      <Box
        component="section"
        aria-labelledby="hazte-hermano-titulo"
        sx={{
          position: 'relative',
          isolation: 'isolate',
          display: 'grid',
          alignContent: 'center',
          minHeight: { xs: 'calc(100svh - 56px)', sm: 'calc(100svh - 64px)' },
          py: { xs: 4, md: 5 },
          [ESCRITORIO]: { minHeight: '100svh', pt: bajoLaBarra(40) },
          '& a:focus-visible, & button:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: 4 },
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
              gridTemplateRows: { md: 'auto 1fr' },
              gridTemplateAreas: { xs: '"intro" "tarjeta" "despues"', md: '"intro tarjeta" "despues tarjeta"' },
            }}
          >
            <Revela sx={{ gridArea: 'intro' }}>
              <Typography component="span" sx={ceja}>{yaSoyHermano ? 'Ya soy hermano' : 'Solicitud de ingreso'}</Typography>
              <Typography
                id="hazte-hermano-titulo"
                component="h1"
                sx={{ fontFamily: SERIF, fontSize: 'clamp(38px, 4.4vw, 60px)', lineHeight: 1.05, letterSpacing: '-0.02em', mb: { xs: 1.5, md: 2.5 } }}
              >
                {yaSoyHermano ? 'Date de alta en la web' : nombreEnMenu}
              </Typography>
              {yaSoyHermano ? (
                <>
                  <Typography sx={{ fontSize: { xs: 15, md: 17 }, lineHeight: { xs: 1.6, md: 1.7 }, color: 'text.secondary', maxWidth: '44ch' }}>
                    Si ya eres hermano pero aún no entras en la web, rellena tus datos como los tiene Secretaría. Los cotejan con el censo y te avisan por correo cuando tu cuenta esté lista.
                  </Typography>
                  {/* Es el mismo formulario: se quita la marca y lo ya escrito se queda,
                      que borrarlo sin avisar a mitad de la solicitud sería perderlo. */}
                  <Box
                    component={Link}
                    to={{ search: sinYaSoyHermano(params) }}
                    sx={{ display: 'inline-block', mt: 1.5, minHeight: 44, lineHeight: '44px', fontSize: 14, fontWeight: 600, color: GOLD, textDecoration: 'underline', textUnderlineOffset: 4 }}
                  >
                    ¿Aún no eres hermano? Pide el ingreso
                  </Box>
                </>
              ) : (
                <>
              <Typography sx={{ display: { xs: 'none', md: 'block' }, fontSize: 17, lineHeight: 1.7, color: 'text.secondary', maxWidth: '44ch' }}>
                Ser hermano es acompañar a {site.titular} todo el año: en los
                cultos{conSalidas ? ', en sus salidas procesionales' : ''} y en la labor de caridad y
                formación {deLaCorporacion()}. Unos minutos y pocas preguntas en cada pantalla; el alta te la
                da Secretaría cuando la revise.
              </Typography>
              <Typography sx={{ display: { xs: 'block', md: 'none' }, fontSize: 15, lineHeight: 1.6, color: 'text.secondary' }}>
                Unos minutos y pocas preguntas en cada pantalla.
              </Typography>
                </>
              )}
            </Revela>

            <Revela orden={1} sx={{ gridArea: 'tarjeta' }}>
              <ThemeProvider theme={temaTarjeta}>
                <Box sx={{ ...TARJETA, p: { xs: '24px 20px', sm: '32px', md: '36px 44px' } }}>
                  {enviada ? (
                    <SolicitudRecibida
                      nombre={enviada.nombre}
                      email={enviada.email}
                      soloMenores={enviada.soloMenores}
                      adultos={enviada.adultos}
                      faltanDocumentos={enviada.faltanDocumentos}
                    />
                  ) : (
                    <Box component="form" noValidate onSubmit={alEnviar} sx={{ display: 'grid', gap: { xs: 2.5, md: 3 } }}>
                      {/* Campo trampa para robots, escondido fuera de la pantalla.
                          Ni el nombre ni la etiqueta son de los que autocompletan el
                          navegador o los gestores de contraseñas (web, url, nombre…), y
                          los data-* les piden expresamente que lo ignoren: si lo
                          rellenaran por una persona, su alta se descartaría como si
                          fuera de un robot. */}
                      <Box aria-hidden="true" sx={TRAMPA_OCULTA}>
                        <label htmlFor="alta-comentario-adicional">Deja este campo vacío</label>
                        <input
                          id="alta-comentario-adicional"
                          type="text"
                          tabIndex={-1}
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-bwignore="true"
                          data-form-type="other"
                          {...register('comentarioAdicional')}
                        />
                      </Box>
                      <Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, fontSize: 13, color: 'text.secondary' }}>
                          <Typography component="span" sx={{ fontSize: 13 }}>
                            {quien && <Box component="span" sx={{ color: GOLD }}>{quien} · </Box>}
                            {paso === 0 ? 'Antes de empezar' : `Paso ${paso} de ${total}`}
                          </Typography>
                          {despues && <Typography component="span" sx={{ fontSize: 13, display: { xs: 'none', sm: 'inline' } }}>{`Después: ${despues}`}</Typography>}
                        </Box>
                        <Typography id="paso-titulo" component="h2" sx={{ scrollMarginTop: 96, fontFamily: SERIF, fontSize: { xs: 24, md: 28 }, lineHeight: 1.2, mt: 0.5 }}>
                          {titulo}
                        </Typography>
                        {/* Barra de pasos: un tramo por paso, hechos y actual en dorado. */}
                        {paso > 0 && (
                          <Box aria-hidden="true" sx={{ display: 'grid', gridTemplateColumns: `repeat(${total}, 1fr)`, gap: '6px', mt: 1.5 }}>
                            {PASOS.slice(1).map((p, indice) => (
                              <Box key={p.clave} sx={{ height: 3, backgroundColor: indice < paso ? GOLD : FILETE_TARJETA, transition: 'background-color .3s ease' }} />
                            ))}
                          </Box>
                        )}
                      </Box>

                      {/* Una clave por pantalla: sin ella React aprovecha el <input>
                          que cae en el mismo sitio («Nombre» pasaba a ser «Dirección»),
                          el formulario lo da por el mismo campo y, al volver, no le
                          devuelve lo escrito. */}
                      <Box
                        key={edicion ? `${pasoActual.clave}-${edicion.lista}-${edicion.indice}-${edicion.pantalla}` : pasoActual.clave}
                        component="fieldset"
                        aria-labelledby="paso-titulo"
                        sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}
                      >
                        {contenido()}
                      </Box>

                      {errorEnvio && <Alert severity="error" role="alert">{errorEnvio}</Alert>}

                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, borderTop: `1px solid ${FILETE_TARJETA}`, pt: { xs: 2.5, md: 3 } }}>
                        {/* Altura fija en los dos botones: el de contorno lleva 1 px de
                            borde y, sin esto, la fila crecía 2 px al aparecer «Atrás». */}
                        {paso > 0 ? (
                          <Boton type="button" appVariant="outline" onClick={enFamiliar ? atrasEnFamiliar : retroceder} sx={{ ...BOTON_PIE, px: { xs: 2, sm: 3 } }}>
                            Atrás
                          </Boton>
                        ) : (
                          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{`Da el primer paso para seguir tu camino con ${site.titular}.`}</Typography>
                        )}
                        {/* En la entrada se avanza eligiendo: un «Continuar» ahí
                            solo serviría para pasar sin haber elegido nada. */}
                        {paso > 0 && (
                          <Boton type="submit" disabled={isSubmitting} sx={{ ...BOTON_PIE, px: { xs: 2.5, sm: 4 } }}>
                            {textoSigue}
                          </Boton>
                        )}
                      </Box>
                    </Box>
                  )}
                </Box>
              </ThemeProvider>
            </Revela>

            <Revela orden={2} sx={{ gridArea: 'despues' }}>
              <ProcesoAlta />
            </Revela>
          </Box>
        </ContenedorDePagina>
      </Box>
      <DialogoConfirmacion
        abierto={bloqueo.state === 'blocked'}
        titulo="¿Dejar la solicitud a medias?"
        mensaje="Si sales ahora se pierde lo que has rellenado de la solicitud."
        textoConfirmar="Salir sin enviar"
        textoCancelar="Seguir con la solicitud"
        peligro
        onConfirmar={() => bloqueo.proceed?.()}
        onCancelar={() => bloqueo.reset?.()}
      />
    </>
  )
}
