import { useRef, useState, type ReactNode } from 'react'
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, FormControlLabel, List, ListItemButton, ListItemText,
  Paper, Stack, TextField, Typography,
} from '@mui/material'
import { Helmet } from 'react-helmet-async'
import { useBlocker } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import CabeceraSeccion from '../CabeceraSeccion'
import EditorTexto from '../EditorTexto'
import AvisoCambiosSinGuardar from '../ficha/AvisoCambiosSinGuardar'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import FichasDeHashtags from '../redes/FichasDeHashtags'
import SelectorDeEmojis from '../redes/SelectorDeEmojis'
import TextoConHuecos from '../redes/TextoConHuecos'
import { meterEnElCursor } from '../redes/cursor'
import { estiloDeHueco } from '../huecos'
import {
  CLAVE_PLANTILLAS_NOTICIA, actualizarPlantillaNoticia, borrarPlantillaNoticia, crearPlantillaNoticia, plantillasNoticia,
  type DatosDePlantilla, type PlantillaNoticia,
} from '../../../lib/api/plantillasNoticia'
import { CLAVE_LISTAS_DE_REDES, guardarHashtagParaOtrasVeces, guardarListasDeRedes, listasDeRedes, type ListasDeRedes } from '../../../lib/api/redes'
import { limpiarHashtag } from '../../../../../shared/redes.mjs'
import topes from '../../../../../shared/topes-contenido.json'
import { site } from '../../../config/site'

const mensaje = (err: unknown, porDefecto: string) => (err instanceof Error ? err.message : porDefecto)

const NUEVA: DatosDePlantilla = {
  nombre: '', etiqueta: '', uso: '', igActiva: true, xActiva: true,
  webTitulo: '', webExtracto: '', webContenido: '', igTexto: '', igHashtags: [], xTexto: '', xHashtags: [],
}

const datosDe = ({ id: _id, orden: _orden, ...datos }: PlantillaNoticia): DatosDePlantilla => datos

type Eleccion = number | 'nueva'

/**
 * Web → Plantillas de noticias: los puntos de partida que se eligen en cada
 * pestaña de la ficha de la noticia, y las dos listas que la ficha ofrece en
 * fichas (los hashtags y los emojis a mano). Las listas se guardan al
 * momento; la plantilla, con «Guardar la plantilla».
 */
export default function PlantillasNoticiaPage() {
  const { data: plantillas, error } = useQuery({ queryKey: CLAVE_PLANTILLAS_NOTICIA, queryFn: plantillasNoticia })
  return (
    <>
      <Helmet><title>{`Plantillas de noticias | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      {plantillas ? <Gestion plantillas={plantillas} />
        : error ? <Alert severity="error">{mensaje(error, 'No se han podido cargar las plantillas.')}</Alert>
          : <CircularProgress aria-label="Cargando las plantillas" />}
    </>
  )
}

const primeraDe = (lista: readonly PlantillaNoticia[]): Eleccion => lista[0]?.id ?? 'nueva'
const datosDeLaEleccion = (eleccion: Eleccion, lista: readonly PlantillaNoticia[]) =>
  eleccion === 'nueva' ? NUEVA : datosDe(lista.find((p) => p.id === eleccion)!)

/** Al llegar, la primera abierta; sin ninguna, una nueva. */
function Gestion({ plantillas }: { plantillas: PlantillaNoticia[] }) {
  const cliente = useQueryClient()
  const [elegida, setElegida] = useState<Eleccion>(() => primeraDe(plantillas))
  const [form, setForm] = useState<DatosDePlantilla | null>(() => datosDeLaEleccion(primeraDe(plantillas), plantillas))
  const [origen, setOrigen] = useState(() => JSON.stringify(form))
  const [pendiente, setPendiente] = useState<Eleccion | null>(null)
  const [aBorrar, setABorrar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const sucio = form !== null && JSON.stringify(form) !== origen
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => sucio && !guardando && currentLocation.pathname !== nextLocation.pathname)

  const cargar = (eleccion: Eleccion, lista = plantillas) => {
    const datos = datosDeLaEleccion(eleccion, lista)
    setElegida(eleccion)
    setForm(datos)
    setOrigen(JSON.stringify(datos))
    setPendiente(null)
    setError(null)
  }

  const abrir = (eleccion: Eleccion) => {
    if (eleccion === elegida) return
    setAviso(null)
    if (sucio) setPendiente(eleccion)
    else cargar(eleccion)
  }

  // La lista como queda tras guardar o borrar; la ficha de la noticia lee la misma.
  const releer = async () => {
    const lista = await plantillasNoticia()
    cliente.setQueryData(CLAVE_PLANTILLAS_NOTICIA, lista)
    return lista
  }

  const cambiar = <K extends keyof DatosDePlantilla>(clave: K, valor: DatosDePlantilla[K]) =>
    setForm((actual) => (actual ? { ...actual, [clave]: valor } : actual))

  const guardar = async () => {
    if (!form || elegida === null) return
    setGuardando(true); setError(null); setAviso(null)
    try {
      const guardada = elegida === 'nueva' ? await crearPlantillaNoticia(form) : await actualizarPlantillaNoticia(elegida, form)
      const lista = await releer()
      cargar(guardada.id, lista)
      setAviso(`Plantilla «${guardada.nombre}» guardada: ya se puede elegir en la ficha de la noticia.`)
    } catch (err) {
      setError(mensaje(err, 'No se ha podido guardar la plantilla.'))
    } finally {
      setGuardando(false)
    }
  }

  const borrar = async () => {
    if (typeof elegida !== 'number' || !form) return
    setABorrar(false); setGuardando(true); setError(null)
    try {
      await borrarPlantillaNoticia(elegida)
      const lista = await releer()
      cargar(lista[0]?.id ?? 'nueva', lista)
      setAviso(`Plantilla «${form.nombre}» borrada. Las noticias escritas con ella no cambian.`)
    } catch (err) {
      setError(mensaje(err, 'No se ha podido borrar la plantilla.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <CabeceraSeccion titulo="Plantillas de noticias" subtitulo="Lo que trae cada plantilla al elegirla en la ficha de una noticia, y los hashtags y emojis que se ofrecen allí.">
        <Button variant="contained" disabled={!form || !sucio || guardando || !form.nombre.trim()} onClick={() => void guardar()}>
          {guardando ? 'Guardando…' : 'Guardar la plantilla'}
        </Button>
      </CabeceraSeccion>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {aviso && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setAviso(null)}>{aviso}</Alert>}

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '260px minmax(0, 1fr)' }, alignItems: 'start' }}>
        <Stack spacing={2.5}>
          <Paper component="nav" aria-label="Plantillas" sx={{ p: 1 }}>
            <List disablePadding>
              {plantillas.map((p) => (
                <ListItemButton key={p.id} selected={elegida === p.id} onClick={() => abrir(p.id)} sx={{ borderRadius: 1 }}>
                  <ListItemText primary={p.nombre} secondary={destinos(p)} />
                </ListItemButton>
              ))}
              {elegida === 'nueva' && (
                <ListItemButton selected sx={{ borderRadius: 1 }}>
                  <ListItemText primary={form?.nombre.trim() || 'Plantilla nueva'} secondary="Sin guardar" />
                </ListItemButton>
              )}
              <ListItemButton onClick={() => abrir('nueva')} disabled={elegida === 'nueva'} sx={{ borderRadius: 1, color: 'secondary.main', fontWeight: 600 }}>
                + Nueva plantilla
              </ListItemButton>
            </List>
          </Paper>
          <ListasDelGrupo />
        </Stack>

        {form && (
          <FormularioDePlantilla
            key={String(elegida)}
            form={form}
            cambiar={cambiar}
            nueva={elegida === 'nueva'}
            guardando={guardando}
            onBorrar={() => setABorrar(true)}
          />
        )}
      </Box>

      <DialogoConfirmacion
        abierto={pendiente !== null}
        titulo="Hay cambios sin guardar"
        mensaje="Si cambias de plantilla, se pierde lo que has cambiado en esta."
        textoConfirmar="Cambiar sin guardar"
        textoCancelar="Seguir editando"
        peligro
        onConfirmar={() => { if (pendiente !== null) cargar(pendiente) }}
        onCancelar={() => setPendiente(null)}
      />
      <DialogoConfirmacion
        abierto={aBorrar}
        titulo={`¿Borrar la plantilla «${form?.nombre ?? ''}»?`}
        mensaje="Deja de salir en la ficha de la noticia. Las noticias que se escribieron con ella no cambian."
        textoConfirmar="Borrar la plantilla"
        peligro
        onConfirmar={() => void borrar()}
        onCancelar={() => setABorrar(false)}
      />
      <AvisoCambiosSinGuardar bloqueo={bloqueo} deQue="esta plantilla" />
    </>
  )
}

const destinos = (p: Pick<PlantillaNoticia, 'igActiva' | 'xActiva'>) =>
  ['Web', p.igActiva && 'Instagram', p.xActiva && 'X'].filter(Boolean).join(' · ')

function FormularioDePlantilla({ form, cambiar, nueva, guardando, onBorrar }: {
  form: DatosDePlantilla
  cambiar: <K extends keyof DatosDePlantilla>(clave: K, valor: DatosDePlantilla[K]) => void
  nueva: boolean
  guardando: boolean
  onBorrar: () => void
}) {
  const cliente = useQueryClient()
  const { data: listas } = useQuery({ queryKey: CLAVE_LISTAS_DE_REDES, queryFn: listasDeRedes })
  const campoEtiqueta = useRef<HTMLInputElement>(null)
  const campoIg = useRef<HTMLTextAreaElement>(null)
  const campoX = useRef<HTMLTextAreaElement>(null)
  const guardarHashtag = (hashtag: string) => {
    guardarHashtagParaOtrasVeces(hashtag).then((nuevas) => cliente.setQueryData(CLAVE_LISTAS_DE_REDES, nuevas)).catch(() => {})
  }
  const emojis = listas?.emojis ?? []

  return (
    <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
      <Stack spacing={3.5}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
          <TextField
            label="Nombre"
            value={form.nombre}
            onChange={(e) => cambiar('nombre', e.target.value)}
            required
            slotProps={{ htmlInput: { maxLength: 60 } }}
            helperText="Como sale en el desplegable «Plantilla»."
          />
          <TextField
            label="Etiqueta de redes"
            inputRef={campoEtiqueta}
            value={form.etiqueta}
            onChange={(e) => cambiar('etiqueta', e.target.value)}
            placeholder="📆 AGENDA"
            slotProps={{
              htmlInput: { maxLength: 60 },
              input: {
                endAdornment: (
                  <SelectorDeEmojis
                    frecuentes={emojis}
                    etiqueta="Poner un emoji en la etiqueta"
                    onElegir={(e) => meterEnElCursor(campoEtiqueta.current, form.etiqueta, e, (v) => cambiar('etiqueta', v))}
                  />
                ),
              },
            }}
            helperText="Va en la primera línea de Instagram y delante de « | » en X."
          />
          <TextField
            label="Para qué sirve"
            value={form.uso}
            onChange={(e) => cambiar('uso', e.target.value)}
            slotProps={{ htmlInput: { maxLength: 200 } }}
            helperText="Se lee debajo del nombre, en el desplegable."
            sx={{ gridColumn: { sm: '1 / -1' } }}
          />
        </Box>

        <Box component="fieldset" sx={{ border: 0, m: 0, p: 0 }}>
          <Typography component="legend" variant="body2" sx={{ color: 'text.secondary', p: 0, mb: 0.5 }}>Dónde se publica por defecto</Typography>
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <FormControlLabel control={<Checkbox checked disabled />} label="Web" />
            <FormControlLabel control={<Checkbox checked={form.igActiva} onChange={(e) => cambiar('igActiva', e.target.checked)} />} label="Instagram" />
            <FormControlLabel control={<Checkbox checked={form.xActiva} onChange={(e) => cambiar('xActiva', e.target.checked)} />} label="X" />
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Se marcan al elegirla en la pestaña de la noticia, si la cuenta está conectada. En cada noticia se pueden cambiar.
          </Typography>
        </Box>

        <Seccion titulo="Noticia (web)">
          <Stack spacing={2.5}>
            <TextField label="Título" value={form.webTitulo} onChange={(e) => cambiar('webTitulo', e.target.value)} fullWidth slotProps={{ htmlInput: { maxLength: 191 } }} />
            <TextField
              label="Extracto"
              value={form.webExtracto}
              onChange={(e) => cambiar('webExtracto', e.target.value)}
              fullWidth
              multiline
              minRows={2}
              slotProps={{ htmlInput: { maxLength: topes.extractoNoticia } }}
            />
            <EditorTexto valor={form.webContenido} onCambio={(html) => cambiar('webContenido', html)} etiqueta="Texto de la noticia" conHuecos ayuda="Los huecos entre corchetes salen en dorado." />
          </Stack>
        </Seccion>

        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.2fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
          <Seccion titulo="Instagram">
            <Stack spacing={2}>
              <CajaDeTexto
                barra={<SelectorDeEmojis frecuentes={emojis} etiqueta="Poner un emoji en el texto de Instagram" onElegir={(e) => meterEnElCursor(campoIg.current, form.igTexto, e, (v) => cambiar('igTexto', v))} />}
                pie={form.etiqueta.trim() ? `Al usarla, «${form.etiqueta.trim()}» va en la primera línea.` : 'Sin etiqueta, el texto empieza tal cual.'}
              >
                <TextoConHuecos campoRef={campoIg} valor={form.igTexto} onCambio={(v) => cambiar('igTexto', v)} filas={8} etiqueta="Texto de Instagram de la plantilla" />
              </CajaDeTexto>
              <FichasDeHashtags etiqueta="Hashtags" ofrecidos={listas?.hashtags ?? []} puestos={form.igHashtags} onCambio={(l) => cambiar('igHashtags', l)} onGuardarParaOtrasVeces={guardarHashtag} />
            </Stack>
          </Seccion>
          <Seccion titulo="X">
            <Stack spacing={2}>
              <CajaDeTexto
                barra={<SelectorDeEmojis frecuentes={emojis} etiqueta="Poner un emoji en el texto de X" onElegir={(e) => meterEnElCursor(campoX.current, form.xTexto, e, (v) => cambiar('xTexto', v))} />}
                pie={`${form.etiqueta.trim() ? `Delante va «${form.etiqueta.trim()} | ». ` : ''}El enlace a la noticia se añade solo al final.`}
              >
                <TextoConHuecos campoRef={campoX} valor={form.xTexto} onCambio={(v) => cambiar('xTexto', v)} filas={4} etiqueta="Texto de X de la plantilla" />
              </CajaDeTexto>
              <FichasDeHashtags etiqueta="Hashtags en X" ofrecidos={listas?.hashtags ?? []} puestos={form.xHashtags} onCambio={(l) => cambiar('xHashtags', l)} />
            </Stack>
          </Seccion>
        </Box>

        <Box sx={{ p: 2, borderRadius: 2, backgroundColor: 'action.hover' }}>
          <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Cómo se escribe un hueco</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Entre corchetes: <Box component="mark" sx={estiloDeHueco}>[lugar]</Box>. En la noticia sale en dorado hasta que se rellena, y no deja publicar mientras quede alguno.
          </Typography>
        </Box>

        {!nueva && (
          <Box>
            <Button variant="outlined" color="error" disabled={guardando} onClick={onBorrar}>Borrar la plantilla</Button>
          </Box>
        )}
      </Stack>
    </Paper>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Box component="section">
      <Typography component="h2" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'text.secondary', mb: 1.5 }}>{titulo}</Typography>
      {children}
    </Box>
  )
}

function CajaDeTexto({ barra, pie, children }: { barra: ReactNode; pie: string; children: ReactNode }) {
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2.5 }}>
      <Box role="toolbar" sx={{ display: 'flex', alignItems: 'center', px: 1, py: 0.5, borderBottom: 1, borderColor: 'divider' }}>{barra}</Box>
      {children}
      <Typography variant="caption" component="p" sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: 'divider', color: 'text.secondary' }}>{pie}</Typography>
    </Box>
  )
}

/**
 * Los hashtags que la ficha ofrece en fichas y los emojis de su fila rápida.
 * Se guardan al momento: no son de ninguna plantilla.
 */
function ListasDelGrupo() {
  const cliente = useQueryClient()
  const { data: listas } = useQuery({ queryKey: CLAVE_LISTAS_DE_REDES, queryFn: listasDeRedes })
  const [nuevo, setNuevo] = useState('')
  const [error, setError] = useState<string | null>(null)

  const guardar = async (cambio: Partial<ListasDeRedes>) => {
    if (!listas) return
    const antes = listas
    const despues = { ...listas, ...cambio }
    cliente.setQueryData(CLAVE_LISTAS_DE_REDES, despues)
    setError(null)
    try {
      cliente.setQueryData(CLAVE_LISTAS_DE_REDES, await guardarListasDeRedes(despues))
    } catch (err) {
      cliente.setQueryData(CLAVE_LISTAS_DE_REDES, antes)
      setError(mensaje(err, 'No se ha podido guardar.'))
    }
  }

  const anadirHashtag = () => {
    const hashtag = limpiarHashtag(nuevo)
    setNuevo('')
    if (hashtag && listas && !listas.hashtags.some((h) => h.toLowerCase() === hashtag.toLowerCase())) void guardar({ hashtags: [...listas.hashtags, hashtag] })
  }

  if (!listas) return null
  return (
    <>
      <Paper component="section" sx={{ p: 2.25 }} aria-labelledby="hashtags-del-grupo">
        <Typography id="hashtags-del-grupo" component="h2" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'text.secondary', mb: 1.5 }}>
          Hashtags de siempre
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
          {listas.hashtags.map((h) => (
            <Chip key={h} label={h} size="small" onDelete={() => void guardar({ hashtags: listas.hashtags.filter((x) => x !== h) })} />
          ))}
        </Box>
        <TextField
          size="small"
          value={nuevo}
          onChange={(e) => setNuevo(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); anadirHashtag() } }}
          placeholder="+ Añadir hashtag"
          fullWidth
          slotProps={{ htmlInput: { 'aria-label': 'Añadir un hashtag de siempre' } }}
          sx={{ mt: 1.5 }}
        />
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 1 }}>Salen en fichas en la ficha de la noticia. Con Intro se añade.</Typography>
      </Paper>

      <Paper component="section" sx={{ p: 2.25 }} aria-labelledby="emojis-a-mano">
        <Typography id="emojis-a-mano" component="h2" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'text.secondary', mb: 1.5 }}>
          Emojis a mano
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
          {listas.emojis.map((e) => (
            <Chip key={e} label={e} onDelete={() => void guardar({ emojis: listas.emojis.filter((x) => x !== e) })} sx={{ fontSize: 18 }} />
          ))}
          <SelectorDeEmojis
            frecuentes={[]}
            etiqueta="Añadir un emoji a mano"
            onElegir={(e) => { if (!listas.emojis.includes(e)) void guardar({ emojis: [...listas.emojis, e] }) }}
          />
        </Box>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 1 }}>La primera fila del selector de emojis. Los demás, en sus categorías.</Typography>
      </Paper>
      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
    </>
  )
}
