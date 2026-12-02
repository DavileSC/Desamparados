import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Box, Button, CircularProgress, IconButton, InputAdornment, Popover, TextField, Tooltip, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'

interface Emoji {
  emoji: string
  nombre: string
  /** Lo que se busca: nombre y etiquetas, sin tildes. */
  busqueda: string
  grupo: number
}

/**
 * Los grupos de Unicode, en el orden de los teclados del móvil. El 2
 * (componentes: tonos de piel sueltos) no se ofrece: solo no son nada.
 */
const GRUPOS = [
  { id: 0, nombre: 'Caras y emociones', icono: '😊' },
  { id: 1, nombre: 'Personas', icono: '👋' },
  { id: 3, nombre: 'Animales y naturaleza', icono: '🌹' },
  { id: 4, nombre: 'Comida y bebida', icono: '🍞' },
  { id: 5, nombre: 'Viajes y lugares', icono: '⛪' },
  { id: 6, nombre: 'Actividades', icono: '🎉' },
  { id: 7, nombre: 'Objetos', icono: '🔔' },
  { id: 8, nombre: 'Símbolos', icono: '✝️' },
  { id: 9, nombre: 'Banderas', icono: '🏳️' },
] as const

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Los que se han puesto en este navegador, para tenerlos a mano. Solo una comodidad: si el almacenamiento falla, no pasa nada. */
const CLAVE_RECIENTES = 'cms-emojis-recientes'
const RECIENTES_MAXIMOS = 24

function leerRecientes(): string[] {
  try {
    const lista: unknown = JSON.parse(localStorage.getItem(CLAVE_RECIENTES) ?? '[]')
    return Array.isArray(lista) ? lista.filter((e): e is string => typeof e === 'string').slice(0, RECIENTES_MAXIMOS) : []
  } catch {
    return []
  }
}

function apuntarReciente(emoji: string) {
  try {
    localStorage.setItem(CLAVE_RECIENTES, JSON.stringify([emoji, ...leerRecientes().filter((e) => e !== emoji)].slice(0, RECIENTES_MAXIMOS)))
  } catch {
    // Lleno o bloqueado: los recientes son una ayuda.
  }
}

/**
 * Hasta Unicode 15: los de después (la cara resquebrajándose, de 2025) aún no
 * los pinta Windows y salen como un cuadro vacío. Subirlo cuando los pinte.
 */
const VERSION_MAXIMA = 15

/**
 * Los datos de Unicode en español (nombres y etiquetas de emojibase), unos
 * 780 KB: se piden la primera vez que se abre el selector, no con la ficha.
 */
let cargando: Promise<Emoji[]> | null = null
function cargarEmojis(): Promise<Emoji[]> {
  cargando ??= import('emojibase-data/es/data.json').then(({ default: datos }) =>
    datos
      .filter((e) => e.group !== undefined && e.group !== 2 && e.version <= VERSION_MAXIMA)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((e) => ({ emoji: e.emoji, nombre: e.label, grupo: e.group!, busqueda: sinTildes([e.label, ...(e.tags ?? [])].join(' ')) })),
  ).catch((error: unknown) => {
    // Que un fallo de red no deje el selector roto para siempre: se reintenta al volver a abrirlo.
    cargando = null
    throw error
  })
  return cargando
}

interface Props {
  /** Los emojis del Grupo, que van primero; vacío, no se enseña esa fila. */
  frecuentes: readonly string[]
  onElegir: (emoji: string) => void
  /** El nombre del botón para el lector de pantalla: dice en qué texto se mete. */
  etiqueta?: string
  /** En la barra del editor, que va justa de sitio, el botón es solo la cara. */
  soloIcono?: boolean
}

/**
 * El botón «Emoji» de la barra y su ventanita: todos los de Unicode, con
 * buscador en español («vela», «cruz», «flor») y categorías. Lo elegido se
 * mete donde esté el cursor; eso lo hace quien lo usa, con `onElegir`.
 */
export default function SelectorDeEmojis({ frecuentes, onElegir, etiqueta = 'Poner un emoji', soloIcono = false }: Props) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const buscador = useRef<HTMLInputElement>(null)
  const abierto = ancla !== null
  const [emojis, setEmojis] = useState<Emoji[] | null>(null)
  const [error, setError] = useState(false)
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState<number | 'mano'>(frecuentes.length ? 'mano' : 0)
  const [recientes, setRecientes] = useState<string[]>([])

  useEffect(() => {
    if (!abierto || emojis) return
    let vigente = true
    cargarEmojis().then((lista) => { if (vigente) setEmojis(lista) }).catch(() => { if (vigente) setError(true) })
    return () => { vigente = false }
  }, [abierto, emojis])

  const abrir = (boton: HTMLElement) => {
    setRecientes(leerRecientes())
    setError(false)
    setAncla(boton)
  }
  const cerrar = () => setAncla(null)

  const q = sinTildes(busca.trim())
  const visibles = useMemo(() => {
    if (!emojis) return []
    if (q) return emojis.filter((e) => e.busqueda.includes(q)).slice(0, 160)
    if (grupo === 'mano') return []
    return emojis.filter((e) => e.grupo === grupo)
  }, [emojis, q, grupo])

  const nombreDe = useMemo(() => new Map((emojis ?? []).map((e) => [e.emoji, e.nombre])), [emojis])

  const elegir = (emoji: string) => {
    apuntarReciente(emoji)
    cerrar()
    setBusca('')
    onElegir(emoji)
  }

  return (
    <>
      {soloIcono ? (
        <Tooltip title="Emoji">
          <Button size="small" color="inherit" onClick={(e) => abrir(e.currentTarget)} aria-haspopup="dialog" aria-expanded={abierto} aria-label={etiqueta} sx={{ minWidth: 34, px: 1, fontSize: 17, lineHeight: 1 }}>
            <span aria-hidden="true">☺</span>
          </Button>
        </Tooltip>
      ) : (
        <Button size="small" color="inherit" onClick={(e) => abrir(e.currentTarget)} aria-haspopup="dialog" aria-expanded={abierto} aria-label={etiqueta} startIcon={<span aria-hidden="true">☺</span>}>
          Emoji
        </Button>
      )}
      <Popover
        open={abierto}
        anchorEl={ancla}
        onClose={cerrar}
        // Al buscador en cuanto termina de abrirse: antes, la ventana se queda el foco.
        slotProps={{
          transition: { onEntered: () => buscador.current?.focus() },
          paper: { role: 'dialog', 'aria-label': 'Elegir emoji', sx: { width: 'min(372px, calc(100vw - 32px))', p: 1.5 } },
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
          <TextField
            inputRef={buscador}
            size="small"
            fullWidth
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar: vela, cruz, flor…"
            slotProps={{
              htmlInput: { 'aria-label': 'Buscar emoji' },
              input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
            }}
          />
          <IconButton aria-label="Cerrar" onClick={cerrar}><CloseIcon fontSize="small" /></IconButton>
        </Box>

        <Box role="group" aria-label="Categorías" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.25, mb: 1 }}>
          {(frecuentes.length || recientes.length ? [{ id: 'mano' as const, nombre: 'A mano', icono: '★' }, ...GRUPOS] : GRUPOS).map((g) => {
            const elegido = !q && grupo === g.id
            return (
              <Box
                key={g.id}
                component="button"
                type="button"
                onClick={() => { setGrupo(g.id); setBusca('') }}
                aria-label={g.nombre}
                aria-pressed={elegido}
                title={g.nombre}
                sx={{
                  font: 'inherit', fontSize: 16, width: 36, height: 32, border: 0, borderRadius: 1, cursor: 'pointer', color: 'secondary.main',
                  backgroundColor: elegido ? 'action.selected' : 'transparent', '&:hover': { backgroundColor: 'action.hover' },
                }}
              >
                {g.icono}
              </Box>
            )
          })}
        </Box>

        <Box sx={{ maxHeight: 232, overflowY: 'auto', pr: 0.5 }}>
          {error ? (
            <Typography variant="body2" sx={{ color: 'text.secondary', p: 1 }}>No se han podido cargar los emojis. Ciérralo y vuelve a abrirlo.</Typography>
          ) : !emojis ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress size={24} aria-label="Cargando los emojis" /></Box>
          ) : q ? (
            <>
              <Titulo>{visibles.length ? 'Resultados' : `Nada con «${busca.trim()}»`}</Titulo>
              <Rejilla lista={visibles.map((e) => e.emoji)} nombreDe={nombreDe} onElegir={elegir} />
            </>
          ) : grupo === 'mano' ? (
            <>
              {frecuentes.length > 0 && <><Titulo>Los de siempre</Titulo><Rejilla lista={frecuentes} nombreDe={nombreDe} onElegir={elegir} /></>}
              {recientes.length > 0 && <><Titulo>Usados hace poco</Titulo><Rejilla lista={recientes} nombreDe={nombreDe} onElegir={elegir} /></>}
            </>
          ) : (
            <>
              <Titulo>{GRUPOS.find((g) => g.id === grupo)?.nombre}</Titulo>
              <Rejilla lista={visibles.map((e) => e.emoji)} nombreDe={nombreDe} onElegir={elegir} />
            </>
          )}
        </Box>
      </Popover>
    </>
  )
}

function Rejilla({ lista, nombreDe, onElegir }: { lista: readonly string[]; nombreDe: Map<string, string>; onElegir: (emoji: string) => void }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(38px, 1fr))', gap: 0.25 }}>
      {lista.map((e) => (
        <Box
          key={e}
          component="button"
          type="button"
          onClick={() => onElegir(e)}
          aria-label={nombreDe.get(e) ?? e}
          title={nombreDe.get(e) ?? undefined}
          sx={{
            font: 'inherit', fontSize: 22, lineHeight: 1, width: '100%', aspectRatio: '1', border: 0, borderRadius: 1,
            background: 'transparent', cursor: 'pointer', p: 0,
            '&:hover, &:focus-visible': { backgroundColor: 'action.hover' },
          }}
        >
          {e}
        </Box>
      ))}
    </Box>
  )
}

function Titulo({ children }: { children: ReactNode }) {
  return <Typography variant="caption" component="p" sx={{ color: 'text.secondary', m: '4px 2px' }}>{children}</Typography>
}
