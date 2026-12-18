import { useMemo, useState } from 'react'
import { Box, Button, Chip, Menu, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import VentanaFormulario from '../VentanaFormulario'
import { listarCategorias, type TipoApunte } from '../../../lib/api/contabilidad'
import { errorFecha, errorImporte } from '../contabilidad/apunte'
import { dia } from '../contabilidad/filtros'
import { euros } from '../../../lib/euros'
import { useAhora } from '../../../hooks/useAhora'
import { SUPERFICIES_CMS } from '../../../theme/cms'
import { fraseDeApunte, importeTecleado, type Sitio } from './frases'

/** Cuántas categorías salen como botón; las demás, tras «Otro…». */
const A_LA_VISTA = 6

export interface DatosDeApunte {
  tipo: TipoApunte
  categoria: { id: number; nombre: string }
  importe: number
  sitio: Sitio
  fecha: string
  nota: string
}

interface Props {
  tipo: TipoApunte
  /** Lo que hay ahora en cada sitio, en euros. */
  caja: number
  banco: number
  guardando: boolean
  error: string | null
  onGuardar: (datos: DatosDeApunte) => void
  onCerrar: () => void
}

/**
 * «Apuntar un gasto» / «Apuntar un ingreso»: la tesorera dice cuánto, en qué y
 * de dónde sale (o dónde entra) el dinero, con palabras y no con «método de
 * pago». Caja guarda efectivo; banco, transferencia. Se monta al abrirse, así
 * cada vez empieza en blanco.
 */
export default function VentanaApunte({ tipo, caja, banco, guardando, error, onGuardar, onCerrar }: Props) {
  const hoy = dia(useAhora())
  const esGasto = tipo === 'GASTO'
  const categorias = useQuery({ queryKey: ['contabilidad', 'categorias', tipo], queryFn: () => listarCategorias(tipo) })
  const [importe, setImporte] = useState('')
  const [categoriaId, setCategoriaId] = useState<number | null>(null)
  const [sitio, setSitio] = useState<Sitio | null>(null)
  const [fecha, setFecha] = useState(hoy)
  const [nota, setNota] = useState('')
  const [menuOtro, setMenuOtro] = useState<HTMLElement | null>(null)

  const lista = useMemo(() => (categorias.data ?? []).filter((c) => c.activa !== false), [categorias.data])
  // La elegida entre las del «Otro…» sube a la vista: si no, se elegiría sin verse.
  const visibles = useMemo(() => {
    const primeras = lista.slice(0, A_LA_VISTA)
    const elegida = lista.find((c) => c.id === categoriaId)
    return elegida && !primeras.includes(elegida) ? [...primeras.slice(0, A_LA_VISTA - 1), elegida] : primeras
  }, [lista, categoriaId])
  const otras = lista.filter((c) => !visibles.includes(c))

  const cifra = importeTecleado(importe)
  const fallos = { importe: errorImporte(importe), fecha: errorFecha(fecha) }
  const elegida = lista.find((c) => c.id === categoriaId)
  const puedeGuardar = cifra !== null && elegida !== undefined && sitio !== null && !fallos.fecha
  const guardar = () => {
    if (cifra === null || !elegida || !sitio) return
    onGuardar({ tipo, categoria: { id: elegida.id, nombre: elegida.nombre }, importe: cifra, sitio, fecha, nota })
  }
  // «quedan» solo cuando hay una cifra que restar; si no, «hay».
  const enSitio = (saldo: number) => esGasto && cifra !== null ? `quedan ${euros(saldo - cifra)}` : `hay ${euros(saldo)}`

  return (
    <VentanaFormulario
      abierto
      titulo={esGasto ? 'Apuntar un gasto' : 'Apuntar un ingreso'}
      sucio={importe !== '' || categoriaId !== null || sitio !== null || nota !== ''}
      guardando={guardando}
      puedeGuardar={puedeGuardar}
      textoGuardar={fraseDeApunte(tipo, cifra, sitio)}
      error={error}
      onGuardar={guardar}
      onCerrar={onCerrar}
    >
      <TextField
        label="¿Cuánto?"
        value={importe}
        onChange={(e) => setImporte(e.target.value)}
        error={Boolean(fallos.importe)}
        helperText={fallos.importe ?? undefined}
        autoFocus
        fullWidth
        slotProps={{
          htmlInput: { inputMode: 'decimal', 'aria-label': '¿Cuánto?', style: { fontSize: 32, fontWeight: 500 } },
          input: { endAdornment: <Typography sx={{ fontSize: 24, color: 'text.secondary' }}>€</Typography> },
        }}
      />

      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <Typography component="legend" variant="subtitle2" sx={{ mb: 1 }}>¿En qué?</Typography>
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
          {visibles.map((c) => (
            <Chip
              key={c.id}
              label={c.nombre}
              clickable
              color={c.id === categoriaId ? 'primary' : 'default'}
              variant={c.id === categoriaId ? 'filled' : 'outlined'}
              aria-pressed={c.id === categoriaId}
              onClick={() => setCategoriaId(c.id)}
              sx={{ height: 40, fontSize: 15, borderRadius: 20 }}
            />
          ))}
          {otras.length > 0 && (
            <Chip label="Otro…" clickable variant="outlined" onClick={(e) => setMenuOtro(e.currentTarget)} sx={{ height: 40, fontSize: 15, borderRadius: 20 }} />
          )}
        </Stack>
        <Menu anchorEl={menuOtro} open={menuOtro !== null} onClose={() => setMenuOtro(null)}>
          {otras.map((c) => <MenuItem key={c.id} onClick={() => { setCategoriaId(c.id); setMenuOtro(null) }}>{c.nombre}</MenuItem>)}
        </Menu>
        {categorias.isSuccess && lista.length === 0 && (
          <Typography variant="body2" color="text.secondary">No hay categorías de {esGasto ? 'gasto' : 'ingreso'} activas: créalas en Para el asesor.</Typography>
        )}
      </Box>

      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <Typography component="legend" variant="subtitle2" sx={{ mb: 1 }}>{esGasto ? '¿De dónde sale el dinero?' : '¿Dónde entra?'}</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
          {([['caja', esGasto ? 'De la caja' : 'En la caja', caja], ['banco', esGasto ? 'Del banco' : 'En el banco', banco]] as const).map(([clave, etiqueta, saldo]) => (
            <Button
              key={clave}
              variant={sitio === clave ? 'contained' : 'outlined'}
              aria-pressed={sitio === clave}
              onClick={() => setSitio(clave)}
              sx={{ flexDirection: 'column', minHeight: 72, textTransform: 'none', lineHeight: 1.3 }}
            >
              <span style={{ fontSize: 17, fontWeight: 600 }}>{etiqueta}</span>
              <span style={{ fontSize: 13, color: sitio === clave ? undefined : SUPERFICIES_CMS.texto2 }}>{enSitio(saldo)}</span>
            </Button>
          ))}
        </Box>
      </Box>

      <TextField
        type="date"
        label="¿Qué día?"
        value={fecha}
        onChange={(e) => setFecha(e.target.value)}
        error={Boolean(fallos.fecha)}
        helperText={fallos.fecha ?? undefined}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }}
        fullWidth
      />
      <TextField label="Nota (si quieres)" value={nota} onChange={(e) => setNota(e.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} fullWidth />
    </VentanaFormulario>
  )
}
