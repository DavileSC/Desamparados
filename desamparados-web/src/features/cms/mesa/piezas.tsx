import { useContext, useState } from 'react'
import { Alert, Box, Button, LinearProgress, MenuItem, TextField, Typography } from '@mui/material'
import { puede, type SujetoCms } from '../../../app/permisos'
import { activarPersona, type FichaDeMesa } from '../../../lib/api/mesa'
import type { PuestoDelCatalogo } from '../../../lib/api/salidas'
import { estadoDelCupo, mensajeDe } from './formato'
import { OcupacionDePuestos } from './ocupacionDePuestos'

/**
 * Lo que dice la mesa al terminar con una persona, y en qué tono. Con
 * `deshacer`, el aviso lleva un botón para echarlo atrás en el acto (un clic
 * equivocado); devuelve el aviso de después.
 */
export interface Aviso {
  texto: string
  tono: 'success' | 'info' | 'warning'
  deshacer?: () => Promise<Aviso>
  /** La papeleta recién recogida: el aviso ofrece imprimirla para dársela en mano. */
  papeletaId?: number
}

const ETIQUETA_SITUACION = { baja: 'está de baja', pendiente: 'tiene el alta pendiente de aprobar' } as const

/**
 * Quien no está en activo no sale: si está de baja se reactiva, y si su alta
 * por la web esperaba, la aprueba Secretaría (la mesa no lo hace por su cuenta).
 */
export function AvisoSituacion({ ficha, sesion, onRecargar }: { ficha: FichaDeMesa; sesion: SujetoCms | null; onRecargar: () => void }) {
  const [activando, setActivando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (ficha.situacion === 'activo') return null
  // Como /activar: Administración y Secretaría, con la sección «hermanos».
  const puedeActivar = puede(sesion, ['ADMIN', 'SECRETARIA'], 'hermanos')
  const activar = async () => {
    setActivando(true); setError(null)
    try { await activarPersona(ficha.id); onRecargar() } catch (e) { setError(mensajeDe(e, 'No se ha podido poner en activo.')) } finally { setActivando(false) }
  }
  return (
    <Alert
      severity="warning"
      action={puedeActivar && <Button color="inherit" size="small" onClick={() => void activar()} disabled={activando}>{ficha.situacion === 'baja' ? 'Reactivar' : 'Aprobar alta'}</Button>}
    >
      {ficha.nombre} {ETIQUETA_SITUACION[ficha.situacion as 'baja' | 'pendiente']}.
      {puedeActivar ? ' Ponla en activo para seguir.' : ' Para seguir, Secretaría tiene que ponerla en activo.'}
      {error && <><br />{error}</>}
    </Alert>
  )
}

/**
 * El puesto, solo de la lista de la salida: escrito a mano salían erratas
 * («Nazareno de ciriod») que luego no casaban con nada (20-10-2026). Si ya
 * tenía uno que no está en la lista, se ve como está, para cambiarlo.
 *
 * Con cupo, dice cuántos lo ocupan; lleno, avisa pero deja elegirlo: quién
 * sale de más lo decide el Hermano Mayor. `actual` es el puesto que ya
 * tiene, que no cuenta dos veces. Con `ayuda`, el cupo lo enseña otra pieza
 * (`CupoDelPuesto`) y debajo va ese texto.
 */
export function CampoPuesto({ valor, onCambiar, puestos, autoFocus, actual = null, ayuda, enRejilla = false }: {
  valor: string; onCambiar: (v: string) => void; puestos: PuestoDelCatalogo[]; autoFocus?: boolean; actual?: string | null; ayuda?: string
  /** En la ficha de Túnicas: sin etiqueta propia (la pone la fila) y con el hueco del mensaje reservado. */
  enRejilla?: boolean
}) {
  const ocupacion = useContext(OcupacionDePuestos)
  const nombres = puestos.map((p) => p.nombre)
  const fuera = valor && !nombres.includes(valor) ? valor : null
  const cupoDe = (nombre: string) => (ocupacion ? estadoDelCupo(nombre, puestos, ocupacion, actual) : null)
  const elegido = valor ? cupoDe(valor) : null
  return (
    <TextField
      select fullWidth size="small" label={enRejilla ? undefined : 'Puesto'} required autoFocus={autoFocus} value={valor} onChange={(e) => onCambiar(e.target.value)}
      helperText={ayuda ?? (elegido && (elegido.lleno
        ? `Cupo lleno: ${elegido.ocupados} de ${elegido.cupo}. Se puede apuntar si lo autoriza el Hermano Mayor.`
        : `Cupo: ${elegido.ocupados} de ${elegido.cupo}`))
        ?? (enRejilla ? ' ' : undefined)}
      slotProps={{
        formHelperText: { sx: !ayuda && elegido?.lleno ? { color: 'warning.dark', fontWeight: 600 } : undefined },
        // Cerrado, solo el nombre: el cupo ya lo dice el texto de debajo.
        select: { displayEmpty: enRejilla, renderValue: (v) => (v === fuera ? `${fuera} (no está en la lista)` : v ? String(v) : <Box component="span" sx={{ color: 'text.disabled' }}>Elige el puesto</Box>) },
        ...(enRejilla && { htmlInput: { 'aria-label': 'Puesto' } }),
      }}
    >
      {fuera && <MenuItem value={fuera} disabled>{fuera} (no está en la lista)</MenuItem>}
      {nombres.map((n) => {
        const c = cupoDe(n)
        return (
          <MenuItem key={n} value={n}>
            {n}
            {c && <Box component="span" sx={{ ml: 'auto', pl: 2, color: c.lleno ? 'warning.dark' : 'text.secondary', fontSize: '0.8125rem' }}>{c.lleno ? `lleno · ${c.ocupados}/${c.cupo}` : `${c.ocupados}/${c.cupo}`}</Box>}
          </MenuItem>
        )
      })}
    </TextField>
  )
}

/**
 * El cupo del puesto elegido, al lado del campo (maquetas M1 y M2 de la Mesa
 * de reparto): «9 de 14», la barra y cuántos sitios quedan. Lleno, en
 * naranja, con el aviso de que se puede apuntar igual. Sin cupo, nada.
 */
export function CupoDelPuesto({ puesto, puestos, actual = null }: { puesto: string; puestos: PuestoDelCatalogo[]; actual?: string | null }) {
  const ocupacion = useContext(OcupacionDePuestos)
  const estado = ocupacion && puesto ? estadoDelCupo(puesto, puestos, ocupacion, actual) : null
  if (!estado) return null
  const { ocupados, cupo, lleno } = estado
  const quedan = cupo - ocupados
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="div">Cupo</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minHeight: 30 }}>
        <Typography sx={{ fontVariantNumeric: 'tabular-nums', color: lleno ? 'warning.dark' : 'text.primary' }}>
          <b>{ocupados}</b> de {cupo}
        </Typography>
        <LinearProgress
          variant="determinate" value={Math.min(100, (ocupados / cupo) * 100)} color={lleno ? 'warning' : 'primary'}
          aria-label={`${ocupados} de ${cupo} ocupados`} sx={{ flex: 1, height: 6, borderRadius: 3 }}
        />
      </Box>
      <Typography variant="caption" sx={{ color: lleno ? 'warning.dark' : 'text.secondary', fontWeight: lleno ? 600 : 400 }}>
        {lleno ? 'Lleno' : quedan === 1 ? 'Queda 1 sitio.' : `Quedan ${quedan} sitios.`}
      </Typography>
    </Box>
  )
}

/** El aviso del cupo lleno, bajo el puesto: deja seguir, porque lo decide el Hermano Mayor. */
export function AvisoCupoLleno({ puesto, puestos, actual = null }: { puesto: string; puestos: PuestoDelCatalogo[]; actual?: string | null }) {
  const ocupacion = useContext(OcupacionDePuestos)
  const estado = ocupacion && puesto ? estadoDelCupo(puesto, puestos, ocupacion, actual) : null
  if (!estado?.lleno) return null
  return (
    <Alert severity="warning" role="status">
      <b>{puesto} ya tiene sus {estado.cupo}.</b> Se puede apuntar igual: lo decide el Hermano Mayor. Si no, elige otro puesto.
    </Alert>
  )
}
