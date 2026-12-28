import { useCallback, useEffect, useRef, useState } from 'react'
import { useRecargaSilenciosa } from '../../app/canalCms'
import { Alert, Box, Button, CircularProgress, Paper, Stack, Tab, Tabs, Typography } from '@mui/material'
import { Helmet } from 'react-helmet-async'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../altas/auth/store'
import { puede } from '../../app/permisos'
import { useModulos } from '../../hooks/useModulos'
import { CLAVE_PANEL_HOY } from '../../app/usePanelDeHoy'
import { aprobarSolicitud, cerrarHuecosDeNumero, descartarPeticionVuelta, descartarRetenida, finalizarEnSecretaria, solicitudesPendientes, reactivarHermano, rechazarPersona, reenviarInvitacion, buscarHermanos, tramitarRetenida, type AdminBrother, type AltaRetenida, type FiltrosCenso, type ListaDeSolicitudes, type PendingRequest, type PeticionVuelta } from '../../lib/api/hermanos'
import SolicitudFamiliar, { type PersonaDeSolicitud } from './censo/SolicitudFamiliar'
import AltasEnLaMesa from './censo/AltasEnLaMesa'
import AltasRetenidas from './censo/AltasRetenidas'
import { usePaginacion } from '../../hooks/usePaginacion'
import Paginador from '../../components/Paginador'
import DialogoConfirmacion from '../../components/DialogoConfirmacion'
import type { MetaPaginacion } from '../../lib/api/tipos'
import BarraListado, { type Opcion } from './listados/BarraListado'
import { useFiltrosUrl } from './listados/useFiltrosUrl'
import ListaCenso from './censo/ListaCenso'
import FichaCenso from './censo/FichaCenso'
import ListaImpagos from './impagos/ListaImpagos'
import HojaCenso from './censo/HojaCenso'
import { site } from '../../config/site'
import ListasGuardadas from './censo/ListasGuardadas'
import VistaDifuntos from './difuntos/VistaDifuntos'
import InterruptorNumeroVisible from './censo/InterruptorNumeroVisible'
import TuneIcon from '@mui/icons-material/Tune'

const SITUACIONES: Opcion[] = [
  { valor: 'activo', etiqueta: 'Activos' },
  { valor: 'baja', etiqueta: 'De baja' },
  { valor: 'pendiente', etiqueta: 'Solicitud pendiente' },
]
const CON_SIN_NUMERO: Opcion[] = [
  { valor: 'con', etiqueta: 'Con número' },
  { valor: 'sin', etiqueta: 'Sin número' },
]
// Los filtros que hacen útil una lista guardada: van tras «Más filtros».
const CON_SIN = (con: string, sin: string): Opcion[] => [{ valor: 'con', etiqueta: con }, { valor: 'sin', etiqueta: sin }]
// «Que rebota»: un correo nuestro rebotó, y a esa dirección no le llega nada.
const CORREO: Opcion[] = [...CON_SIN('Con correo', 'Sin correo'), { valor: 'rebota', etiqueta: 'Correo que rebota' }]
const CUENTA = CON_SIN('Con cuenta bancaria', 'Sin cuenta bancaria')
const EDADES: Opcion[] = [{ valor: 'menores', etiqueta: 'Menores de 18' }, { valor: 'adultos', etiqueta: 'Adultos' }]
const BOLETIN: Opcion[] = [{ valor: 'si', etiqueta: 'Reciben el boletín' }]
const FILTROS_AVANZADOS = ['correo', 'cuenta', 'edad', 'boletin'] as const

const ORDENES_CENSO: Opcion[] = [
  { valor: 'apellidos', etiqueta: 'Apellidos (A-Z)' },
  { valor: 'numero', etiqueta: 'Número de hermano' },
  { valor: 'antiguedad', etiqueta: 'Antigüedad' },
  { valor: 'recientes', etiqueta: 'Altas más recientes' },
]
const valoresDe = (opciones: Opcion[]) => opciones.map((o) => o.valor)
const FILTROS_CENSO = {
  q: {},
  estado: { validos: valoresDe(SITUACIONES) },
  numero: { validos: valoresDe(CON_SIN_NUMERO) },
  correo: { validos: valoresDe(CORREO) },
  cuenta: { validos: valoresDe(CUENTA) },
  edad: { validos: valoresDe(EDADES) },
  boletin: { validos: valoresDe(BOLETIN) },
  orden: { porDefecto: 'apellidos', validos: valoresDe(ORDENES_CENSO) },
}
type ClaveFiltroCenso = keyof typeof FILTROS_CENSO

/** Los filtros puestos, como van en la URL y en una lista guardada (sin el orden de siempre). */
function consultaDe(filtros: Record<ClaveFiltroCenso, string>): string {
  const p = new URLSearchParams()
  for (const [clave, valor] of Object.entries(filtros) as [ClaveFiltroCenso, string][]) {
    if (valor && !(clave === 'orden' && valor === 'apellidos')) p.set(clave, valor)
  }
  return p.toString()
}

export default function HermanosAdminPage() {
  const queryClient = useQueryClient()
  const sesion = useAuthStore((state) => state.cms)
  // El Hermano Mayor gestiona el censo como secretaría: edita fichas y admite
  // altas. Quien llega aquí sin ser ninguno de los tres es porque la guarda de
  // ruta le deja mirar, no tocar.
  // Los cargos y la sección de /api/hermanos/admin (ROLES_CENSO).
  const puedeGestionar = puede(sesion, ['ADMIN', 'SECRETARIA', 'HERMANO_MAYOR'], 'hermanos')
  const { activo } = useModulos()
  const conDifuntos = activo('difuntos')
  const [params, setParams] = useSearchParams()
  // La vista vive en la URL: así se puede volver a las solicitudes desde una
  // ficha sin perder dónde se estaba.
  const pedida = params.get('vista')
  // Una vista de un módulo apagado (un enlace guardado) cae en el censo.
  const vista = pedida === 'solicitudes' || pedida === 'impagos' || (pedida === 'difuntos' && conDifuntos) ? pedida : 'censo'
  // Las dos listas de Solicitudes: por atender y «Finalizar en Secretaría».
  const lista: ListaDeSolicitudes = params.get('lista') === 'secretaria' ? 'secretaria' : 'atender'
  // La ficha abierta a la derecha, también en la URL: «Editar ficha» y el botón
  // de atrás del navegador vuelven a ella, con la lista como estaba.
  const fichaAbierta = Number(params.get('ficha')) || null
  const enlaceFicha = useCallback((id: number) => {
    const siguientes = new URLSearchParams(params)
    siguientes.set('ficha', String(id))
    return `?${siguientes.toString()}`
  }, [params])
  const cerrarFicha = () => setParams((anteriores) => {
    const siguientes = new URLSearchParams(anteriores)
    siguientes.delete('ficha')
    return siguientes
  })
  // Búsqueda, filtros y orden, en la URL como la página.
  const [filtros, cambiarFiltros] = useFiltrosUrl(FILTROS_CENSO)
  const avanzadosPuestos = FILTROS_AVANZADOS.filter((clave) => filtros[clave]).length
  const [masFiltros, setMasFiltros] = useState(avanzadosPuestos > 0)
  // Una lista guardada cambia todos los filtros a la vez: lo que no trae, se quita.
  const aplicarLista = (consulta: string) => {
    const leida = new URLSearchParams(consulta)
    const cambios = Object.fromEntries((Object.keys(FILTROS_CENSO) as ClaveFiltroCenso[]).map((clave) => [clave, leida.get(clave) ?? '']))
    cambiarFiltros(cambios)
    if (FILTROS_AVANZADOS.some((clave) => leida.get(clave))) setMasFiltros(true)
  }
  const [brothers, setBrothers] = useState<AdminBrother[]>([])
  const [requests, setRequests] = useState<PendingRequest[]>([])
  // Las peticiones de volver llegan con las solicitudes, en la misma respuesta.
  const [vueltas, setVueltas] = useState<PeticionVuelta[]>([])
  // Y las altas con un DNI ya registrado, que esperan a que Secretaría compruebe quién es.
  const [retenidas, setRetenidas] = useState<AltaRetenida[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // La consulta actual viaja con el enlace de editar (página, tamaño y filtros):
  // así la pantalla de edición sabe a qué página del listado devolver. Y el alta
  // en Secretaría vuelve aquí con su aviso en el state de la navegación.
  const { search: consultaListado, state: estadoDeRuta } = useLocation()
  const [notice, setNotice] = useState<string | null>(() => {
    const aviso = (estadoDeRuta as { aviso?: unknown } | null)?.aviso
    return typeof aviso === 'string' ? aviso : null
  })
  const { pagina, porPagina, irAPagina, cambiarTamano } = usePaginacion()
  const [meta, setMeta] = useState<MetaPaginacion | null>(null)
  // Segundo listado de la misma pantalla, con su propia paginación: el prefijo
  // evita que ?pagina= y ?paginaSolicitudes= se pisen en la URL.
  const solicitudes = usePaginacion('Solicitudes')
  const [metaSolicitudes, setMetaSolicitudes] = useState<MetaPaginacion | null>(null)
  // `lista` es la que está cargada: al cambiar de lista, hasta que llega la
  // nueva no se enseñan las de la otra ni se dice que no hay ninguna.
  const [cuentas, setCuentas] = useState<{ porAtender: number; enSecretaria: number; lista: ListaDeSolicitudes } | null>(null)
  // El aviso que se puede deshacer: el de haber cambiado una solicitud de lista.
  const [deshacer, setDeshacer] = useState<{ aviso: string; solicitud: PendingRequest; apartada: boolean } | null>(null)
  // Solicitud que se está aprobando o rechazando: mientras tanto no responde
  // ningún botón de la lista. Un doble clic en «Aprobar» mandaba dos peticiones
  // (un 500 o un número de hermano saltado). La referencia es la guarda
  // síncrona: el diálogo de confirmación tarda en cerrarse y un segundo clic en
  // su botón llegaría antes que el nuevo estado.
  const [procesando, setProcesando] = useState<number | null>(null)
  const enMarcha = useRef(false)
  const [porRechazar, setPorRechazar] = useState<{ solicitud: PendingRequest; persona: PersonaDeSolicitud } | null>(null)
  const [porAsignarNumeros, setPorAsignarNumeros] = useState(false)

  // `vigente` es la guarda de cancelación de useListadoPaginado traída aquí: dos
  // clics rápidos en el paginador lanzan dos cargas que pueden resolverse en
  // orden inverso y dejar en pantalla los datos de una página con la URL
  // diciendo otra. Solo la última carga en marcha tiene derecho a escribir, y
  // eso lo dice el turno: también corren las de después de aprobar o apartar,
  // y cambiar de lista mientras tanto dejaba la nueva vacía.
  const turno = useRef(0)
  const cargar = useCallback((vigente: () => boolean = () => true) => {
    const mio = ++turno.current
    return Promise.all([
      puedeGestionar
        ? solicitudesPendientes({ pagina: solicitudes.pagina, porPagina: solicitudes.porPagina }, lista)
        : Promise.resolve({ data: [] as PendingRequest[], meta: { total: 0, page: 1, limit: solicitudes.porPagina, totalPages: 0 }, reactivaciones: [] as PeticionVuelta[], retenidas: [] as AltaRetenida[], porAtender: 0, enSecretaria: 0 }),
      buscarHermanos(filtros as FiltrosCenso, { pagina, porPagina }),
    ]).then(([pendientes, censo]) => {
      if (!vigente() || mio !== turno.current) return
      setBrothers(censo.data)
      setMeta(censo.meta)
      setRequests(pendientes.data)
      setVueltas(pendientes.reactivaciones ?? [])
      setRetenidas(pendientes.retenidas ?? [])
      setMetaSolicitudes(pendientes.meta)
      setCuentas({ porAtender: pendientes.porAtender, enSecretaria: pendientes.enSecretaria, lista })
    })
  }, [puedeGestionar, lista, filtros, pagina, porPagina, solicitudes.pagina, solicitudes.porPagina])

  useEffect(() => {
    // La espera del tecleo la pone el buscador (CampoBusqueda); `cancelado` se
    // ocupa de la carga que salió y todavía no ha vuelto.
    let cancelado = false
    cargar(() => !cancelado)
      .catch((err: unknown) => { if (!cancelado) setError(err instanceof Error ? err.message : 'No se ha podido cargar el censo.') })
      .finally(() => { if (!cancelado) setLoading(false) })
    return () => { cancelado = true }
  }, [cargar])

  // La carga de lo que hay ahora en pantalla: una acción que empezó en una lista
  // puede terminar cuando ya se está viendo la otra.
  const cargarLoDeAhora = useRef(cargar)
  useEffect(() => { cargarLoDeAhora.current = cargar }, [cargar])

  // Otro puesto cambió algo del censo (o entró un alta de fuera): se vuelve a leer en silencio.
  useRecargaSilenciosa('hermanos', cargar)

  /**
   * Recarga el censo y refresca de paso los contadores del menú («hermanos sin
   * número», solicitudes pendientes): salen de la consulta del panel, que se
   * guarda cinco minutos, y sin esto Secretaría leía «Se han asignado 3 números
   * de hermano» y el menú seguía diciendo 3 durante cinco minutos, aun
   * cambiando de pantalla dentro del CMS.
   *
   * Cuelga de las tres acciones que de verdad mueven esos números —asignar,
   * aprobar y rechazar— y no de `cargar()`: `cargar()` corre también al abrir la
   * pantalla, en cada búsqueda o filtro y al cambiar de página. El panel es un agregado caro (censo, dinero, procesión y
   * actividad) y el menú lo tiene observado mientras se está dentro del CMS, así
   * que invalidarlo no deja una marca de caducidad: dispara una petición de
   * verdad, en ese momento. Y buscar a un hermano por su nombre no cambia
   * ningún contador.
   */
  const recargarYRefrescarMenu = async () => {
    await cargarLoDeAhora.current()
    void queryClient.invalidateQueries({ queryKey: CLAVE_PANEL_HOY })
  }

  /**
   * Atender a quien pide volver: reactivar su ficha (vuelve al censo con número
   * nuevo) o descartar la petición (se queda de baja, como estaba). Nunca
   * «aprobar»: eso es para quien nunca estuvo.
   */
  const atenderVuelta = async (vuelta: PeticionVuelta, reactivar: boolean) => {
    if (enMarcha.current) return
    enMarcha.current = true
    setProcesando(vuelta.id); setError(null); setNotice(null)
    try {
      await (reactivar ? reactivarHermano(vuelta.id) : descartarPeticionVuelta(vuelta.id))
      await recargarYRefrescarMenu()
      setNotice(reactivar
        ? `${vuelta.nombre} vuelve al censo con número nuevo.`
        : 'Petición descartada. La ficha sigue de baja.')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se ha podido atender la petición.')
    } finally {
      setProcesando(null)
      enMarcha.current = false
    }
  }

  /**
   * Aprobar, rechazar a una persona o reenviar una invitación: lo que diga el
   * servidor es el aviso, porque sabe a quién ha aprobado y quién sigue
   * esperando. La misma guarda del doble clic para las tres.
   */
  const atenderSolicitud = async (request: PendingRequest, accion: () => Promise<{ message: string }>) => {
    if (enMarcha.current) return
    enMarcha.current = true
    setProcesando(request.id); setError(null); setNotice(null)
    try { const { message } = await accion(); await recargarYRefrescarMenu(); setNotice(message) }
    catch (err: unknown) { setError(err instanceof Error ? err.message : 'No se ha podido procesar la solicitud.') }
    finally { enMarcha.current = false; setProcesando(null) }
  }

  /** Cambia una solicitud de lista. El aviso lleva «Deshacer»: es fácil pulsar en la que no era. */
  const apartarSolicitud = (request: PendingRequest, apartar: boolean) => atenderSolicitud(request, async () => {
    await finalizarEnSecretaria(request.id, apartar)
    const aviso = `${request.nombre} ${request.apellidos} ${apartar ? 'queda para finalizar en Secretaría.' : 'vuelve a estar por atender.'}`
    setDeshacer({ aviso, solicitud: request, apartada: apartar })
    return { message: aviso }
  })

  /** Una retenida: tramitarla con el DNI corregido o descartarla. La misma guarda del doble clic. */
  const atenderRetenida = async (retenida: AltaRetenida, accion: () => Promise<{ message: string }>) => {
    if (enMarcha.current) return
    enMarcha.current = true
    setProcesando(-retenida.id); setError(null); setNotice(null)
    try {
      const { message } = await accion()
      await recargarYRefrescarMenu()
      setNotice(message)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se ha podido atender la solicitud.')
    } finally {
      setProcesando(null)
      enMarcha.current = false
    }
  }

  /** Reparte los números que faltan. `enMarcha` es la guarda del doble clic, igual que al aprobar. */
  const asignarNumeros = async () => {
    if (enMarcha.current) return
    enMarcha.current = true
    setError(null); setNotice(null)
    try {
      const { message } = await cerrarHuecosDeNumero()
      await recargarYRefrescarMenu()
      setNotice(message)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se han podido asignar los números.')
    } finally { enMarcha.current = false }
  }

  /**
   * Qué se borra al rechazar a una persona: un adulto invitado se lleva su
   * cuenta; la última ficha de una cuenta nueva, también la cuenta; cualquier
   * otra, solo su ficha. Lo mismo que decide el servidor (`rechazarPersona`).
   */
  const mensajeRechazo = ({ solicitud, persona }: { solicitud: PendingRequest; persona: PersonaDeSolicitud }) => {
    const quien = `${persona.ficha.nombre} ${persona.ficha.apellidos}`
    if (persona.invitado) return `Se borrarán los datos de ${quien} y la cuenta que se le abrió, y se le avisará por correo. El resto de la familia sigue. No se puede deshacer.`
    const cuentaNueva = !solicitud.active && (solicitud.role === undefined || solicitud.role === 'USER')
    if (cuentaNueva && solicitud.hermanos.length === 1) return `Se borrará la solicitud de ${quien} con sus datos personales y la cuenta que abrió. No se puede deshacer.`
    return `Se borrará la ficha de ${quien} con sus datos; la cuenta y el resto de la familia siguen. No se puede deshacer.`
  }

  return <>
    <Helmet><title>{`Hermanos | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
    <Typography variant="h2" component="h1" sx={{ mb: 4 }}>Hermanos</Typography>
    {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
    {notice && (
      <Alert
        severity="success"
        sx={{ mb: 3 }}
        action={deshacer?.aviso === notice
          ? <Button color="inherit" size="small" disabled={procesando !== null} onClick={() => void apartarSolicitud(deshacer.solicitud, !deshacer.apartada)}>Deshacer</Button>
          : undefined}
      >
        {notice}
      </Alert>
    )}
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 3 }}>
      {/* Solo cambia `vista`: los filtros y la página del censo siguen ahí al volver. */}
      <Tabs value={vista} onChange={(_, valor) => setParams((anteriores) => {
        const siguientes = new URLSearchParams(anteriores)
        if (valor === 'censo') siguientes.delete('vista')
        else siguientes.set('vista', valor)
        return siguientes
      })}>
        <Tab value="censo" label="Censo" />
        <Tab value="solicitudes" label={`Solicitudes (${(cuentas?.porAtender ?? 0) + retenidas.length})`} />
        <Tab value="impagos" label="Impagos" />
        {conDifuntos && <Tab value="difuntos" label="Difuntos" />}
      </Tabs>
      {puedeGestionar && (
        <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 1.5 }}>
          <HojaCenso
            onImportado={(texto) => { setError(null); setNotice(texto); void recargarYRefrescarMenu().catch(() => undefined) }}
            onError={(texto) => { setNotice(null); setError(texto) }}
          />
          <Button variant="contained" component={Link} to="/cms/hermanos/alta">+ Dar de alta</Button>
          <Button variant="outlined" onClick={() => setPorAsignarNumeros(true)}>Asignar números</Button>
          <InterruptorNumeroVisible
            onHecho={(texto) => { setError(null); setNotice(texto) }}
            onError={(texto) => { setNotice(null); setError(texto) }}
          />
        </Stack>
      )}
    </Box>
    {/* Rechazar borra datos personales (y a veces la cuenta entera): se pregunta antes. */}
    <DialogoConfirmacion
      abierto={porRechazar !== null}
      titulo={porRechazar ? `¿Rechazar a ${porRechazar.persona.ficha.nombre}?` : ''}
      mensaje={porRechazar ? mensajeRechazo(porRechazar) : ''}
      textoConfirmar="Rechazar y borrar"
      peligro
      onConfirmar={() => {
        const elegido = porRechazar
        setPorRechazar(null)
        if (elegido) void atenderSolicitud(elegido.solicitud, () => rechazarPersona(elegido.persona.ficha.id))
      }}
      onCancelar={() => setPorRechazar(null)}
    />
    {/* Asignar números toca el censo entero: se pregunta antes, como al rechazar. */}
    <DialogoConfirmacion
      abierto={porAsignarNumeros}
      titulo="¿Asignar los números que faltan?"
      mensaje="Se dará número de hermano, por antigüedad, a los que están activos y no lo tienen. A quien ya tiene número no se le toca."
      textoConfirmar="Asignar números"
      onConfirmar={() => { setPorAsignarNumeros(false); void asignarNumeros() }}
      onCancelar={() => setPorAsignarNumeros(false)}
    />
    {vista === 'difuntos' ? <VistaDifuntos puedeGestionar={puedeGestionar} /> : vista === 'impagos' ? <ListaImpagos puedeDarDeBaja={puedeGestionar} /> : vista === 'solicitudes' ? <Paper sx={{ p: 3 }}>
    <Stack direction="row" role="group" aria-label="Qué solicitudes ver" sx={{ flexWrap: 'wrap', gap: 1, mb: 3 }}>
      {([['atender', 'Por atender', (cuentas?.porAtender ?? 0) + retenidas.length], ['secretaria', 'Finalizar en Secretaría', cuentas?.enSecretaria ?? 0]] as const).map(([valor, texto, cuantas]) => (
        <Button
          key={valor}
          variant={lista === valor ? 'contained' : 'outlined'}
          aria-pressed={lista === valor}
          sx={{ textTransform: 'none', letterSpacing: 0, fontSize: 16, px: 2.25, py: 1 }}
          onClick={() => setParams((anteriores) => {
            const siguientes = new URLSearchParams(anteriores)
            siguientes.delete('paginaSolicitudes')
            if (valor === 'atender') siguientes.delete('lista')
            else siguientes.set('lista', valor)
            return siguientes
          })}
        >
          {`${texto} (${cuantas})`}
        </Button>
      ))}
    </Stack>
    {/* Lo demás de esta pantalla está todo por atender: no sale en la otra lista. */}
    {lista === 'atender' && puedeGestionar && <AltasEnLaMesa />}
    {lista === 'atender' && <AltasRetenidas
      retenidas={retenidas}
      ocupado={procesando !== null}
      onTramitar={(retenida, dnis) => atenderRetenida(retenida, () => tramitarRetenida(retenida.id, dnis))}
      onDescartar={(retenida) => atenderRetenida(retenida, () => descartarRetenida(retenida.id))}
    />}
    <Stack spacing={2}>
      {/* Por familias: quien la mandó, sus menores y los adultos que apuntó,
          y quién falta por completar lo suyo. */}
      {cuentas?.lista === lista && requests.map((request) => (
        <SolicitudFamiliar
          key={request.id}
          solicitud={request}
          ocupado={procesando !== null}
          procesando={procesando === request.id}
          onAprobar={(soloListas) => void atenderSolicitud(request, () => aprobarSolicitud(request.id, soloListas))}
          onRechazar={(persona) => setPorRechazar({ solicitud: request, persona })}
          onReenviar={(invitado) => void atenderSolicitud(request, () => reenviarInvitacion(invitado.id))}
          onApartar={(apartar) => void apartarSolicitud(request, apartar)}
        />
      ))}
      {cuentas?.lista === lista && requests.length === 0 && <Alert severity="info">{lista === 'secretaria' ? 'No hay ningún alta por finalizar en Secretaría.' : retenidas.length > 0 ? 'No hay más solicitudes pendientes.' : 'No hay solicitudes por atender.'}</Alert>}
    </Stack>
    {metaSolicitudes && <Paginador meta={metaSolicitudes} onPagina={solicitudes.irAPagina} onTamano={solicitudes.cambiarTamano} etiqueta="solicitudes de alta" />}

    {/* Quien se fue y quiere volver. No se aprueba: se reactiva, porque su
        ficha ya estuvo en el censo y vuelve con número nuevo. */}
    {lista === 'atender' && vueltas.length > 0 && (
      <Box sx={{ mt: 4, pt: 3, borderTop: 1, borderColor: 'divider' }}>
        <Typography component="h2" sx={{ fontSize: 15, fontWeight: 600, mb: 0.5 }}>Piden volver</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Estuvieron en el censo y se dieron de baja. Al reactivarlos entran otra vez, con número nuevo.
        </Typography>
        <Stack spacing={2}>
          {vueltas.map((vuelta) => (
            <Box key={vuelta.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
              <Box>
                <Typography>{vuelta.nombre} {vuelta.apellidos}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {vuelta.dni ?? 'sin DNI'}
                  {vuelta.fechaBaja && ` · se dio de baja el ${new Date(vuelta.fechaBaja).toLocaleDateString('es-ES')}`}
                  {` · lo pidió el ${new Date(vuelta.reactivacionSolicitada).toLocaleDateString('es-ES')}`}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                <Button variant="contained" disabled={procesando !== null} onClick={() => void atenderVuelta(vuelta, true)}>
                  {procesando === vuelta.id ? 'Procesando…' : 'Reactivar'}
                </Button>
                <Button color="error" disabled={procesando !== null} onClick={() => void atenderVuelta(vuelta, false)}>Descartar</Button>
              </Stack>
            </Box>
          ))}
        </Stack>
      </Box>
    )}
    </Paper> : <>
    <BarraListado
      valores={filtros}
      onCambiar={cambiarFiltros}
      busqueda={{ clave: 'q', etiqueta: 'Buscar por nombre, DNI, email o número' }}
      filtros={[
        { clave: 'estado', etiqueta: 'Situación', todos: 'Todas', opciones: SITUACIONES },
        { clave: 'numero', etiqueta: 'Número', todos: 'Con y sin número', opciones: CON_SIN_NUMERO, ancho: 190 },
      ]}
      orden={{ clave: 'orden', opciones: ORDENES_CENSO }}
    />
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mt: 1, mb: masFiltros ? 1 : 2 }}>
      <Button size="small" startIcon={<TuneIcon />} onClick={() => setMasFiltros((v) => !v)} aria-expanded={masFiltros}>
        {masFiltros ? 'Menos filtros' : `Más filtros${avanzadosPuestos ? ` (${avanzadosPuestos})` : ''}`}
      </Button>
      <ListasGuardadas consulta={consultaDe(filtros)} onAplicar={aplicarLista} />
    </Stack>
    {masFiltros && (
      <Box sx={{ mb: 2 }}>
        <BarraListado
          valores={filtros}
          onCambiar={cambiarFiltros}
          filtros={[
            { clave: 'correo', etiqueta: 'Correo', todos: 'Con y sin correo', opciones: CORREO },
            { clave: 'cuenta', etiqueta: 'Cuenta bancaria', todos: 'Con y sin cuenta', opciones: CUENTA },
            { clave: 'edad', etiqueta: 'Edad', todos: 'Todas las edades', opciones: EDADES },
            { clave: 'boletin', etiqueta: 'Boletín', todos: 'Lo reciban o no', opciones: BOLETIN },
          ]}
        />
      </Box>
    )}
    {loading ? <CircularProgress aria-label="Cargando censo" /> : (
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(300px, 380px) minmax(0, 1fr)' }, gap: 2.5, alignItems: 'start' }}>
        {/* En el móvil no caben las dos: con una ficha abierta se ve la ficha, y «Volver a la lista» la cierra. */}
        <Box sx={{ display: { xs: fichaAbierta ? 'none' : 'block', md: 'block' }, minWidth: 0 }}>
          {brothers.length > 0
            ? <ListaCenso hermanos={brothers} abierta={fichaAbierta} enlace={enlaceFicha} />
            : <Alert severity="info">No hay hermanos con esta búsqueda o estos filtros.</Alert>}
          {meta && <Paginador meta={meta} onPagina={irAPagina} onTamano={cambiarTamano} etiqueta="censo de hermanos" />}
        </Box>
        <Box sx={{ display: { xs: fichaAbierta ? 'block' : 'none', md: 'block' }, position: { md: 'sticky' }, top: { md: 16 }, minWidth: 0 }}>
          {fichaAbierta
            ? <FichaCenso key={fichaAbierta} id={fichaAbierta} puedeGestionar={puedeGestionar} volver={consultaListado} enlace={enlaceFicha} onCerrar={cerrarFicha} onCambioDeEstado={() => recargarYRefrescarMenu()} />
            : (
              <Paper sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
                <Typography>Elige a un hermano de la lista para ver su ficha.</Typography>
              </Paper>
            )}
        </Box>
      </Box>
    )}
    </>}
  </>
}
