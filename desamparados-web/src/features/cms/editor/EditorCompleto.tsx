import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useEditor, useEditorState, EditorContent, type Editor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import { NodeSelection, TextSelection, type EditorState } from '@tiptap/pm/state'
import {
  Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormHelperText,
  IconButton, Menu, MenuItem, Paper, Popper, Stack, TextField, ToggleButton, Tooltip, Typography,
} from '@mui/material'
import FormatBoldIcon from '@mui/icons-material/FormatBold'
import FormatItalicIcon from '@mui/icons-material/FormatItalic'
import FormatUnderlinedIcon from '@mui/icons-material/FormatUnderlined'
import StrikethroughSIcon from '@mui/icons-material/StrikethroughS'
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted'
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered'
import FormatQuoteIcon from '@mui/icons-material/FormatQuote'
import LinkIcon from '@mui/icons-material/Link'
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import OndemandVideoOutlinedIcon from '@mui/icons-material/OndemandVideoOutlined'
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined'
import HorizontalRuleIcon from '@mui/icons-material/HorizontalRule'
import FormatClearIcon from '@mui/icons-material/FormatClear'
import SearchIcon from '@mui/icons-material/Search'
import FullscreenIcon from '@mui/icons-material/Fullscreen'
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit'
import UndoIcon from '@mui/icons-material/Undo'
import RedoIcon from '@mui/icons-material/Redo'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import CloseIcon from '@mui/icons-material/Close'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import { estaVacio } from './vacio'
import { MarcarHuecos, estiloDeHueco } from '../huecos'
import SelectorDeEmojis from '../redes/SelectorDeEmojis'
import { MARCA, alfa } from '../../../theme/marca'
import { FotoConPie, VideoEnNoticia } from './nodos'
import { BuscarYReemplazar, CLAVE_BUSQUEDA, coincidencias, estadoDeBusqueda } from './buscar'
import { pegarLimpio } from './pegarLimpio'
import { DialogoFoto, DialogoVideo } from './Dialogos'
import type { PropsDelEditor } from '../EditorTexto'

/** Palabras para el pie: letras o cifras, con «d'Ors» o «Lunes-Santo» contando como una. */
const PALABRA = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu
/** Desde qué ancho del editor se pone el índice al lado: 200 px de índice y una línea de texto que se lea bien. */
const CABE_EL_INDICE = '@container (min-width: 880px)'
/** Lectura tranquila en pantalla, en español. */
const PALABRAS_POR_MINUTO = 200

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const cuenta = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`

type IdDeOpcion = 'titulo' | 'subtitulo' | 'lista' | 'numerada' | 'cita' | 'foto' | 'video' | 'tabla' | 'separador'

/** Lo que ofrece el menú «/», en el orden de la maqueta. `busca` añade palabras por las que encontrarlo. */
const OPCIONES: { id: IdDeOpcion; nombre: string; ayuda?: string; atajo?: string; icono: string; busca?: string }[] = [
  { id: 'titulo', nombre: 'Título', ayuda: 'Para partir el texto en apartados', atajo: '##', icono: 'T' },
  { id: 'subtitulo', nombre: 'Subtítulo', ayuda: 'Un apartado dentro de otro', atajo: '###', icono: 't' },
  { id: 'lista', nombre: 'Lista', atajo: '-', icono: '•' },
  { id: 'numerada', nombre: 'Lista numerada', atajo: '1.', icono: '1.' },
  { id: 'cita', nombre: 'Cita', atajo: '>', icono: '❝' },
  { id: 'foto', nombre: 'Foto con pie', icono: '▣', busca: 'imagen' },
  { id: 'video', nombre: 'Vídeo', ayuda: 'Un enlace de YouTube o Vimeo, o uno corto subido', icono: '▶', busca: 'youtube vimeo' },
  { id: 'tabla', nombre: 'Tabla', ayuda: 'Horarios, precios, turnos', icono: '▦' },
  { id: 'separador', nombre: 'Separador', atajo: '---', icono: '—', busca: 'linea' },
]

interface Titulo { pos: number; nivel: number; texto: string }
interface ConsultaDeBarra { desde: number; hasta: number; texto: string }

/**
 * Lo escrito tras una «/» al principio del párrafo o después de un espacio,
 * con el cursor justo detrás: «/tab» busca «tab». Lo demás no abre el menú: una
 * fecha «1/12» o una dirección no deben desplegar nada.
 */
function consultaDeBarra(estado: EditorState): ConsultaDeBarra | null {
  const { selection } = estado
  if (!selection.empty) return null
  const { $from } = selection
  if ($from.parent.type.name !== 'paragraph') return null
  const antes = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼')
  const encontrada = /(?:^|\s)\/([\p{L}]{0,20})$/u.exec(antes)
  if (!encontrada) return null
  return { desde: $from.pos - encontrada[1].length - 1, hasta: $from.pos, texto: encontrada[1] }
}

/** Todo lo que la barra, el índice y el pie necesitan saber del documento, leído en una pasada. */
function leerEstado(editor: Editor) {
  const { state } = editor
  const titulos: Titulo[] = []
  let fotos = 0
  let videos = 0
  state.doc.descendants((nodo, pos) => {
    if (nodo.type.name === 'heading') {
      titulos.push({ pos, nivel: nodo.attrs.level as number, texto: nodo.textContent })
      return false
    }
    if (nodo.type.name === 'fotoConPie' || nodo.type.name === 'image') fotos++
    if (nodo.type.name === 'videoEnNoticia') videos++
    return true
  })
  const busqueda = estadoDeBusqueda(state)
  const total = coincidencias(state.doc, busqueda.termino).length
  return {
    negrita: editor.isActive('bold'),
    cursiva: editor.isActive('italic'),
    subrayado: editor.isActive('underline'),
    tachado: editor.isActive('strike'),
    enlace: editor.isActive('link'),
    lista: editor.isActive('bulletList'),
    numerada: editor.isActive('orderedList'),
    cita: editor.isActive('blockquote'),
    bloque: editor.isActive('heading', { level: 2 }) ? 'Título' : editor.isActive('heading', { level: 3 }) ? 'Subtítulo' : 'Párrafo',
    enTabla: editor.isActive('table'),
    puedeDeshacer: editor.can().undo(),
    puedeRehacer: editor.can().redo(),
    titulos,
    fotos,
    videos,
    palabras: state.doc.textBetween(0, state.doc.content.size, ' ', ' ').match(PALABRA)?.length ?? 0,
    barra: consultaDeBarra(state),
    busqueda: { termino: busqueda.termino, actual: total ? busqueda.actual % total : 0, total },
  }
}

function haceCuanto(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return 'hace unos segundos'
  const min = Math.floor(s / 60)
  return min < 60 ? `hace ${min} min` : 'hace más de una hora'
}

/**
 * El editor de la noticia, «lo más profesional posible» sin salirse de lo que
 * la web sabe pintar: títulos (H2 y H3; el H1 es el de la noticia), negrita,
 * cursiva, subrayado, tachado, listas, citas, enlaces, fotos con pie, vídeos,
 * tablas y separadores. Nada de colores, letras, tamaños ni alineación: el
 * saneado quita `style` y `class`, y la web pone todas las noticias iguales.
 *
 * Lo que da además: menú al seleccionar, menú «/» para insertar, atajos de
 * Markdown («## », «- », «> », «---», de StarterKit), pegado limpio desde Word,
 * buscar y reemplazar (Ctrl+F), pantalla completa, índice de los títulos,
 * ortografía del navegador en español y, al pie, las cuentas y la copia
 * automática que hace la ficha en la pestaña (`useFichaCms`).
 */
export default function EditorCompleto({
  valor,
  onCambio,
  etiqueta = 'Contenido',
  ayuda = 'Escribe con normalidad. «/» abre el menú para insertar; «## », «- » o «> » al empezar una línea hacen un título, una lista o una cita. Lo pegado de Word o de un correo se limpia solo.',
  conHuecos = false,
  emojisFrecuentes = [],
}: PropsDelEditor) {
  const idAyuda = useId()
  const ultimoEmitido = useRef(valor)
  const teclas = useRef<(evento: KeyboardEvent) => boolean>(() => false)
  const [pantallaCompleta, setPantallaCompleta] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [reemplazo, setReemplazo] = useState('')
  const [dialogo, setDialogo] = useState<'foto' | 'video' | 'enlace' | null>(null)
  const [urlEnlace, setUrlEnlace] = useState('')
  const [menuBloque, setMenuBloque] = useState<HTMLElement | null>(null)
  // La opción marcada del menú «/», con lo escrito para el que vale: al cambiarlo, vuelve a la primera.
  const [elegida, setElegida] = useState({ texto: '', indice: 0 })
  const [barraCerradaEn, setBarraCerradaEn] = useState<number | null>(null)
  const [ultimoCambio, setUltimoCambio] = useState<number | null>(null)
  const [ahora, setAhora] = useState(() => Date.now())

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } },
      }),
      // Las fotos sueltas de las noticias de antes del pie: se siguen leyendo.
      Image.configure({ HTMLAttributes: {} }),
      FotoConPie,
      VideoEnNoticia,
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      BuscarYReemplazar,
      Placeholder.configure({ placeholder: 'Escribe aquí, o «/» para meter un título, una foto, un vídeo o una tabla…' }),
      ...(conHuecos ? [MarcarHuecos] : []),
    ],
    content: valor,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-label': etiqueta,
        'aria-multiline': 'true',
        'aria-describedby': idAyuda,
        spellcheck: 'true',
        lang: 'es',
      },
      transformPastedHTML: pegarLimpio,
      handleKeyDown: (_vista, evento) => teclas.current(evento),
    },
    onUpdate: ({ editor: actual }) => {
      // Vacío es vacío: el «<p></p>» que conserva ProseMirror se colaría por
      // contenido en las validaciones del servidor.
      const html = estaVacio(actual) ? '' : actual.getHTML()
      ultimoEmitido.current = html
      onCambio(html)
      const t = Date.now()
      setUltimoCambio(t)
      setAhora(t)
    },
  })

  // El contenido que llega de fuera (la noticia recién cargada), frente al que
  // acaba de emitir el editor: ver el mismo efecto en `EditorTexto.tsx`, que
  // explica por qué sin esto se perdían letras al escribir.
  useEffect(() => {
    if (!editor || editor.isFocused) return
    if (valor === ultimoEmitido.current || valor === editor.getHTML()) return
    ultimoEmitido.current = valor
    editor.commands.setContent(valor, { emitUpdate: false })
  }, [editor, valor])

  const estado = useEditorState({ editor, selector: ({ editor: e }) => (e ? leerEstado(e) : null) })

  // El «hace unos segundos» del pie se pone al día solo.
  useEffect(() => {
    if (ultimoCambio === null) return
    const reloj = setInterval(() => setAhora(Date.now()), 15000)
    return () => clearInterval(reloj)
  }, [ultimoCambio])

  // En pantalla completa la página de debajo no se desplaza.
  useEffect(() => {
    if (!pantallaCompleta) return
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = antes }
  }, [pantallaCompleta])

  const barra = estado?.barra && estado.barra.desde !== barraCerradaEn ? estado.barra : null
  const filtro = sinTildes(barra?.texto ?? '')
  const opciones = OPCIONES.filter((o) => (o.id !== 'tabla' || !estado?.enTabla) && sinTildes(`${o.nombre} ${o.ayuda ?? ''} ${o.busca ?? ''}`).includes(filtro))
  const menuBarra = barra !== null && opciones.length > 0
  const textoDeBarra = barra?.texto ?? ''
  const indiceElegido = elegida.texto === textoDeBarra ? Math.min(elegida.indice, Math.max(0, opciones.length - 1)) : 0
  const marcar = (indice: number) => setElegida({ texto: textoDeBarra, indice })

  const hacer = (id: IdDeOpcion) => {
    if (!editor) return
    const cadena = editor.chain().focus()
    switch (id) {
      case 'titulo': cadena.setNode('heading', { level: 2 }).run(); break
      case 'subtitulo': cadena.setNode('heading', { level: 3 }).run(); break
      case 'lista': cadena.toggleBulletList().run(); break
      case 'numerada': cadena.toggleOrderedList().run(); break
      case 'cita': cadena.toggleBlockquote().run(); break
      case 'tabla': cadena.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run(); break
      case 'separador': cadena.setHorizontalRule().run(); break
      case 'foto': setDialogo('foto'); break
      case 'video': setDialogo('video'); break
    }
  }

  const elegirDeLaBarra = (id: IdDeOpcion) => {
    if (editor && barra) editor.chain().focus().deleteRange({ from: barra.desde, to: barra.hasta }).run()
    hacer(id)
  }

  const fijarBusqueda = (cambios: { termino?: string; actual?: number }, ir = false) => {
    if (!editor) return
    const { state, view } = editor
    const tr = state.tr.setMeta(CLAVE_BUSQUEDA, cambios)
    const termino = cambios.termino ?? estadoDeBusqueda(state).termino
    const lista = coincidencias(state.doc, termino)
    if (ir && lista.length > 0) {
      const c = lista[(cambios.actual ?? 0) % lista.length]
      tr.setSelection(TextSelection.create(state.doc, c.desde, c.hasta)).scrollIntoView()
    }
    view.dispatch(tr)
  }

  const abrirBusqueda = () => {
    setBuscando(true)
    // Lo seleccionado es lo que se quiere buscar, como en Word.
    if (editor && !editor.state.selection.empty) {
      const { from, to } = editor.state.selection
      fijarBusqueda({ termino: editor.state.doc.textBetween(from, to, ' ').slice(0, 80), actual: 0 })
    }
  }

  const cerrarBusqueda = () => {
    fijarBusqueda({ termino: '', actual: 0 })
    setBuscando(false)
    editor?.commands.focus()
  }

  const moverBusqueda = (paso: number) => {
    if (!estado || estado.busqueda.total === 0) return
    const total = estado.busqueda.total
    fijarBusqueda({ actual: (estado.busqueda.actual + paso + total) % total }, true)
  }

  const reemplazar = (todas: boolean) => {
    if (!editor || !estado) return
    const lista = coincidencias(editor.state.doc, estado.busqueda.termino)
    if (lista.length === 0) return
    const elegidas = todas ? lista : [lista[estado.busqueda.actual]]
    const tr = editor.state.tr
    // Desde el final: así las posiciones de las de antes no se mueven.
    for (const c of [...elegidas].reverse()) {
      if (reemplazo) tr.insertText(reemplazo, c.desde, c.hasta)
      else tr.delete(c.desde, c.hasta)
    }
    editor.view.dispatch(tr)
  }

  useEffect(() => {
    teclas.current = (evento) => {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'f') {
        abrirBusqueda()
        return true
      }
      if (menuBarra) {
        if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
          const paso = evento.key === 'ArrowDown' ? 1 : -1
          marcar((indiceElegido + paso + opciones.length) % opciones.length)
          return true
        }
        if (evento.key === 'Enter' || evento.key === 'Tab') {
          elegirDeLaBarra(opciones[indiceElegido].id)
          return true
        }
        if (evento.key === 'Escape') {
          setBarraCerradaEn(barra.desde)
          return true
        }
      }
      if (evento.key === 'Escape' && pantallaCompleta) {
        setPantallaCompleta(false)
        return true
      }
      return false
    }
  })

  if (!editor || !estado) return null

  const abrirEnlace = () => {
    setUrlEnlace(editor.getAttributes('link').href ?? '')
    setDialogo('enlace')
  }

  const aplicarEnlace = () => {
    const url = urlEnlace.trim()
    setDialogo(null)
    const cadena = editor.chain().focus().extendMarkRange('link')
    if (url) cadena.setLink({ href: url }).run()
    else cadena.unsetLink().run()
  }

  const irATitulo = (titulo: Titulo) => {
    editor.chain().focus().setTextSelection(titulo.pos + 1).run()
    const nodo = editor.view.nodeDOM(titulo.pos)
    if (nodo instanceof HTMLElement) nodo.scrollIntoView({ block: 'center' })
  }

  const posicionDeLaBarra = () => {
    try {
      const c = editor.view.coordsAtPos(barra?.desde ?? 0)
      return new DOMRect(c.left, c.top, 0, c.bottom - c.top)
    } catch {
      // Sin maquetación (en las pruebas) no hay coordenadas.
      return new DOMRect(0, 0, 0, 0)
    }
  }

  const minutos = Math.max(1, Math.round(estado.palabras / PALABRAS_POR_MINUTO))
  const cuentas = [
    cuenta(estado.palabras, 'palabra', 'palabras'),
    `${minutos} min de lectura`,
    estado.titulos.length > 0 && cuenta(estado.titulos.length, 'título', 'títulos'),
    estado.fotos > 0 && cuenta(estado.fotos, 'foto', 'fotos'),
    estado.videos > 0 && cuenta(estado.videos, 'vídeo', 'vídeos'),
  ].filter(Boolean).join(' · ')

  return (
    <Box>
      <Typography component="p" variant="body2" sx={{ mb: 1, color: 'text.secondary' }}>{etiqueta}</Typography>

      <Box sx={pantallaCompleta
        ? { position: 'fixed', inset: 0, zIndex: 1250, bgcolor: 'background.default', display: 'flex', flexDirection: 'column' }
        : { border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>

        <Stack direction="row" role="toolbar" aria-label="Formato" sx={{
          alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5, columnGap: 0.25, px: 1, py: 0.5,
          borderBottom: 1, borderColor: 'divider', backgroundColor: 'action.hover',
        }}>
          <Boton titulo="Deshacer" desactivado={!estado.puedeDeshacer} onClick={() => editor.chain().focus().undo().run()}><UndoIcon fontSize="small" /></Boton>
          <Boton titulo="Rehacer" desactivado={!estado.puedeRehacer} onClick={() => editor.chain().focus().redo().run()}><RedoIcon fontSize="small" /></Boton>
          <Separador />
          <Button size="small" color="inherit" onClick={(e) => setMenuBloque(e.currentTarget)} endIcon={<ArrowDropDownIcon />}
            aria-haspopup="menu" aria-label={`Tipo de bloque: ${estado.bloque}`}
            sx={{ minWidth: 118, justifyContent: 'space-between', border: 1, borderColor: 'divider', textTransform: 'none', fontWeight: 400 }}>
            {estado.bloque}
          </Button>
          <Menu anchorEl={menuBloque} open={menuBloque !== null} onClose={() => setMenuBloque(null)}>
            {(['Párrafo', 'Título', 'Subtítulo'] as const).map((tipo) => (
              <MenuItem key={tipo} selected={estado.bloque === tipo} onClick={() => {
                setMenuBloque(null)
                const cadena = editor.chain().focus()
                if (tipo === 'Párrafo') cadena.setParagraph().run()
                else cadena.setNode('heading', { level: tipo === 'Título' ? 2 : 3 }).run()
              }}>
                <Box component="span" sx={tipo === 'Párrafo' ? {} : { fontWeight: 600, fontSize: tipo === 'Título' ? 18 : 15.5 }}>{tipo}</Box>
              </MenuItem>
            ))}
          </Menu>
          <Separador />
          <Boton titulo="Negrita" activo={estado.negrita} onClick={() => editor.chain().focus().toggleBold().run()}><FormatBoldIcon fontSize="small" /></Boton>
          <Boton titulo="Cursiva" activo={estado.cursiva} onClick={() => editor.chain().focus().toggleItalic().run()}><FormatItalicIcon fontSize="small" /></Boton>
          <Boton titulo="Subrayado" activo={estado.subrayado} onClick={() => editor.chain().focus().toggleUnderline().run()}><FormatUnderlinedIcon fontSize="small" /></Boton>
          <Boton titulo="Tachado" activo={estado.tachado} onClick={() => editor.chain().focus().toggleStrike().run()}><StrikethroughSIcon fontSize="small" /></Boton>
          <Separador />
          <Boton titulo="Lista" activo={estado.lista} onClick={() => editor.chain().focus().toggleBulletList().run()}><FormatListBulletedIcon fontSize="small" /></Boton>
          <Boton titulo="Lista numerada" activo={estado.numerada} onClick={() => editor.chain().focus().toggleOrderedList().run()}><FormatListNumberedIcon fontSize="small" /></Boton>
          <Boton titulo="Cita" activo={estado.cita} onClick={() => editor.chain().focus().toggleBlockquote().run()}><FormatQuoteIcon fontSize="small" /></Boton>
          <Separador />
          <Boton titulo="Enlace" activo={estado.enlace} onClick={abrirEnlace}><LinkIcon fontSize="small" /></Boton>
          <Boton titulo="Foto con pie" onClick={() => setDialogo('foto')}><AddPhotoAlternateOutlinedIcon fontSize="small" /></Boton>
          <Boton titulo="Vídeo" onClick={() => setDialogo('video')}><OndemandVideoOutlinedIcon fontSize="small" /></Boton>
          <Boton titulo="Tabla" desactivado={estado.enTabla} onClick={() => hacer('tabla')}><TableChartOutlinedIcon fontSize="small" /></Boton>
          <Boton titulo="Separador" onClick={() => hacer('separador')}><HorizontalRuleIcon fontSize="small" /></Boton>
          <SelectorDeEmojis soloIcono frecuentes={emojisFrecuentes} etiqueta="Poner un emoji en el texto" onElegir={(e) => editor.chain().focus().insertContent(e).run()} />
          <Separador />
          <Boton titulo="Quitar formato" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}><FormatClearIcon fontSize="small" /></Boton>
          <Box sx={{ ml: 'auto', display: 'flex' }}>
            <Boton titulo="Buscar y reemplazar (Ctrl+F)" activo={buscando} onClick={() => (buscando ? cerrarBusqueda() : abrirBusqueda())}><SearchIcon fontSize="small" /></Boton>
            <Boton titulo={pantallaCompleta ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'} activo={pantallaCompleta} onClick={() => setPantallaCompleta(!pantallaCompleta)}>
              {pantallaCompleta ? <FullscreenExitIcon fontSize="small" /> : <FullscreenIcon fontSize="small" />}
            </Boton>
          </Box>
        </Stack>

        {buscando && (
          <PanelDeBusqueda
            termino={estado.busqueda.termino}
            actual={estado.busqueda.actual}
            total={estado.busqueda.total}
            reemplazo={reemplazo}
            alBuscar={(termino) => fijarBusqueda({ termino, actual: 0 }, true)}
            alReemplazo={setReemplazo}
            alMover={moverBusqueda}
            alReemplazar={reemplazar}
            alCerrar={cerrarBusqueda}
          />
        )}

        {estado.enTabla && (
          <Stack direction="row" aria-label="Tabla" role="toolbar" sx={{ flexWrap: 'wrap', gap: 0.5, px: 1, py: 0.5, borderBottom: 1, borderColor: 'divider', alignItems: 'center' }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', mr: 1 }}>Tabla:</Typography>
            {([
              ['Fila encima', () => editor.chain().focus().addRowBefore().run()],
              ['Fila debajo', () => editor.chain().focus().addRowAfter().run()],
              ['Columna a la izquierda', () => editor.chain().focus().addColumnBefore().run()],
              ['Columna a la derecha', () => editor.chain().focus().addColumnAfter().run()],
              ['Quitar fila', () => editor.chain().focus().deleteRow().run()],
              ['Quitar columna', () => editor.chain().focus().deleteColumn().run()],
              ['Quitar tabla', () => editor.chain().focus().deleteTable().run()],
            ] as const).map(([texto, accion]) => (
              <Button key={texto} size="small" color="inherit" onClick={accion} sx={{ textTransform: 'none' }}>{texto}</Button>
            ))}
          </Stack>
        )}

        {/* El índice solo cuando cabe al lado del texto (en la ficha, la
            columna es estrecha y le quitaría sitio): lo decide el ancho del
            propio editor, no el de la pantalla. */}
        <Box sx={{ containerType: 'inline-size', ...(pantallaCompleta ? { flex: 1, overflowY: 'auto' } : {}) }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', [CABE_EL_INDICE]: { gridTemplateColumns: '200px minmax(0, 1fr)' } }}>
            <Indice titulos={estado.titulos} alIr={irATitulo} />
            <Box sx={{
              ...estiloDelCuerpo,
              px: { xs: 2, sm: 3 },
              py: pantallaCompleta ? 6 : 3,
              fontSize: pantallaCompleta ? 17 : 15.5,
              ...(pantallaCompleta ? { maxWidth: 720, mx: 'auto', width: '100%' } : {}),
            }}>
              <EditorContent editor={editor} />
            </Box>
          </Box>
        </Box>

        <Stack direction="row" sx={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, px: 1.75, py: 1, borderTop: 1, borderColor: 'divider', color: 'text.secondary', fontSize: 12.5 }}>
          <span>{cuentas}</span>
          {ultimoCambio !== null && (
            <Tooltip title="Lo escrito se copia solo en esta pestaña: si se cierra o se cae la conexión, al volver se ofrece recuperarlo. No se publica nada hasta que pulses un botón de arriba.">
              <span>Copia automática {haceCuanto(ahora - ultimoCambio)}</span>
            </Tooltip>
          )}
        </Stack>
      </Box>

      <FormHelperText id={idAyuda}>{ayuda}</FormHelperText>

      <BubbleMenu
        editor={editor}
        style={{ zIndex: 1300 }}
        // Solo con el foco en el texto: escribiendo en el buscador, el menú taparía lo que se busca.
        shouldShow={({ state, view }) => view.hasFocus() && !state.selection.empty && !(state.selection instanceof NodeSelection) && !editor.isActive('table')}
      >
        <Paper elevation={8} role="toolbar" aria-label="Formato de lo seleccionado" sx={{ display: 'flex', alignItems: 'center', p: 0.5, gap: 0.25 }}>
          <Boton titulo="Negrita" activo={estado.negrita} onClick={() => editor.chain().focus().toggleBold().run()}><FormatBoldIcon fontSize="small" /></Boton>
          <Boton titulo="Cursiva" activo={estado.cursiva} onClick={() => editor.chain().focus().toggleItalic().run()}><FormatItalicIcon fontSize="small" /></Boton>
          <Boton titulo="Subrayado" activo={estado.subrayado} onClick={() => editor.chain().focus().toggleUnderline().run()}><FormatUnderlinedIcon fontSize="small" /></Boton>
          <Separador />
          <Button size="small" color="inherit" onClick={abrirEnlace} sx={{ textTransform: 'none' }}>Enlace</Button>
          <Button size="small" color="inherit" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} sx={{ textTransform: 'none' }}>Título</Button>
          <Boton titulo="Quitar formato" onClick={() => editor.chain().focus().unsetAllMarks().run()}><FormatClearIcon fontSize="small" /></Boton>
        </Paper>
      </BubbleMenu>

      <Popper open={menuBarra} anchorEl={{ getBoundingClientRect: posicionDeLaBarra }} placement="bottom-start" sx={{ zIndex: 1300 }}>
        <Paper elevation={8} sx={{ width: 340, maxWidth: 'calc(100vw - 32px)', p: 0.75, mt: 0.5 }}>
          <Typography variant="caption" sx={{ display: 'block', px: 1.25, pt: 0.5, pb: 0.25, color: 'text.secondary' }}>Insertar</Typography>
          <Box role="listbox" aria-label="Insertar">
            {opciones.map((o, i) => (
              <ButtonBase
                key={o.id}
                role="option"
                aria-selected={i === indiceElegido}
                // Con el ratón, sin quitarle el foco al editor: el texto «/…» sigue ahí para borrarlo.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegirDeLaBarra(o.id)}
                onMouseEnter={() => marcar(i)}
                sx={{
                  width: '100%', display: 'grid', gridTemplateColumns: '34px minmax(0, 1fr) auto', gap: 1.25, alignItems: 'center',
                  textAlign: 'left', px: 1.25, py: 0.75, borderRadius: 1,
                  bgcolor: i === indiceElegido ? 'action.selected' : 'transparent',
                }}
              >
                <Box aria-hidden sx={{ width: 34, height: 34, borderRadius: 1, bgcolor: 'action.hover', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 14 }}>{o.icono}</Box>
                <Box>
                  <Box sx={{ fontSize: 14 }}>{o.nombre}</Box>
                  {o.ayuda && <Box sx={{ fontSize: 12, color: 'text.secondary' }}>{o.ayuda}</Box>}
                </Box>
                <Box component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>{o.atajo}</Box>
              </ButtonBase>
            ))}
          </Box>
        </Paper>
      </Popper>

      <DialogoFoto abierto={dialogo === 'foto'} alCerrar={() => setDialogo(null)} alPoner={(datos) => editor.chain().focus().ponerFotoConPie(datos).run()} />
      <DialogoVideo abierto={dialogo === 'video'} alCerrar={() => setDialogo(null)} alPoner={(datos) => editor.chain().focus().ponerVideo(datos).run()} />

      <Dialog open={dialogo === 'enlace'} onClose={() => setDialogo(null)} fullWidth maxWidth="sm">
        <DialogTitle>Enlace</DialogTitle>
        <DialogContent>
          <TextField
            label="Dirección"
            value={urlEnlace}
            onChange={(e) => setUrlEnlace(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') aplicarEnlace() }}
            placeholder="https://…"
            fullWidth
            autoFocus
            sx={{ mt: 1 }}
            helperText="Déjalo en blanco para quitar el enlace. Se abrirá en una pestaña nueva."
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDialogo(null)}>Cancelar</Button>
          <Button variant="contained" onClick={aplicarEnlace}>Aplicar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

/** Cómo se ve lo escrito mientras se edita: lo mismo que pondrá la web, sin el tamaño de letra de la página. */
const estiloDelCuerpo = {
  lineHeight: 1.7,
  '& .ProseMirror': { outline: 'none', minHeight: '18rem' },
  '& p': { m: 0, mb: 1.5 },
  '& h2': { fontSize: '1.4em', fontWeight: 600, mt: 3.5, mb: 1.25, lineHeight: 1.3 },
  '& h3': { fontSize: '1.15em', fontWeight: 600, mt: 3, mb: 1, lineHeight: 1.3 },
  '& h4': { fontSize: '1em', fontWeight: 600, mt: 2.5, mb: 1 },
  '& img': { maxWidth: '100%', height: 'auto' },
  '& blockquote': { borderLeft: 3, borderColor: 'divider', pl: 2, ml: 0, fontStyle: 'italic' },
  '& hr': { border: 0, borderTop: 1, borderColor: 'divider', my: 3 },
  '& hr.ProseMirror-selectednode': { borderColor: MARCA.acento },
  '& table': { borderCollapse: 'collapse', width: '100%', my: 2, fontSize: '0.93em', tableLayout: 'fixed' },
  '& th, & td': { border: 1, borderColor: 'divider', px: 1.5, py: 1, textAlign: 'left', verticalAlign: 'top', position: 'relative' },
  '& th': { fontWeight: 600, backgroundColor: 'action.hover' },
  '& th p, & td p': { m: 0 },
  '& .selectedCell': { backgroundColor: alfa(MARCA.acento, 0.14) },
  '& .tableWrapper': { overflowX: 'auto' },
  '& p.is-empty::before': { content: 'attr(data-placeholder)', float: 'left', height: 0, pointerEvents: 'none', color: 'text.disabled' },
  '& .busqueda': { backgroundColor: alfa(MARCA.acento, 0.25), borderRadius: '2px' },
  '& .busqueda-actual': { backgroundColor: alfa(MARCA.acento, 0.6), borderRadius: '2px' },
  '& .hueco-de-plantilla': estiloDeHueco,
} as const

function Separador() {
  return <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.75 }} />
}

function Boton({ titulo, activo = false, desactivado = false, onClick, children }: {
  titulo: string
  activo?: boolean
  desactivado?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip title={titulo}>
      <span>
        <ToggleButton value={titulo} selected={activo} disabled={desactivado} onClick={onClick} size="small" aria-label={titulo} sx={{ border: 0, px: 0.9, py: 0.5 }}>
          {children}
        </ToggleButton>
      </span>
    </Tooltip>
  )
}

function Indice({ titulos, alIr }: { titulos: Titulo[]; alIr: (t: Titulo) => void }) {
  return (
    <Box component="nav" aria-label="Índice del texto" sx={{
      display: 'none', [CABE_EL_INDICE]: { display: 'flex' }, flexDirection: 'column', gap: 1, px: 2, py: 3,
      borderRight: 1, borderColor: 'divider', fontSize: 13, minWidth: 0,
    }}>
      <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.5 }}>Índice</Typography>
      {titulos.filter((t) => t.texto.trim()).map((t) => (
        <ButtonBase key={t.pos} onClick={() => alIr(t)} sx={{
          justifyContent: 'flex-start', textAlign: 'left', fontSize: 13, color: 'text.primary', pl: t.nivel > 2 ? 1.5 : 0,
          '&:hover': { color: MARCA.acento }, '&.Mui-focusVisible': { outline: `2px solid ${MARCA.acento}` },
        }}>
          {t.texto}
        </ButtonBase>
      ))}
      <Typography variant="caption" sx={{ color: 'text.secondary', mt: 1, lineHeight: 1.5 }}>
        {titulos.length ? 'Un clic y salta a esa parte.' : 'Los títulos que pongas saldrán aquí, para saltar de una parte a otra.'}
      </Typography>
    </Box>
  )
}

function PanelDeBusqueda({ termino, actual, total, reemplazo, alBuscar, alReemplazo, alMover, alReemplazar, alCerrar }: {
  termino: string
  actual: number
  total: number
  reemplazo: string
  alBuscar: (t: string) => void
  alReemplazo: (t: string) => void
  alMover: (paso: number) => void
  alReemplazar: (todas: boolean) => void
  alCerrar: () => void
}) {
  return (
    <Stack direction="row" role="search" aria-label="Buscar y reemplazar" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', px: 1.25, py: 1, borderBottom: 1, borderColor: 'divider' }}>
      <TextField
        size="small"
        label="Buscar"
        value={termino}
        autoFocus
        // Lo que venía seleccionado del texto queda marcado: si se escribe otra cosa, lo sustituye.
        onFocus={(e) => e.target.select()}
        onChange={(e) => alBuscar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); alMover(e.shiftKey ? -1 : 1) }
          if (e.key === 'Escape') alCerrar()
        }}
        sx={{ width: { xs: '100%', sm: 200 } }}
      />
      <Typography variant="body2" aria-live="polite" sx={{ color: 'text.secondary', minWidth: 70 }}>
        {termino ? (total ? `${actual + 1} de ${total}` : 'Sin resultados') : ''}
      </Typography>
      <IconButton size="small" aria-label="Anterior" disabled={!total} onClick={() => alMover(-1)}><KeyboardArrowUpIcon fontSize="small" /></IconButton>
      <IconButton size="small" aria-label="Siguiente" disabled={!total} onClick={() => alMover(1)}><KeyboardArrowDownIcon fontSize="small" /></IconButton>
      <TextField size="small" label="Reemplazar por" value={reemplazo} onChange={(e) => alReemplazo(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') alCerrar() }} sx={{ width: { xs: '100%', sm: 200 } }} />
      <Button size="small" color="inherit" disabled={!total} onClick={() => alReemplazar(false)}>Reemplazar</Button>
      <Button size="small" color="inherit" disabled={!total} onClick={() => alReemplazar(true)}>Reemplazar todos</Button>
      <IconButton size="small" aria-label="Cerrar la búsqueda" onClick={alCerrar} sx={{ ml: 'auto' }}><CloseIcon fontSize="small" /></IconButton>
    </Stack>
  )
}
