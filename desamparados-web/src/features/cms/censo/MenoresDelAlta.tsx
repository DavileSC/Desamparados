import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { PARENTESCOS, type Parentesco } from '../../../lib/api/auth'
import type { MenorDeAltaEnSecretaria } from '../../../lib/api/hermanos'
import { ESPERADO_DOCUMENTO, NOMBRE_DOCUMENTO, TIPOS_DOCUMENTO, documentoValido, normalizarDocumento, type TipoDocumento } from '../../../lib/validacion/identidad'
import { MAXIMO_MENORES } from '../../altas/public/schema'

/** Desde esta edad el documento es obligatorio (el servidor lo exige igual). */
export const EDAD_DEL_DOCUMENTO = 14

/**
 * Un menor tal como se escribe. Los apellidos son `null` mientras nadie los
 * toca: así, para un hijo, se enseñan los del adulto sin copiarlos en el estado
 * (y si el adulto los corrige después, el menor los sigue).
 */
export interface MenorEscrito {
  clave: number
  nombre: string
  primerApellido: string | null
  segundoApellido: string | null
  fechaNacimiento: string
  sexo: '' | 'HOMBRE' | 'MUJER'
  parentesco: Parentesco
  tipoDocumento: TipoDocumento
  dni: string
}

export interface ApellidosSugeridos { primer: string; segundo: string }

let siguienteClave = 1
export const menorVacio = (): MenorEscrito => ({
  clave: siguienteClave++, nombre: '', primerApellido: null, segundoApellido: null, fechaNacimiento: '', sexo: '', parentesco: 'HIJO', tipoDocumento: 'DNI', dni: '',
})

/** Años cumplidos hoy de un AAAA-MM-DD; null si la fecha no está completa. */
export function edadDe(nacimiento: string, hoy = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nacimiento)
  if (!m) return null
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  let edad = hoy.getFullYear() - anio
  if (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)) edad -= 1
  return edad
}

/** Los apellidos que se ven y que viajan: lo escrito o, para un hijo sin tocar, los del adulto. */
export function apellidosDe(m: MenorEscrito, sugeridos: ApellidosSugeridos) {
  const propuestos = m.parentesco === 'HIJO' ? sugeridos : { primer: '', segundo: '' }
  return { primer: m.primerApellido ?? propuestos.primer, segundo: m.segundoApellido ?? propuestos.segundo }
}

const documentoObligatorio = (m: MenorEscrito) => (edadDe(m.fechaNacimiento) ?? 0) >= EDAD_DEL_DOCUMENTO
const documentoMal = (m: MenorEscrito) => !!m.dni.trim() && !documentoValido(m.tipoDocumento, m.dni)

/** Lo que falta o no vale en un menor, para no dejar pulsar «Dar de alta». */
export function menorCompleto(m: MenorEscrito, sugeridos: ApellidosSugeridos): boolean {
  return !!m.nombre.trim() && !!apellidosDe(m, sugeridos).primer.trim() && !!m.fechaNacimiento
    && !documentoMal(m) && !(documentoObligatorio(m) && !m.dni.trim())
}

/** El menor como lo espera la API. */
export function menorParaLaApi(m: MenorEscrito, sugeridos: ApellidosSugeridos): MenorDeAltaEnSecretaria {
  const { primer, segundo } = apellidosDe(m, sugeridos)
  return {
    nombre: m.nombre.trim(),
    primerApellido: primer.trim(),
    ...(segundo.trim() ? { segundoApellido: segundo.trim() } : {}),
    fechaNacimiento: m.fechaNacimiento,
    ...(m.sexo ? { sexo: m.sexo } : {}),
    parentesco: m.parentesco,
    ...(m.dni.trim() ? { tipoDocumento: m.tipoDocumento, dni: normalizarDocumento(m.dni, m.tipoDocumento) } : {}),
  }
}

interface Props {
  menores: MenorEscrito[]
  onCambiar: (menores: MenorEscrito[]) => void
  sugeridos: ApellidosSugeridos
  /** Con el adulto, los menores son opcionales; con solo menores, el botón no los deja a cero. */
  conAdulto: boolean
}

/**
 * Los menores a cargo de un adulto. Vocabulario neutro: quien los trae puede
 * ser padre, abuela, tío o padrino, y lo que importa es qué es de cada uno.
 */
export default function MenoresDelAlta({ menores, onCambiar, sugeridos, conAdulto }: Props) {
  const cambiar = (clave: number, cambios: Partial<MenorEscrito>) => onCambiar(menores.map((m) => (m.clave === clave ? { ...m, ...cambios } : m)))
  const quitar = (clave: number) => onCambiar(menores.filter((m) => m.clave !== clave))
  const lleno = menores.length >= MAXIMO_MENORES

  return (
    <Stack spacing={2}>
      {menores.map((m, i) => {
        const apellidos = apellidosDe(m, sugeridos)
        const obligatorio = documentoObligatorio(m)
        const mal = documentoMal(m)
        const numero = `Menor ${i + 1}`
        return (
          <Box key={m.clave} component="fieldset" sx={{ m: 0, p: { xs: 1.5, sm: 2 }, border: 1, borderColor: 'divider', borderRadius: 1, minWidth: 0 }}>
            <Typography component="legend" sx={{ px: 0.5, fontSize: 13, fontWeight: 600, color: 'text.secondary' }}>{numero}</Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
              <Box sx={{ gridColumn: '1 / -1' }}>
                <TextField fullWidth required label={`${numero}: nombre`} value={m.nombre} onChange={(e) => cambiar(m.clave, { nombre: e.target.value })} />
              </Box>
              <TextField fullWidth required label={`${numero}: primer apellido`} value={apellidos.primer} onChange={(e) => cambiar(m.clave, { primerApellido: e.target.value })} />
              <TextField fullWidth label={`${numero}: segundo apellido`} value={apellidos.segundo} onChange={(e) => cambiar(m.clave, { segundoApellido: e.target.value })} />
              <TextField
                fullWidth required type="date" label={`${numero}: nacimiento`} value={m.fechaNacimiento}
                onChange={(e) => cambiar(m.clave, { fechaNacimiento: e.target.value })}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <TextField
                fullWidth select label={`${numero}: sexo`} value={m.sexo}
                onChange={(e) => cambiar(m.clave, { sexo: e.target.value as MenorEscrito['sexo'] })}
                slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
              >
                <MenuItem value="">Sin indicar</MenuItem>
                <MenuItem value="HOMBRE">Hombre</MenuItem>
                <MenuItem value="MUJER">Mujer</MenuItem>
              </TextField>
              <Box sx={{ gridColumn: '1 / -1' }}>
                <TextField
                  fullWidth select required label={`${numero}: qué es del adulto`} value={m.parentesco}
                  // Al volver a «hijo», los apellidos que se tocaron se respetan.
                  onChange={(e) => cambiar(m.clave, { parentesco: e.target.value as Parentesco })}
                >
                  {PARENTESCOS.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
                </TextField>
              </Box>
              {m.parentesco !== 'HIJO' && (
                <Alert severity="warning" sx={{ gridColumn: '1 / -1' }}>
                  Hace falta la autorización firmada de los padres.
                </Alert>
              )}
              <TextField
                fullWidth select label={`${numero}: documento`} value={m.tipoDocumento}
                onChange={(e) => cambiar(m.clave, { tipoDocumento: e.target.value as TipoDocumento })}
              >
                {TIPOS_DOCUMENTO.map((t) => <MenuItem key={t} value={t}>{NOMBRE_DOCUMENTO[t]}</MenuItem>)}
              </TextField>
              <TextField
                fullWidth required={obligatorio} label={`${numero}: número del documento`} value={m.dni}
                onChange={(e) => cambiar(m.clave, { dni: e.target.value })}
                error={mal}
                // Arriba y en pequeño, como nacimiento y sexo: grande, a 390 px
                // «Menor 1: número del documento» no cabía y se cortaba.
                slotProps={{ inputLabel: { shrink: true } }}
                helperText={mal ? ESPERADO_DOCUMENTO[m.tipoDocumento] : obligatorio ? `Obligatorio desde los ${EDAD_DEL_DOCUMENTO} años.` : `Obligatorio desde los ${EDAD_DEL_DOCUMENTO} años; antes, si lo tiene.`}
              />
            </Box>
            <Button color="error" onClick={() => quitar(m.clave)} sx={{ mt: 1.5, minHeight: 44 }} aria-label={`Quitar ${numero.toLowerCase()}`}>
              Quitar
            </Button>
          </Box>
        )
      })}
      {!conAdulto && menores.length === 0 && (
        <Typography variant="body2" color="text.secondary">Añade al menos un menor.</Typography>
      )}
      <Box>
        <Button variant="outlined" disabled={lleno} onClick={() => onCambiar([...menores, menorVacio()])} sx={{ minHeight: 44, width: { xs: '100%', sm: 'auto' } }}>
          + Añadir menor a su cargo
        </Button>
        {lleno && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Como mucho {MAXIMO_MENORES} menores en un alta.</Typography>}
      </Box>
    </Stack>
  )
}
