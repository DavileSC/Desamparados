import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert, Box, Button, CircularProgress, Drawer, IconButton, Paper, Stack, Tab, Tabs, Tooltip, Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined'
import WifiOffOutlinedIcon from '@mui/icons-material/WifiOffOutlined'
import { Helmet } from 'react-helmet-async'
import { visuallyHidden } from '@mui/utils'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../altas/auth/store'
import { apuntados, fichaDeMesa, imprimirPapeleta, llevaElCensoEnMesa, sinDevolver, type ZonaDeBusqueda } from '../../../lib/api/mesa'
import AvisoSinSalidas from '../../procesion/AvisoSinSalidas'
import SelectorSalida from '../../procesion/SelectorSalida'
import { useSalidaElegida } from '../../procesion/useSalidas'
import CabeceraSeccion from '../CabeceraSeccion'
import CampoBusqueda from '../listados/CampoBusqueda'
import AltaEnMesa from './AltaEnMesa'
import BuscadorPersonas from './BuscadorPersonas'
import FormularioCorreccion from './FormularioCorreccion'
import ListaSinDevolver from './ListaSinDevolver'
import TablaApuntados from './TablaApuntados'
import ZonaInscripcion from './ZonaInscripcion'
import ZonaTunicas from './ZonaTunicas'
import ZonaDevolucion from './ZonaDevolucion'
import ProbadorLateral from './ProbadorLateral'
import { useListaDeMesa, useProbador } from './useProbador'
import type { Aviso } from './piezas'
import { OcupacionDePuestos } from './ocupacionDePuestos'
import { CLAVE_MESA, mensajeDeFallo, useMesaEnVivo } from './enVivo'
import { fechaCorta } from './formato'
import { ZONAS, zonasVisibles, type Zona } from './zonas'
import { useAltoHastaElPie } from './useAltoHastaElPie'
import { site } from '../../../config/site'
import { aArticulo } from '../../../domain/articulos'

type Modo = { tipo: 'buscar' } | { tipo: 'ficha'; id: number } | { tipo: 'alta' }

const BUSQUEDA_DE: Record<Zona, ZonaDeBusqueda> = {
  inscripcion: 'inscripcion', tunicas: 'tunicas', listado: 'todas', devolucion: 'devolucion',
}
const ID_BUSCADOR = 'buscador-mesa'

/**
 * Cada ordenador recuerda su zona (y su salida, en `useSalidaElegida`): al abrir la mesa, sigue donde estaba.
 * `antiguos` son nombres de zonas que ya no existen y a cuál pasan: `apuntar` y `tesoreria`
 * se fundieron en `inscripcion` (13-12-2026).
 */
function recordado<T extends string>(clave: string, validos: readonly T[], porDefecto: T, antiguos: Record<string, T> = {}): T {
  try {
    const guardado = localStorage.getItem(clave) ?? ''
    if (guardado in antiguos) return antiguos[guardado]
    return validos.includes(guardado as T) ? (guardado as T) : porDefecto
  } catch { return porDefecto }
}
function recordar(clave: string, valor: string) {
  try { localStorage.setItem(clave, valor) } catch { /* sin almacenamiento: no pasa nada */ }
}

/**
 * La mesa de reparto, por zonas. Cada ordenador es una zona —Inscripción
 * (apuntar y cobrar) o Túnicas— y la persona pasa de una a otra; en Túnicas
 * se prueban varios a la vez («En el probador»), cada uno con lo suyo
 * escrito. Además, el listado de apuntados (la hoja de siempre) y, después
 * de la salida, la Devolución: todo lo prestado vuelve al ropero.
 *
 * Hecha para ir rápido y con teclado: F2 lleva al buscador, Enter elige y
 * confirma, Esc vuelve a buscar, Alt+1…4 cambia de zona (por el orden de las
 * pestañas que ve cada cargo). Si se corta la red,
 * lo dice, y lo que se estaba apuntando no se pierde.
 */
export default function MesaProcesionPage() {
  const role = useAuthStore((s) => s.cms?.role ?? 'USER')
  const queryClient = useQueryClient()
  const { conectado } = useMesaEnVivo()
  const { salidas, salida, elegir, cargando, error: errorSalidas } = useSalidaElegida('mesa.salida')
  // Mientras llegan las salidas no hay ninguna: las consultas esperan (`enabled`).
  const slug = salida?.slug ?? ''
  const conRopa = salida?.conRopa ?? false
  const [zona, setZona] = useState<Zona>(() => recordado<Zona>('mesa.zona', ZONAS.map((z) => z.valor), 'inscripcion', { apuntar: 'inscripcion', tesoreria: 'inscripcion' }))
  const [modo, setModo] = useState<Modo>({ tipo: 'buscar' })
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [filtro, setFiltro] = useState<{ q: string; puesto: string; faltaCingulo: boolean }>({ q: '', puesto: '', faltaCingulo: false })
  // Lo que queda de pantalla debajo de las zonas: el panel y el lateral caben en
  // ello y, si una pantalla es tan baja que no, bajan por dentro, no la página.
  const zonaDeTrabajo = useRef<HTMLDivElement>(null)
  const altoLibre = useAltoHastaElPie(zonaDeTrabajo, 320)

  // Cada cargo ve sus pestañas; en una salida de traje no hay devolución. La recordada que ya no
  // se ve (otro cargo en el mismo ordenador) deja paso a la primera.
  const visibles = zonasVisibles(role, conRopa)
  const zonaVisible: Zona = visibles.some((z) => z.valor === zona) ? zona : (visibles[0]?.valor ?? 'listado')
  const colorDeZona = ZONAS.find((z) => z.valor === zonaVisible)?.color ?? 'divider'
  const operativa = zonaVisible !== 'listado'
  // Todas las zonas operativas llevan su lista al lado: «En Inscripción», «En el probador» o lo que falta devolver.
  const conLateral = operativa

  const listado = useQuery({
    queryKey: [...CLAVE_MESA, 'apuntados', slug, filtro.q, filtro.puesto, filtro.faltaCingulo],
    queryFn: () => apuntados(slug, { ...filtro, faltaCingulo: conRopa && filtro.faltaCingulo }),
    placeholderData: (anterior) => anterior,
    enabled: Boolean(salida) && (zonaVisible === 'listado' || zonaVisible === 'inscripcion' || zonaVisible === 'tunicas'),
  })
  const pendientesDeDevolver = useQuery({
    queryKey: [...CLAVE_MESA, 'sin-devolver'],
    queryFn: sinDevolver,
    enabled: zonaVisible === 'devolucion',
  })
  const idFicha = modo.tipo === 'ficha' ? modo.id : null
  const ficha = useQuery({
    queryKey: [...CLAVE_MESA, 'ficha', idFicha, slug],
    queryFn: () => fichaDeMesa(idFicha!, slug),
    enabled: idFicha !== null && Boolean(salida),
  })

  // Las dos listas son del servidor y las ven todos los puestos. Túnicas: quien se abre
  // entra en el probador y se queda hasta que se le da la ropa. Inscripción: quien se
  // abre entra en «En Inscripción» y sale al acabar con él.
  const probador = useProbador(slug, salida?.id)
  const enInscripcion = useListaDeMesa(salida?.id, 'INSCRIPCION')
  const { entrar } = probador
  const { entrar: entrarEnInscripcion } = enInscripcion
  const abiertaEnTunicas = zonaVisible === 'tunicas' && ficha.data?.id === idFicha ? ficha.data : undefined
  useEffect(() => {
    if (abiertaEnTunicas?.solicitud && !abiertaEnTunicas.papeleta) {
      entrar({ id: abiertaEnTunicas.id, nombre: abiertaEnTunicas.nombre, apellidos: abiertaEnTunicas.apellidos })
    }
  }, [abiertaEnTunicas, entrar])
  const abiertaEnInscripcion = zonaVisible === 'inscripcion' && ficha.data?.id === idFicha ? ficha.data : undefined
  useEffect(() => {
    if (abiertaEnInscripcion && !abiertaEnInscripcion.papeleta) {
      entrarEnInscripcion({ id: abiertaEnInscripcion.id, nombre: abiertaEnInscripcion.nombre, apellidos: abiertaEnInscripcion.apellidos })
    }
  }, [abiertaEnInscripcion, entrarEnInscripcion])

  const buscar = useCallback(() => {
    setModo({ tipo: 'buscar' })
    window.setTimeout(() => document.getElementById(ID_BUSCADOR)?.focus(), 0)
  }, [])
  const cambiarZona = useCallback((nueva: Zona) => { setZona(nueva); recordar('mesa.zona', nueva); setAviso(null); buscar() }, [buscar])
  const cambiarSalida = (nueva: string) => { elegir(nueva); setAviso(null); buscar() }
  const abrir = (id: number) => { setAviso(null); setModo({ tipo: 'ficha', id }) }
  const imprimir = async (papeletaId: number) => {
    try { await imprimirPapeleta(papeletaId) } catch (e) { setAviso({ tono: 'warning', texto: mensajeDeFallo(e, 'No se ha podido abrir la papeleta.') }) }
  }
  const deshacer = async (accion: () => Promise<Aviso>) => {
    try { hecho(await accion()) } catch (e) { setAviso({ tono: 'warning', texto: mensajeDeFallo(e, 'No se ha podido deshacer.') }) }
  }
  /** Con todo cobrado, la persona pasa a Túnicas y se abre su ficha allí. */
  const aTunicas = (id: number, a: Aviso) => {
    // Sale de Inscripción y entra en el probador (con su nombre, si la ficha es la suya: si no, lo hace la ficha al abrirse en Túnicas).
    enInscripcion.salir(id)
    if (ficha.data?.id === id) entrar({ id, nombre: ficha.data.nombre, apellidos: ficha.data.apellidos })
    setZona('tunicas'); recordar('mesa.zona', 'tunicas')
    setAviso(a)
    setModo({ tipo: 'ficha', id })
    void queryClient.invalidateQueries({ queryKey: CLAVE_MESA })
  }
  /**
   * Fuera del probador (se le dio la ropa, se canceló o se quitó con la ×):
   * si era el abierto, se abre el siguiente (el de debajo, o el de encima si
   * era el último).
   */
  const salirDeLaLista = (lista: { personas: { id: number }[]; salir: (id: number) => void }, id: number, a: Aviso | null) => {
    const resto = lista.personas.filter((p) => p.id !== id)
    const donde = lista.personas.findIndex((p) => p.id === id)
    const siguiente = resto[donde] ?? resto[donde - 1]
    lista.salir(id)
    if (a) { setAviso(a); void queryClient.invalidateQueries({ queryKey: CLAVE_MESA }) }
    if (modo.tipo !== 'ficha' || id !== idFicha) return
    if (siguiente) setModo({ tipo: 'ficha', id: siguiente.id })
    else buscar()
  }
  const salirDelProbador = (id: number, a: Aviso | null) => salirDeLaLista(probador, id, a)
  const hecho = (a: Aviso) => {
    setAviso(a)
    buscar()
    void queryClient.invalidateQueries({ queryKey: CLAVE_MESA })
  }

  // El teclado: F2 al buscador, Esc a buscar otra vez, Alt+número cambia de zona.
  const valoresVisibles = visibles.map((z) => z.valor).join(',')
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'F2') { e.preventDefault(); buscar() }
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) buscar()
      if (e.altKey && /^[1-4]$/.test(e.key)) {
        const z = valoresVisibles.split(',')[Number(e.key) - 1] as Zona | undefined
        if (z) { e.preventDefault(); cambiarZona(z) }
      }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [buscar, cambiarZona, valoresVisibles])

  const datos = listado.data
    const total = (datos?.puestos.reduce((s, p) => s + p.total, 0) ?? 0) + (datos?.sinPuesto ?? 0)
  const recogidas = datos?.apuntados.filter((p) => p.estado === 'recogida').length ?? 0
  // Para el cupo del campo de puesto. Al cambiar de salida, el listado de la
  // anterior se queda mientras llega el nuevo: ese no vale.
  const ocupacion = datos && datos.salida === slug ? Object.fromEntries(datos.puestos.map((p) => [p.puesto, p.total])) : null

  if (cargando) {
    return <CircularProgress aria-label="Cargando la mesa" />
  }
  if (!salida) {
    return (
      <>
        <CabeceraSeccion titulo="Mesa de reparto" />
        <AvisoSinSalidas error={errorSalidas} />
      </>
    )
  }

  const avisoHecho = aviso && (
    <Alert
      severity={aviso.tono}
      onClose={() => setAviso(null)}
      action={(aviso.deshacer || aviso.papeletaId) && (
        <Stack direction="row" spacing={0.5}>
          {aviso.papeletaId && <Button color="inherit" size="small" onClick={() => void imprimir(aviso.papeletaId!)}>Imprimir papeleta</Button>}
          {aviso.deshacer && <Button color="inherit" size="small" onClick={() => void deshacer(aviso.deshacer!)}>Deshacer</Button>}
        </Stack>
      )}
      sx={{ mb: 2 }}
    >
      {aviso.texto}
    </Alert>
  )

  // En el listado no hay panel fijo: la tabla va a todo el ancho y la persona
  // se abre en un cajón a la derecha. Su buscador repetía el de la tabla.
  const enListado = zonaVisible === 'listado'
  // La ficha de Túnicas, la más larga, ocupa todo el alto libre y crece con la
  // pantalla (ver ZonaTunicas); las demás, lo que midan.
  const llenaElAlto = zonaVisible === 'tunicas' && modo.tipo === 'ficha' && Boolean(ficha.data)
  const panel = (
    <Paper component="section" aria-label="Atender" sx={enListado
      ? { p: 2.5, boxShadow: 'none', borderRadius: 0, minHeight: '100%' }
      : {
          p: 2, maxHeight: altoLibre ?? undefined, overflowY: 'auto', displayPrint: 'none',
          ...(llenaElAlto && { height: altoLibre ?? undefined, display: 'flex', flexDirection: 'column' }),
        }}>
      {!enListado && avisoHecho}

      {modo.tipo === 'buscar' && !enListado && (
        <Stack spacing={2}>
          <Typography variant="h5" component="h2">
            {zonaVisible === 'inscripcion' ? 'Inscripción' : zonaVisible === 'tunicas' ? (conRopa ? 'Añadir al probador' : 'Confirmar el puesto') : zonaVisible === 'devolucion' ? 'Recibir la ropa' : 'Corregir'}
          </Typography>
          <BuscadorPersonas
            key={`${zonaVisible}-${slug}`}
            id={ID_BUSCADOR}
            autoFocus
            zona={BUSQUEDA_DE[zonaVisible]}
            salida={slug}
            onElegir={(p) => abrir(p.id)}
          />
          {/* Dar de alta es de quien lleva el censo: al resto, el servidor se lo rechaza. */}
          {zonaVisible === 'inscripcion' && llevaElCensoEnMesa(role) && (
            <Button variant="text" startIcon={<PersonAddAltOutlinedIcon />} onClick={() => { setAviso(null); setModo({ tipo: 'alta' }) }} sx={{ alignSelf: 'start', color: colorDeZona }}>
              No es hermano: dar de alta
            </Button>
          )}
        </Stack>
      )}

      {modo.tipo !== 'buscar' && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.75 }}>
          <Tooltip title="Buscar a otra persona (Esc)">
            <IconButton aria-label="Buscar a otra persona" onClick={buscar} size="small"><ArrowBackIcon fontSize="small" /></IconButton>
          </Tooltip>
          <Box sx={{ minWidth: 0 }}>
            {modo.tipo === 'alta' && <Typography variant="h5" component="h2">Dar de alta e inscribir</Typography>}
            {modo.tipo === 'ficha' && ficha.data && (
              <>
                <Typography variant="h6" component="h2" sx={{ overflowWrap: 'anywhere', lineHeight: 1.25 }}>
                  {ficha.data.nombre} {ficha.data.apellidos}
                  <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1, whiteSpace: 'nowrap' }}>
                    {ficha.data.numeroHermano ? `N.º ${ficha.data.numeroHermano} · ` : ''}{fechaCorta(ficha.data.fechaNacimiento)}
                  </Typography>
                </Typography>
              </>
            )}
          </Box>
        </Stack>
      )}

      {modo.tipo === 'alta' && llevaElCensoEnMesa(role) && (
        <AltaEnMesa
          salida={salida}
          onCancelar={buscar}
          // El alta ya apunta y cobra: cobrada, pasa a Túnicas; si el cobro falló, se vuelve a buscar y se cobra desde su ficha.
          onHecha={(alta) => (alta.cobrado ? aTunicas(alta.id, { tono: alta.tono, texto: alta.texto }) : hecho({ tono: alta.tono, texto: alta.texto }))}
        />
      )}

      {modo.tipo === 'ficha' && (
        <OcupacionDePuestos.Provider value={ocupacion}>{
        ficha.isError ? <Alert severity="error">No se ha podido abrir la ficha.</Alert>
          : !ficha.data ? <CircularProgress aria-label="Cargando la ficha" />
            : (() => {
                const f = ficha.data
                const clave = `${zonaVisible}-${f.id}-${f.salida}-${f.solicitud?.id ?? 'sin'}-${f.papeleta?.id ?? 'sin'}-${f.papeleta?.cingulo ?? 'sin'}-${f.situacion}-${f.prendas.map((p) => p.id).join('.')}-${f.cingulosSinDevolver.length}-${f.cuotaDelAnio.emitida}-${f.requisitos.cuotasPendientes.map((c) => c.id).join('.')}-${f.solicitud?.cobrada ?? 'sin'}`
                const comun = { ficha: f, salida, role, onHecho: hecho, onRecargar: () => void ficha.refetch() }
                // La zona dice si ha terminado con la persona: solo entonces sale de la lista; con algo pendiente, se queda.
                if (zonaVisible === 'inscripcion') return <ZonaInscripcion key={clave} {...comun} onHecho={(a, { terminado }) => { if (terminado) enInscripcion.salir(f.id); hecho(a) }} onAviso={setAviso} onAvanzar={aTunicas} />
                if (zonaVisible === 'devolucion') return <ZonaDevolucion key={clave} ficha={f} onHecho={hecho} />
                if (zonaVisible === 'tunicas') {
                  const solicitudId = f.solicitud?.id
                  return (
                    <ZonaTunicas
                      key={clave}
                      {...comun}
                      onHecho={(a) => salirDelProbador(f.id, a)}
                                      borrador={solicitudId ? probador.borrador(f.id, solicitudId) : undefined}
                      onBorrador={(b, sucio) => { if (solicitudId) probador.guardar(f.id, solicitudId, b, sucio) }}
                      repetidos={probador.repetidos(f.id)}
                      onAbrirOtro={abrir}
                    />
                  )
                }
                return f.papeleta || f.solicitud
                  ? <FormularioCorreccion key={clave} {...comun} />
                  : <Alert severity="info">{`No está apuntado ${aArticulo(salida.articulo, salida.nombre)}.`}</Alert>
              })()
        }</OcupacionDePuestos.Provider>
      )}
    </Paper>
  )

  return (
    <>
      <Helmet><title>{`Mesa de reparto | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      {!conectado && (
        <Alert severity="warning" icon={<WifiOffOutlinedIcon />} sx={{ mb: 2, displayPrint: 'none' }}>
          <strong>Sin conexión con el servidor.</strong> Lo que estés apuntando no se pierde, pero no se guardará hasta que vuelva la red. Cuando vuelva, pulsa otra vez: no se cobra dos veces.
        </Alert>
      )}

      {/* Sin franja de título (20-10-2026): zonas, resumen y salida en una sola
          línea, para que la persona que se atiende quepa sin bajar. El título
          sigue ahí para el lector de pantalla. */}
      <Typography component="h1" sx={visuallyHidden}>Mesa de reparto</Typography>
      <Stack direction="row" useFlexGap sx={{ mb: 1.5, gap: 1.5, flexWrap: 'wrap', alignItems: 'center', borderBottom: 2, borderColor: colorDeZona, displayPrint: 'none', containerType: 'inline-size' }}>
        <Tabs
          value={zonaVisible}
          onChange={(_e, v: Zona) => cambiarZona(v)}
          variant="scrollable"
          aria-label="Zona de la mesa"
          slotProps={{ indicator: { sx: { display: 'none' } } }}
          sx={{ flex: '0 1 auto', minWidth: 0, mr: 'auto', minHeight: 44, '& .MuiTab-root': { minHeight: 44, minWidth: 0, py: 1, px: 1, borderRadius: '8px 8px 0 0' } }}
        >
          {visibles.map((z, i) => (
            <Tab
              key={z.valor}
              value={z.valor}
              title={`Alt+${i + 1}`}
              label={(
                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.875 }}>
                  <Box component="span" aria-hidden sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: z.color, boxShadow: '0 0 0 1.5px rgba(255,255,255,0.55)' }} />
                  {z.etiqueta}
                </Box>
              )}
              sx={{ '&.Mui-selected': { bgcolor: z.color, color: '#fff', fontWeight: 700 } }}
            />
          ))}
        </Tabs>
        {/* El resumen, solo si cabe en la misma línea: no merece una línea más.
            Con una sola salida no hay desplegable, y es lo que dice cuál es: siempre. */}
        <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'nowrap', ...(salidas.length > 1 && { display: 'none', '@container (min-width: 1180px)': { display: 'block' } }) }}>
          {salidas.length > 1 ? '' : `${salida.nombre} `}{datos ? `${datos.year} · ${total} ${total === 1 ? 'apuntado' : 'apuntados'}, ${recogidas} ${conRopa ? 'con la ropa' : 'confirmados'}` : ''}
        </Typography>
        <Box sx={{ py: 0.5 }}><SelectorSalida compacto salidas={salidas} valor={slug} onChange={cambiarSalida} /></Box>
      </Stack>

      <Box ref={zonaDeTrabajo} sx={{ containerType: 'inline-size' }}>
          <Box
            sx={{
              display: 'grid', gap: 2, alignItems: 'start',
              gridTemplateColumns: 'minmax(0, 1fr)',
              // La cola al lado desde un portátil pequeño: debajo, obligaba a bajar para verla.
              '@container (min-width: 760px)': {
                gridTemplateColumns: conLateral ? 'minmax(0, 1fr) 380px' : 'minmax(0, 1fr)',
              },
            }}
          >
            {operativa && panel}

            {zonaVisible === 'devolucion' && (
              <ListaSinDevolver filas={pendientesDeDevolver.data} error={pendientesDeDevolver.isError} seleccionado={idFicha} onElegir={abrir} />
            )}
            {zonaVisible === 'inscripcion' && (
              <ProbadorLateral
                titulo="En Inscripción"
                vacio="Nadie todavía. Busca a quien llega y se queda aquí hasta que se acabe con él."
                deLaLista="de Inscripción"
                personas={enInscripcion.personas}
                abierta={modo.tipo === 'ficha' ? idFicha : null}
                alto={altoLibre}
                sinGuardar={() => false}
                resumen={() => ''}
                onAbrir={abrir}
                onAnadir={buscar}
                onQuitar={(id) => salirDeLaLista(enInscripcion, id, null)}
              />
            )}
            {zonaVisible === 'tunicas' && (
              <ProbadorLateral
                titulo={conRopa ? 'En el probador' : 'Por confirmar'}
                vacio="Nadie todavía. Busca a quien llega y se queda aquí hasta que se le dé la ropa."
                deLaLista="del probador"
                personas={probador.personas}
                abierta={modo.tipo === 'ficha' ? idFicha : null}
                alto={altoLibre}
                sinGuardar={probador.sinGuardar}
                resumen={probador.resumen}
                onAbrir={abrir}
                onAnadir={buscar}
                onQuitar={(id) => salirDelProbador(id, null)}
              />
            )}

            {zonaVisible === 'listado' && (
              <>
                <Box component="section" aria-label="Apuntados" sx={{ minWidth: 0 }}>
                  {avisoHecho}
                  <Stack direction="row" spacing={1.5} useFlexGap sx={{ mb: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                    <CampoBusqueda etiqueta="Buscar entre los apuntados" valor={filtro.q} onCambiar={(q) => setFiltro({ ...filtro, q })} sx={{ maxWidth: 360 }} />
                  </Stack>
                  {conRopa && datos && (datos.faltanCingulos > 0 || filtro.faltaCingulo) && (
                    <Button
                      size="small"
                      variant={filtro.faltaCingulo ? 'contained' : 'outlined'}
                      color={filtro.faltaCingulo ? 'warning' : 'inherit'}
                      aria-pressed={filtro.faltaCingulo}
                      onClick={() => setFiltro({ ...filtro, faltaCingulo: !filtro.faltaCingulo })}
                      sx={{ borderRadius: 999, py: 0.25, mb: 1.5 }}
                    >
                      Le falta el cíngulo · {datos.faltanCingulos}
                    </Button>
                  )}
                  {datos && datos.puestos.length > 0 && (
                    <Stack direction="row" spacing={1} useFlexGap sx={{ mb: 1.5, flexWrap: 'wrap' }} role="group" aria-label="Filtrar por puesto">
                      {[{ puesto: '', total }, ...datos.puestos].map((p) => (
                        <Button
                          key={p.puesto || 'todos'}
                          size="small"
                          variant={filtro.puesto === p.puesto ? 'contained' : 'outlined'}
                          color={filtro.puesto === p.puesto ? 'primary' : 'inherit'}
                          aria-pressed={filtro.puesto === p.puesto}
                          onClick={() => setFiltro({ ...filtro, puesto: p.puesto })}
                          sx={{ borderRadius: 999, py: 0.25 }}
                        >
                          {p.puesto || 'Todos'} · {p.total}
                        </Button>
                      ))}
                    </Stack>
                  )}
                  {listado.isError && <Alert severity="error">No se ha podido cargar el listado de apuntados.</Alert>}
                  {!datos && !listado.isError && <CircularProgress aria-label="Cargando los apuntados" />}
                  {datos && <TablaApuntados apuntados={datos.apuntados} salida={salida} seleccionado={idFicha} onElegir={abrir} onImprimir={(id) => void imprimir(id)} />}
                </Box>
                <Drawer anchor="right" open={modo.tipo === 'ficha'} onClose={buscar} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 480 } } } }}>
                  {panel}
                </Drawer>
              </>
            )}
          </Box>
        </Box>
    </>
  )
}
