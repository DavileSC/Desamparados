import { useEffect, useState } from 'react'
import { Box, Button, IconButton, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { crearLoteDePrendas, ultimasPrendasPorTalla, type Prenda, type UltimaPorTalla } from '../../../lib/api/inventario'
import VentanaFormulario from '../VentanaFormulario'

type Tipo = 'TUNICA' | 'CAPIROTE' | 'FARAONA'

/** Cada tipo con su nombre en plural y en singular: «Añadir 30 túnicas» / «Añadir 1 túnica». */
const TIPOS: { valor: Tipo; etiqueta: string; singular: string; plural: string }[] = [
  { valor: 'TUNICA', etiqueta: 'Túnicas', singular: 'túnica', plural: 'túnicas' },
  { valor: 'CAPIROTE', etiqueta: 'Capirotes', singular: 'capirote', plural: 'capirotes' },
  { valor: 'FARAONA', etiqueta: 'Faraonas', singular: 'faraona', plural: 'faraonas' },
]
const TALLAS_DE_SIEMPRE = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL']
const OTRA = '__otra__'
// Los mismos topes que el servidor (domain/ropero-alta.ts).
const MAXIMO_POR_TALLA = 500
const MAXIMO_LINEAS = 20
const TALLA_VALIDA = /^[A-Z0-9]{1,10}$/

interface Linea { id: number; talla: string; otra: string; cantidad: string }

const mensaje = (e: unknown, porDefecto: string) => (e instanceof Error ? e.message : porDefecto)
const rango = (talla: string, desde: number, hasta: number) => (desde === hasta ? `${talla}-${desde}` : `${talla}-${desde} a ${talla}-${hasta}`)

/** La talla que de verdad se pide: la del desplegable o, con «Otra…», la escrita. */
const tallaDe = (l: Linea) => (l.talla === OTRA ? l.otra.trim().toUpperCase() : l.talla)
const cantidadDe = (l: Linea) => (/^\d+$/.test(l.cantidad) ? Number(l.cantidad) : 0)

interface Props {
  abierto: boolean
  onCerrar: () => void
  /** Con el aviso ya redactado: «Añadidas 30 túnicas: M-41 a M-70.» */
  onCreado: (aviso: string) => void
}

/**
 * «Añadir varias»: varias prendas del ropero de golpe, por tallas y siguiendo
 * la numeración desde el número más alto de cada talla (docs/ropero-alta-por-tallas.md).
 * El padre lo monta con `key` por apertura: cada vez empieza en blanco.
 */
export default function VentanaAltaPorTallas({ abierto, onCerrar, onCreado }: Props) {
  const [tipo, setTipo] = useState<Tipo>('TUNICA')
  const [lineas, setLineas] = useState<Linea[]>([{ id: 1, talla: 'M', otra: '', cantidad: '' }])
  const [ultimas, setUltimas] = useState<UltimaPorTalla[] | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Lo que hay de cada talla se lee al abrir y al cambiar de tipo; una respuesta tardía no pisa a la del tipo nuevo.
  useEffect(() => {
    if (!abierto) return
    let vigente = true
    ultimasPrendasPorTalla(tipo as Prenda['tipo'])
      .then((r) => { if (vigente) { setUltimas(r); setError(null) } })
      .catch((e: unknown) => { if (vigente) setError(mensaje(e, 'No se ha podido leer la numeración actual.')) })
    return () => { vigente = false }
  }, [abierto, tipo])

  const cambiarTipo = (nuevo: Tipo | null) => {
    if (!nuevo || nuevo === tipo) return
    setUltimas(null)
    setTipo(nuevo)
  }

  // Las de siempre, de XS a 4XL, y las raras del ropero detrás por orden alfabético.
  const conocidas = [...TALLAS_DE_SIEMPRE, ...(ultimas ?? []).map((u) => u.talla).filter((t) => !TALLAS_DE_SIEMPRE.includes(t)).sort((x, y) => x.localeCompare(y))]
  const ultimoDe = (talla: string) => ultimas?.find((u) => u.talla === talla)?.ultimo ?? 0
  const cambiar = (id: number, cambios: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.id === id ? { ...l, ...cambios } : l)))
  // Una talla ya elegida en otra línea no se ofrece: saldría repetida.
  const elegidasEnOtras = (id: number) => lineas.filter((l) => l.id !== id && l.talla !== OTRA).map((l) => l.talla)
  const tallasLibres = (id: number) => conocidas.filter((t) => !elegidasEnOtras(id).includes(t))
  const añadirLinea = () => setLineas((ls) => {
    const usadas = ls.map((l) => l.talla)
    const siguiente = conocidas.find((t) => !usadas.includes(t)) ?? OTRA
    return [...ls, { id: Math.max(...ls.map((l) => l.id)) + 1, talla: siguiente, otra: '', cantidad: '' }]
  })

  const pedidas = lineas.map((l) => ({ talla: tallaDe(l), cantidad: cantidadDe(l), otra: l.talla === OTRA }))
  const tallaMala = (t: { talla: string; otra: boolean }) => t.otra && t.talla !== '' && !TALLA_VALIDA.test(t.talla)
  const repetida = (talla: string, indice: number) => talla !== '' && pedidas.some((t, i) => i !== indice && t.talla === talla)
  const validas = pedidas.filter((t) => t.cantidad > 0)
  const total = validas.reduce((suma, t) => suma + t.cantidad, 0)
  const hayError = pedidas.some((t, i) => (t.cantidad > 0 && (t.talla === '' || tallaMala(t) || t.cantidad > MAXIMO_POR_TALLA)) || repetida(t.talla, i))
  const nombre = TIPOS.find((t) => t.valor === tipo)!
  const textoBoton = total > 0 ? `Añadir ${total} ${total === 1 ? nombre.singular : nombre.plural}` : 'Añadir'

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      const creadas = await crearLoteDePrendas(tipo as Prenda['tipo'], validas.map(({ talla, cantidad }) => ({ talla, cantidad })))
      const hechas = creadas.reduce((suma, c) => suma + (c.hasta - c.desde + 1), 0)
      onCreado(`Añadidas ${hechas} ${hechas === 1 ? nombre.singular : nombre.plural}: ${creadas.map((c) => rango(c.talla, c.desde, c.hasta)).join(', ')}.`)
    } catch (e: unknown) {
      setError(mensaje(e, 'No se han podido añadir las prendas.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <VentanaFormulario
      abierto={abierto}
      titulo="Añadir varias prendas"
      sucio={total > 0}
      guardando={guardando}
      puedeGuardar={total > 0 && !hayError && ultimas !== null}
      textoGuardar={textoBoton}
      ancho="md"
      error={error}
      onGuardar={guardar}
      onCerrar={onCerrar}
    >
      <ToggleButtonGroup exclusive size="small" value={tipo} onChange={(_, v: Tipo | null) => cambiarTipo(v)} aria-label="Tipo de prenda">
        {TIPOS.map((t) => <ToggleButton key={t.valor} value={t.valor} sx={{ px: 2, textTransform: 'none' }}>{t.etiqueta}</ToggleButton>)}
      </ToggleButtonGroup>

      {lineas.map((l, i) => {
        const talla = pedidas[i].talla
        const cantidad = pedidas[i].cantidad
        const ultimo = ultimoDe(talla)
        const resumen = ultimas === null || talla === '' || cantidad === 0
          ? null
          : `${ultimo > 0 ? `Hasta el ${ultimo}` : 'Ninguna todavía'} · se crean ${rango(talla, ultimo + 1, ultimo + cantidad)}`
        return (
          <Stack key={l.id} direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
            <TextField
              select label="Talla" value={l.talla} onChange={(e) => cambiar(l.id, { talla: e.target.value })}
              sx={{ minWidth: 120 }} error={repetida(talla, i)}
            >
              {tallasLibres(l.id).map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              <MenuItem value={OTRA}>Otra…</MenuItem>
            </TextField>
            {l.talla === OTRA && (
              <TextField
                label="Otra talla" value={l.otra} onChange={(e) => cambiar(l.id, { otra: e.target.value })}
                error={tallaMala(pedidas[i]) || repetida(talla, i)} helperText={tallaMala(pedidas[i]) ? 'Letras y cifras, sin espacios.' : undefined}
                slotProps={{ htmlInput: { maxLength: 10 } }} sx={{ width: 130 }}
              />
            )}
            <TextField
              label="Cuántas" value={l.cantidad} onChange={(e) => cambiar(l.id, { cantidad: e.target.value.replace(/\D/g, '').slice(0, 3) })}
              error={cantidad > MAXIMO_POR_TALLA} helperText={cantidad > MAXIMO_POR_TALLA ? `Como mucho ${MAXIMO_POR_TALLA}.` : undefined}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }} sx={{ width: 110 }}
            />
            <Box sx={{ flex: 1, minHeight: { sm: 56 }, display: 'flex', alignItems: 'center' }}>
              {resumen && <Typography variant="body2" color="text.secondary">{resumen}</Typography>}
            </Box>
            {i > 0 && (
              <IconButton aria-label={`Quitar la talla ${talla || 'sin elegir'}`} onClick={() => setLineas((ls) => ls.filter((x) => x.id !== l.id))} sx={{ alignSelf: { sm: 'center' } }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
          </Stack>
        )
      })}

      {lineas.length < MAXIMO_LINEAS && (
        <Box><Button onClick={añadirLinea}>+ Añadir otra talla</Button></Box>
      )}
    </VentanaFormulario>
  )
}
