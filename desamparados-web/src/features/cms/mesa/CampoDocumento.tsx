import { MenuItem, TextField } from '@mui/material'
import { NOMBRE_DOCUMENTO, TIPOS_DOCUMENTO, documentoValido, type TipoDocumento } from '../../../lib/validacion/identidad'

/** Escrito y que no vale para su tipo: se marca en el campo y no deja dar de alta. */
export const documentoMal = (tipo: TipoDocumento, numero: string) => !!numero.trim() && !documentoValido(tipo, numero)

/** El desplegable del tipo de documento, igual para la persona y para el tutor. */
export function SelectorDocumento({ valor, onCambiar }: { valor: TipoDocumento; onCambiar: (t: TipoDocumento) => void }) {
  return (
    <TextField size="small" select fullWidth label="Documento" value={valor} onChange={(e) => onCambiar(e.target.value as TipoDocumento)}>
      {TIPOS_DOCUMENTO.map((t) => <MenuItem key={t} value={t}>{NOMBRE_DOCUMENTO[t]}</MenuItem>)}
    </TextField>
  )
}
