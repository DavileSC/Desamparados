import { ListSubheader, MenuItem, TextField, type TextFieldProps } from '@mui/material'
import { NOMBRE_CARGO } from '../../../app/cmsNavegacion'
import { CARGOS_CMS, type CargoAAsignar, type RolCreado } from '../../../lib/api/accesos'

// El valor del selector es texto: «ROL:7» para un rol creado, el cargo tal cual
// para los fijos. Así un mismo <select> cubre las dos clases sin colisiones.
const PREFIJO_ROL = 'ROL:'

export const valorDeCargo = (cargo: CargoAAsignar) =>
  'rolPersonalizadoId' in cargo ? `${PREFIJO_ROL}${cargo.rolPersonalizadoId}` : cargo.role

export function cargoDeValor(valor: string): CargoAAsignar {
  return valor.startsWith(PREFIJO_ROL)
    ? { rolPersonalizadoId: Number(valor.slice(PREFIJO_ROL.length)) }
    : { role: valor as (typeof CARGOS_CMS)[number] }
}

type Props = Omit<TextFieldProps, 'select' | 'value' | 'onChange' | 'children'> & {
  value: string
  roles: RolCreado[]
  /** Rol que lleva ya la persona, por si la lista de roles aún no ha llegado. */
  rolActual?: { id: number; nombre: string } | null
  onElegir: (cargo: CargoAAsignar) => void
}

/** Los seis cargos fijos y, bajo su subtítulo, los roles creados (sin ellos, sin subtítulo). */
export default function SelectorDeCargo({ value, roles, rolActual, onElegir, ...resto }: Props) {
  // Sin esto MUI avisa de un valor sin opción mientras llegan los roles.
  const opciones = rolActual && !roles.some((r) => r.id === rolActual.id) ? [...roles, { id: rolActual.id, nombre: rolActual.nombre }] : roles
  return (
    <TextField select value={value} onChange={(e) => onElegir(cargoDeValor(e.target.value))} {...resto}>
      {CARGOS_CMS.map((cargo) => (
        <MenuItem key={cargo} value={cargo}>{NOMBRE_CARGO[cargo] ?? cargo}</MenuItem>
      ))}
      {opciones.length > 0 && <ListSubheader>Roles creados</ListSubheader>}
      {opciones.map((r) => (
        <MenuItem key={r.id} value={`${PREFIJO_ROL}${r.id}`}>{r.nombre}</MenuItem>
      ))}
    </TextField>
  )
}
