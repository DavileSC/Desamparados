import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Box, Button, CircularProgress, Dialog, Divider, IconButton, Paper, Slider, Snackbar, Stack, Tooltip, Typography, useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import HistoryIcon from '@mui/icons-material/History'
import UndoIcon from '@mui/icons-material/Undo'
import RedoIcon from '@mui/icons-material/Redo'
import CloseIcon from '@mui/icons-material/Close'
import { Helmet } from 'react-helmet-async'
import { useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import topes from '../../../../shared/topes-contenido.json'
import PantallaEdicion from './PantallaEdicion'
import CampoImagen from './CampoImagen'
import CampoTexto from './contenido/CampoTexto'
import SeccionPlegable from './contenido/SeccionPlegable'
import ListaDeBloques, { type AccionDeBloque } from './constructor/ListaDeBloques'
import GaleriaDeBloques, { type Hueco } from './constructor/GaleriaDeBloques'
import { fotosDeLaPagina } from './constructor/ejemplos'
import VistaEnVivo from './constructor/VistaEnVivo'
import { esMensaje, rutaDeLaVentanaDeVistaPrevia, type Mensaje } from './constructor/mensajes'
import { DialogoCopiarBloque, DialogoGuardarSeccion, HistorialDeVersiones } from './constructor/Dialogos'
import { useDeshacer } from './constructor/useDeshacer'
import { conClave, sinClave, type Fila } from './bloques/filas'
import { NOMBRE_BLOQUE, bloqueNuevo, problemaDeBloque, problemaDePresentacion } from './bloques/formularios'
import { libreDe } from '../../components/bloques/presentacion'
import { ENCUADRE_POR_DEFECTO } from '../../components/bloques/cabecera'
import { paginaPublica } from '../../app/cmsNavegacion'
import { ErrorDeApi } from '../../lib/api/cliente'
import { site } from '../../config/site'
import { useContacto } from '../../hooks/useContacto'
import {
  getContenido, guardarContenido, versionActualDePagina, PAGINA_CAMBIADA,
  type Bloque, type CabeceraPagina, type PaginaDeBloques, type SlugContenido,
} from '../../lib/api/contenido'
import { MEGAS_FOTO } from '../../lib/api/subida'

const AVISO_SIN_TITULO = 'La página se ha quedado sin título. Ponle uno antes de guardar.'

/**
 * Traduce `ErrorDeApi.fields` («bloques.2»: motivo) a algo que diga de qué
 * bloque habla, con su posición y su tipo, igual que la comprobación del
 * cliente: es la red de seguridad para lo que el cliente no haya previsto, y
 * el mensaje tiene que ser tan localizable como el suyo.
 */
function mensajeDelServidor(fields: Record<string, string>, filas: Fila[]): string {
  const detalle = Object.entries(fields)
    .map(([campo, texto]) => {
      const bloque = /^bloques\.(\d+)/.exec(campo)
      if (!bloque) return `${campo}: ${texto}`
      const indice = Number(bloque[1])
      const nombre = filas[indice] ? (NOMBRE_BLOQUE[filas[indice].bloque.tipo] ?? filas[indice].bloque.tipo) : null
      return `El bloque ${indice + 1}${nombre ? ` (${nombre})` : ''}: ${texto}`
    })
    .join(' ')
  return `El servidor ha rechazado la página. ${detalle}`
}

/** Las claves de las filas que nombra `ErrorDeApi.fields`, para desplegarlas. */
function clavesDelServidor(fields: Record<string, string>, filas: Fila[]): Set<number> {
  const claves = new Set<number>()
  for (const campo of Object.keys(fields)) {
    const indice = /^bloques\.(\d+)/.exec(campo)?.[1]
    if (indice !== undefined && filas[Number(indice)]) claves.add(filas[Number(indice)].clave)
  }
  return claves
}

/** Qué falla en un bloque antes de mandarlo: su contenido o su presentación. */
const problemaDe = (bloque: Bloque) => problemaDeBloque(bloque) ?? problemaDePresentacion(bloque)

/** Un bloque con cambios aplicados; una presentación `undefined` se quita, no se guarda vacía. */
function conCambios(bloque: Bloque, cambios: Partial<Bloque>): Bloque {
  const nuevo = { ...bloque, ...cambios } as Bloque
  if ('presentacion' in cambios && cambios.presentacion === undefined) delete nuevo.presentacion
  return nuevo
}

/** Una copia del bloque para duplicarlo: sin ancla, que no puede repetirse en la página. */
function copiaDe(bloque: Bloque): Bloque {
  const copia = structuredClone(bloque)
  if (copia.presentacion?.ancla) {
    delete copia.presentacion.ancla
    if (Object.keys(copia.presentacion).length === 0) delete copia.presentacion
  }
  return copia
}

interface Estado { cabecera: CabeceraPagina | null; filas: Fila[] }

/** Cómo se llama un bloque para quien edita: por su título, que lo distingue, o por su tipo. */
const nombreDe = (fila: Fila | undefined) => (fila ? fila.bloque.titulo.trim() || (NOMBRE_BLOQUE[fila.bloque.tipo] ?? fila.bloque.tipo) : null)

/** Entre qué bloques irá uno nuevo en esa posición. */
const huecoDe = (filas: Fila[], posicion: number): Hueco => ({ antes: nombreDe(filas[posicion - 1]), despues: nombreDe(filas[posicion]) })

/**
 * El constructor de una página de la web pública.
 *
 * La cabecera y los bloques, a todo el ancho, que se abren de uno en uno con
 * su contenido y su presentación. La página en vivo va en una ventana aparte
 * («Vista previa»), a su tamaño de verdad y al ancho de un móvil, una tableta o
 * un escritorio; pulsar un bloque allí lo abre aquí. En el móvil, donde una
 * ventana aparte es otra pestaña, la vista se abre a pantalla completa encima.
 *
 * Todo cambio se puede deshacer (Ctrl+Z) y rehacer (Ctrl+Mayús+Z), también
 * quitar un bloque o cargar una versión del historial: por eso ninguna de esas
 * acciones pregunta antes. Nada se publica hasta «Guardar», que deja una
 * versión nueva en el historial.
 */
export default function PaginaAdminPage() {
  const { slug = '' } = useParams()
  const ficha = paginaPublica(slug)
  const ruta = ficha?.ruta ?? '/'
  const queryClient = useQueryClient()
  const contacto = useContacto()
  const tema = useTheme()
  const enVentanaAparte = useMediaQuery(tema.breakpoints.up('md'))
  const { estado, fijar, deshacer, rehacer, reiniciar, puedeDeshacer, puedeRehacer } = useDeshacer<Estado>({ cabecera: null, filas: [] })
  const { cabecera, filas } = estado
  // Las fotos de esta página, para que la vista previa de «Añadir bloque» enseñe las suyas.
  const fotosDeEjemplo = useMemo(() => fotosDeLaPagina({ cabecera, bloques: filas.map((f) => f.bloque) }), [cabecera, filas])
  const documento = useMemo<PaginaDeBloques | null>(() => (cabecera ? { cabecera, bloques: sinClave(filas) } : null), [cabecera, filas])
  const [inicial, setInicial] = useState<PaginaDeBloques | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // El «guardada» va en la barra de arriba, junto a Guardar; los demás avisos, abajo.
  const [guardada, setGuardada] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [clavesInvalidas, setClavesInvalidas] = useState<Set<number>>(new Set())
  const [abierta, setAbierta] = useState<number | null>(null)
  const [insertarEn, setInsertarEn] = useState<number | null>(null)
  const [copiando, setCopiando] = useState<Bloque | null>(null)
  const [seccionDesde, setSeccionDesde] = useState<number | null | undefined>(undefined)
  const [historial, setHistorial] = useState(false)
  const [vistaEnPantalla, setVistaEnPantalla] = useState(false)
  const [quitado, setQuitado] = useState(false)
  const ventana = useRef<Window | null>(null)
  // Desde qué versión se edita: al guardar, la API no pisa lo que otro haya
  // guardado mientras tanto (otro editor, o el cambio de recorrido desde la
  // calle). `undefined` si no se pudo saber: entonces se guarda como antes.
  const [version, setVersion] = useState<number | null | undefined>(undefined)
  const [conflicto, setConflicto] = useState(false)
  const [recargas, setRecargas] = useState(0)

  useEffect(() => {
    // La versión antes que el documento: si alguien guarda entre las dos
    // lecturas, al guardar se avisa de más, nunca se pisa de menos.
    versionActualDePagina(slug as SlugContenido)
      .then((v) => v, () => undefined)
      .then((v) => getContenido<PaginaDeBloques>(slug as SlugContenido).then(({ cabecera: c, bloques }) => {
        setVersion(v)
        reiniciar({ cabecera: c, filas: bloques.map(conClave) })
        setInicial({ cabecera: c, bloques })
      }))
      .catch(() => setError('No se ha podido cargar la página.'))
  }, [slug, reiniciar, recargas])

  /** Trae lo que guardó el otro, sin lo de aquí (es lo que pide el aviso del choque). */
  const recargar = () => {
    setConflicto(false); setError(null); setClavesInvalidas(new Set()); setAbierta(null)
    setRecargas((n) => n + 1)
  }

  // Ctrl+Z y Ctrl+Mayús+Z (o Ctrl+Y). Dentro del editor de texto con formato
  // no: tiene su propio deshacer, el de lo que se está escribiendo ahí.
  useEffect(() => {
    const teclas = (evento: KeyboardEvent) => {
      if (!(evento.ctrlKey || evento.metaKey)) return
      if ((evento.target as HTMLElement | null)?.isContentEditable) return
      const tecla = evento.key.toLowerCase()
      if (tecla === 'z' && !evento.shiftKey) { evento.preventDefault(); deshacer() }
      else if ((tecla === 'z' && evento.shiftKey) || tecla === 'y') { evento.preventDefault(); rehacer() }
    }
    window.addEventListener('keydown', teclas)
    return () => window.removeEventListener('keydown', teclas)
  }, [deshacer, rehacer])

  const cambiarCabecera = (cambios: Partial<CabeceraPagina>, grupo: string) =>
    fijar((e) => ({ ...e, cabecera: e.cabecera ? { ...e.cabecera, ...cambios } : e.cabecera }), `cabecera-${grupo}`)

  const cambiarBloque = (clave: number, cambios: Partial<Bloque>, grupo?: string) =>
    fijar((e) => ({ ...e, filas: e.filas.map((f) => (f.clave === clave ? { ...f, bloque: conCambios(f.bloque, cambios) } : f)) }), grupo)

  const insertar = (nuevas: Fila[], posicion: number) => {
    fijar((e) => ({ ...e, filas: [...e.filas.slice(0, posicion), ...nuevas, ...e.filas.slice(posicion)] }))
    setAbierta(nuevas[0]?.clave ?? null)
    setInsertarEn(null)
  }

  const alAccion = (accion: AccionDeBloque, clave: number) => {
    const indice = filas.findIndex((f) => f.clave === clave)
    const fila = filas[indice]
    if (!fila) return
    if (accion === 'duplicar') insertar([conClave(copiaDe(fila.bloque))], indice + 1)
    if (accion === 'ocultar') {
      const { oculto: _fuera, ...resto } = fila.bloque.presentacion ?? {}
      const presentacion = fila.bloque.presentacion?.oculto ? resto : { ...resto, oculto: true }
      cambiarBloque(clave, { presentacion: Object.keys(presentacion).length > 0 ? presentacion : undefined })
    }
    if (accion === 'copiar') setCopiando(fila.bloque)
    if (accion === 'seccion') setSeccionDesde(indice)
    if (accion === 'quitar') {
      fijar((e) => ({ ...e, filas: e.filas.filter((f) => f.clave !== clave) }))
      setQuitado(true)
    }
  }

  // Pulsar un bloque en la vista en vivo lo abre aquí y lo trae a la vista.
  const alPulsarEnLaVista = useCallback((indice: number) => {
    const fila = filas[indice]
    if (!fila) return
    setAbierta(fila.clave)
    requestAnimationFrame(() => document.querySelector(`[data-fila-bloque="${indice}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }))
  }, [filas])

  const indiceAbierto = filas.findIndex((f) => f.clave === abierta)
  const seleccionado = indiceAbierto === -1 ? null : indiceAbierto

  /** Manda a la ventana de vista previa lo que se está escribiendo, si está abierta. */
  const enviarALaVentana = useCallback(() => {
    const destino = ventana.current
    if (!destino || destino.closed || !documento) return
    const mensaje: Mensaje = { tipo: 'desamparados:borrador', documento, seleccionado }
    destino.postMessage(mensaje, window.location.origin)
  }, [documento, seleccionado])

  useEffect(() => { enviarALaVentana() }, [enviarALaVentana])

  // Lo que dice la ventana: que está lista (también tras recargarla) o que se ha pulsado un bloque.
  useEffect(() => {
    const oir = (evento: MessageEvent) => {
      if (evento.origin !== window.location.origin || !ventana.current || evento.source !== ventana.current || !esMensaje(evento.data)) return
      if (evento.data.tipo === 'desamparados:lista') enviarALaVentana()
      if (evento.data.tipo === 'desamparados:pulsado') alPulsarEnLaVista(evento.data.indice)
    }
    window.addEventListener('message', oir)
    return () => window.removeEventListener('message', oir)
  }, [enviarALaVentana, alPulsarEnLaVista])

  // Al salir del constructor, la ventana se queda sin quien le hable: se cierra con él.
  useEffect(() => () => { ventana.current?.close() }, [slug])

  const abrirVistaPrevia = () => {
    if (!enVentanaAparte) { setVistaEnPantalla(true); return }
    // Con nombre por página: pulsar otra vez trae la misma ventana en vez de abrir otra.
    const nueva = window.open(rutaDeLaVentanaDeVistaPrevia(slug), `vista-previa-${slug}`)
    if (!nueva) { setAviso('El navegador no ha dejado abrir la ventana de vista previa. Permite las ventanas emergentes de esta web.'); return }
    ventana.current = nueva
    nueva.focus()
  }

  /** `encima`: guardar aunque otro haya guardado mientras tanto (lo elige quien edita tras el aviso). */
  const guardar = async (encima = false) => {
    if (!cabecera) return
    if (cabecera.titulo.trim() === '') { setError(AVISO_SIN_TITULO); return }

    const invalida = filas
      .map((fila, indice) => ({ fila, indice, motivo: problemaDe(fila.bloque) }))
      .find((f) => f.motivo !== null)
    if (invalida) {
      setClavesInvalidas(new Set([invalida.fila.clave]))
      setAbierta(invalida.fila.clave)
      const nombre = NOMBRE_BLOQUE[invalida.fila.bloque.tipo] ?? invalida.fila.bloque.tipo
      setError(`El bloque ${invalida.indice + 1} (${nombre}) ${invalida.motivo}.`)
      return
    }
    // Un enlace a `#ancla` solo puede bajar a un bloque.
    const vistas = new Map<string, number>()
    for (const [indice, { bloque, clave }] of filas.entries()) {
      const ancla = libreDe(bloque, 'ancla')
      if (!ancla) continue
      if (vistas.has(ancla)) {
        setClavesInvalidas(new Set([clave])); setAbierta(clave)
        setError(`El bloque ${indice + 1} repite el ancla «${ancla}» del bloque ${(vistas.get(ancla) ?? 0) + 1}. Cámbiala o quítala.`)
        return
      }
      vistas.set(ancla, indice)
    }

    const datos: PaginaDeBloques = { cabecera, bloques: sinClave(filas) }
    if (JSON.stringify(datos) === JSON.stringify(inicial)) return
    setGuardando(true); setError(null); setConflicto(false); setClavesInvalidas(new Set()); setGuardada(false)
    try {
      const { version: nueva } = await guardarContenido(slug as SlugContenido, datos, encima ? undefined : version)
      setVersion(nueva ?? undefined)
      setInicial(datos)
      // Lo guardado es el nuevo punto de partida: deshacer no vuelve a antes de guardar.
      reiniciar({ cabecera, filas })
      setGuardada(true)
      void queryClient.invalidateQueries({ queryKey: ['contenido', slug] })
    } catch (e: unknown) {
      if (e instanceof ErrorDeApi && e.status === 409 && (e.payload as { codigo?: string } | undefined)?.codigo === PAGINA_CAMBIADA) {
        setConflicto(true)
        setError(e.message)
      } else if (e instanceof ErrorDeApi && Object.keys(e.fields).length > 0) {
        setError(mensajeDelServidor(e.fields, filas))
        const claves = clavesDelServidor(e.fields, filas)
        setClavesInvalidas(claves)
        const primera = [...claves][0]
        if (primera !== undefined) setAbierta(primera)
      } else {
        setError(e instanceof Error ? e.message : 'No se ha podido guardar la página.')
      }
    } finally { setGuardando(false) }
  }

  /** Vuelve a lo guardado sin salir de la pantalla, como en la portada. */
  const descartar = () => {
    if (!inicial) return
    reiniciar({ cabecera: inicial.cabecera, filas: inicial.bloques.map(conClave) })
    setError(null)
    setClavesInvalidas(new Set())
    setAbierta(null)
  }

  const sucio = JSON.stringify(documento) !== JSON.stringify(inicial)
  if (error && !cabecera) return <Alert severity="error">{error}</Alert>
  if (!cabecera || !documento) return <CircularProgress aria-label="Cargando la página" />

  return (
    <>
      <Helmet><title>{`${cabecera.titulo} | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <PantallaEdicion
        titulo={cabecera.titulo || 'Página'}
        nombre={ficha ? `Página «${ficha.nombre}»` : 'Página de la web pública'}
        sucio={sucio}
        guardando={guardando}
        volverA="/cms/paginas"
        onGuardar={() => guardar()}
        onDescartar={descartar}
        barraFina={{ volverRotulo: 'Páginas' }}
        // El choque con otro que guardó lleva botones: ese sigue en su recuadro, debajo.
        aviso={error && !conflicto ? { tipo: 'error', texto: error } : guardada && !sucio ? { tipo: 'exito', texto: 'Página guardada y publicada. Queda una versión nueva en el historial.' } : null}
        extra={(
          <>
            <Tooltip title="Deshacer (Ctrl+Z)"><span>
              <IconButton aria-label="Deshacer" disabled={!puedeDeshacer} onClick={deshacer}><UndoIcon /></IconButton>
            </span></Tooltip>
            <Tooltip title="Rehacer (Ctrl+Mayús+Z)"><span>
              <IconButton aria-label="Rehacer" disabled={!puedeRehacer} onClick={rehacer}><RedoIcon /></IconButton>
            </span></Tooltip>
            <Divider orientation="vertical" flexItem sx={{ mx: 0.75, my: 1 }} />
            <Button startIcon={<HistoryIcon />} onClick={() => setHistorial(true)}>Historial</Button>
            {/* Lo publicado, no lo que se está escribiendo: por eso en otra pestaña y dicho así. */}
            <Tooltip title="Abrir la publicada">
              <IconButton component="a" href={ruta} target="_blank" rel="noopener noreferrer" aria-label="Abrir la publicada"><OpenInNewIcon /></IconButton>
            </Tooltip>
            <Button variant="outlined" startIcon={<VisibilityOutlinedIcon />} onClick={abrirVistaPrevia}>Vista previa</Button>
          </>
        )}
      >
        {error && conflicto && (
          <Alert
            severity="error"
            sx={{ mb: 3 }}
            action={(
              <Stack direction="row" spacing={1}>
                <Button color="inherit" size="small" onClick={recargar}>Recargar</Button>
                <Button color="inherit" size="small" onClick={() => void guardar(true)}>Guardar encima</Button>
              </Stack>
            )}
          >
            {error}
          </Alert>
        )}
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          {/* La cabecera va aparte y sin botón de quitar: está siempre. */}
          <Paper variant="outlined" sx={{ p: { xs: 1, sm: 2 } }}>
            <SeccionPlegable titulo="Cabecera de la página" abiertaPorDefecto>
              <CampoTexto etiqueta="Título" valor={cabecera.titulo}
                onCambio={(titulo) => cambiarCabecera({ titulo }, 'titulo')}
                ayuda="Encabezado grande de la página, arriba del todo." maxLength={topes.titulo} />
              <CampoTexto etiqueta="Subtítulo" valor={cabecera.subtitulo}
                onCambio={(subtitulo) => cambiarCabecera({ subtitulo }, 'subtitulo')}
                ayuda="Frase bajo el título." maxLength={topes.descripcion} />
              <CampoImagen valor={cabecera.foto} onCambio={(foto) => cambiarCabecera({ foto }, 'foto')}
                etiqueta="Foto de cabecera"
                ayuda={`JPG, PNG o WebP de hasta ${MEGAS_FOTO} MB, apaisada y de al menos 1600 px de ancho. Ocupa todo el ancho arriba de la página, con el título encima de su parte de abajo. Sin foto, la banda queda en granate oscuro.`} apaisada />
              {cabecera.foto !== '' && (
                <Box sx={{ px: 1 }}>
                  <Typography id="encuadre-cabecera" variant="body2" gutterBottom>Encuadre</Typography>
                  {/* Sangrado: los rótulos de los extremos van centrados en ellos y se salían de la tarjeta. */}
                  <Box sx={{ px: 3 }}>
                    <Slider
                      aria-labelledby="encuadre-cabecera"
                      value={cabecera.encuadre ?? ENCUADRE_POR_DEFECTO}
                      onChange={(_, valor) => cambiarCabecera({ encuadre: valor as number }, 'encuadre')}
                      min={0} max={100} step={5}
                      marks={[{ value: 0, label: 'Arriba' }, { value: 50, label: 'Centro' }, { value: 100, label: 'Abajo' }]}
                      getAriaValueText={(v) => `${v} %`}
                    />
                  </Box>
                  {/* En bloque: suelta, la ayuda tomaba el interlineado del texto grande de alrededor. */}
                  <Typography variant="caption" component="p" color="text.secondary">
                    La banda recorta la foto: apaisada en el ordenador y vertical en el móvil. Elige qué parte se queda a la vista; en la vista en vivo se ve al momento.
                  </Typography>
                </Box>
              )}
              <CampoTexto etiqueta="Descripción de la foto" valor={cabecera.fotoAlt}
                onCambio={(fotoAlt) => cambiarCabecera({ fotoAlt }, 'fotoAlt')}
                ayuda="Qué se ve en la foto, para quien no la ve: la leen los lectores de pantalla. Sin ella, la foto se trata como adorno." maxLength={topes.descripcion} />
              {slug === 'historia' && (
                <Typography variant="body2" color="text.secondary">
                  En Historia, los bloques de cronología van en una franja oscura y el primero forma el
                  índice de momentos, a la derecha del título; un bloque de llamada es el cierre: su texto
                  es la línea pequeña, su título la frase grande y su botón el enlace con flecha.
                </Typography>
              )}
            </SeccionPlegable>
          </Paper>

          <Typography variant="h6" component="h2">Bloques ({filas.length})</Typography>
          <ListaDeBloques
            filas={filas}
            abierta={abierta}
            onAbrir={setAbierta}
            onCambiarBloque={cambiarBloque}
            onReordenar={(nuevas) => fijar((e) => ({ ...e, filas: nuevas }))}
            onInsertar={setInsertarEn}
            onAccion={alAccion}
            clavesInvalidas={clavesInvalidas}
            ruta={ruta}
          />
        </Stack>
      </PantallaEdicion>

      <GaleriaDeBloques
        abierta={insertarEn !== null}
        hueco={huecoDe(filas, insertarEn ?? filas.length)}
        fotos={fotosDeEjemplo}
        onElegir={(tipo) => insertar([conClave(bloqueNuevo(tipo, contacto))], insertarEn ?? filas.length)}
        onElegirSeccion={(bloques) => insertar(bloques.map((b) => conClave(structuredClone(b))), insertarEn ?? filas.length)}
        onCerrar={() => setInsertarEn(null)}
      />
      <DialogoCopiarBloque bloque={copiando} slugActual={slug} onCerrar={() => setCopiando(null)} />
      <DialogoGuardarSeccion abierto={seccionDesde !== undefined} bloques={documento.bloques} marcadoDeInicio={seccionDesde ?? null} onCerrar={() => setSeccionDesde(undefined)} />
      <HistorialDeVersiones
        abierto={historial}
        slug={slug as SlugContenido}
        onCerrar={() => setHistorial(false)}
        onCargar={(cargado, version) => {
          fijar({ cabecera: cargado.cabecera, filas: cargado.bloques.map(conClave) })
          setAbierta(null)
          setHistorial(false)
          setAviso(`Cargada la versión del ${new Date(version.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Revísala y guarda para publicarla, o deshaz.`)
        }}
      />
      <Dialog open={vistaEnPantalla && !enVentanaAparte} onClose={() => setVistaEnPantalla(false)} fullScreen aria-label="Vista en vivo">
        <Box sx={{ p: 2 }}>
          <Stack direction="row" sx={{ justifyContent: 'flex-end', mb: 1 }}>
            <IconButton aria-label="Cerrar la vista en vivo" onClick={() => setVistaEnPantalla(false)}><CloseIcon /></IconButton>
          </Stack>
          <VistaEnVivo slug={slug} documento={documento} seleccionado={seleccionado} onSeleccionar={alPulsarEnLaVista} alto="calc(100vh - 150px)" />
        </Box>
      </Dialog>

      <Snackbar open={quitado} autoHideDuration={6000} onClose={() => setQuitado(false)} message="Bloque quitado"
        action={<Button color="inherit" size="small" onClick={() => { deshacer(); setQuitado(false) }}>Deshacer</Button>} />
      <Snackbar open={aviso !== null} autoHideDuration={7000} onClose={() => setAviso(null)} message={aviso} />
    </>
  )
}
