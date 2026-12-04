import { useId } from 'react'
import { Box, FormHelperText, Grid, MenuItem, TextField, Typography } from '@mui/material'
import { Controller, useWatch, type FieldValues, type UseFormReturn } from 'react-hook-form'
import { AYUDA_DOCUMENTO, NOMBRE_DOCUMENTO, TIPOS_DOCUMENTO, type TipoDocumento } from '../../../lib/validacion/identidad'
import { reducirFoto } from '../../../lib/reducirFoto'
import { MARCA } from '../../../theme/marca'
import { GOLD } from '../../inicio/estilos'
import CampoDocumento from './CampoDocumento'
import { DOCUMENTOS_ALTA } from './schema'
import { campoDe, falloDe } from './formularioDePersona'
import { FILETE_TARJETA } from './temaTarjeta'

/**
 * Los campos que se repiten en cada persona del alta: quien la manda, otro
 * adulto o un menor. Reciben el formulario sin tipar y el prefijo de la
 * persona (`''`, `adultos.0.`, `menores.2.`), porque son los mismos campos en
 * sitios distintos del formulario.
 */
type Formulario = UseFormReturn<FieldValues>

const opcional = (etiqueta: string, cual = 'opcional') => `${etiqueta} (${cual})`

/**
 * DNI, NIE o pasaporte: tres botones en fila, como en la maqueta. Con
 * `opcional` (un menor), pulsar el elegido lo quita: no tiene documento.
 */
export function SelectorDocumento({ form, prefijo, opcionalSi }: { form: Formulario; prefijo: string; opcionalSi?: string }) {
  const id = useId()
  const ruta = `${prefijo}tipoDocumento`
  const fallo = falloDe(form, ruta)
  return (
    <Controller
      control={form.control}
      name={ruta}
      render={({ field }) => (
        <Box sx={{ minWidth: 0 }}>
          <Typography id={id} sx={{ fontSize: 13, color: 'text.secondary', mb: 0.75 }}>
            {opcionalSi ? opcional('Documento', opcionalSi) : 'Documento'}
          </Typography>
          <Box
            role="radiogroup"
            aria-labelledby={id}
            aria-invalid={!!fallo || undefined}
            sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', border: '1px solid', borderColor: fallo ? 'error.main' : FILETE_TARJETA, borderRadius: '3px', overflow: 'hidden' }}
          >
            {TIPOS_DOCUMENTO.map((tipo: TipoDocumento) => {
              const elegido = field.value === tipo
              return (
                <Box
                  key={tipo}
                  component="button"
                  type="button"
                  role="radio"
                  aria-checked={elegido}
                  // Solo el elegido (o el primero, sin elegir) entra con el tabulador.
                  tabIndex={elegido || (!field.value && tipo === 'DNI') ? 0 : -1}
                  onClick={() => {
                    field.onChange(elegido && opcionalSi ? '' : tipo)
                    field.onBlur()
                  }}
                  onKeyDown={(e: React.KeyboardEvent<HTMLButtonElement>) => {
                    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                    e.preventDefault()
                    const actual = TIPOS_DOCUMENTO.indexOf(tipo)
                    const otro = TIPOS_DOCUMENTO[(actual + (e.key === 'ArrowRight' ? 1 : 2)) % 3]
                    field.onChange(otro)
                    const hermanos = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
                    hermanos?.[TIPOS_DOCUMENTO.indexOf(otro)]?.focus()
                  }}
                  sx={{
                    appearance: 'none', border: 0, font: 'inherit', fontSize: 14, minHeight: 46, px: 0.75, cursor: 'pointer',
                    backgroundColor: elegido ? MARCA.principal : 'transparent',
                    color: elegido ? 'common.white' : 'text.secondary',
                    '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: -2 },
                  }}
                >
                  {NOMBRE_DOCUMENTO[tipo]}
                </Box>
              )
            })}
          </Box>
          {fallo && <FormHelperText error sx={{ mx: 0 }}>{fallo.message}</FormHelperText>}
        </Box>
      )}
    />
  )
}

/** El número del documento, con la ayuda del tipo elegido. */
export function NumeroDocumento({ form, prefijo, opcionalSi }: { form: Formulario; prefijo: string; opcionalSi?: string }) {
  const tipo = useWatch({ control: form.control, name: `${prefijo}tipoDocumento` }) as TipoDocumento | ''
  return (
    <TextField
      label={opcionalSi ? opcional('Número', opcionalSi) : 'Número'}
      disabled={!tipo && !!opcionalSi}
      slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
      {...campoDe(form, `${prefijo}dni`, tipo ? AYUDA_DOCUMENTO[tipo] : 'Elige antes el tipo de documento.')}
    />
  )
}

/** Un desplegable controlado (sexo, estado civil, parentesco). */
export function Desplegable({ form, ruta, etiqueta, opciones, alCambiar }: {
  form: Formulario; ruta: string; etiqueta: string; opciones: readonly { value: string; label: string }[]; alCambiar?: (valor: string) => void
}) {
  const fallo = falloDe(form, ruta)
  return (
    <Controller
      control={form.control}
      name={ruta}
      render={({ field }) => (
        <TextField
          select
          label={etiqueta}
          fullWidth
          {...field}
          onChange={(e) => { field.onChange(e); alCambiar?.(e.target.value) }}
          error={!!fallo}
          helperText={fallo?.message}
        >
          {opciones.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
        </TextField>
      )}
    />
  )
}

/** Fecha, lugar y parroquia del bautismo: nada obligatorio. */
export function CamposBautismo({ form, prefijo, hoy }: { form: Formulario; prefijo: string; hoy: string }) {
  return (
    <>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField
          label={opcional('Fecha de bautismo')}
          type="date"
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }}
          {...campoDe(form, `${prefijo}fechaBautismo`)}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField label={opcional('Bautizado en')} autoComplete="off" {...campoDe(form, `${prefijo}lugarBautismo`, 'La localidad.')} />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <TextField label={opcional('Parroquia')} autoComplete="off" {...campoDe(form, `${prefijo}parroquiaBautismo`)} />
      </Grid>
    </>
  )
}

/**
 * La foto y la partida de bautismo. Las fotos se reducen al elegirlas (ver
 * `reducirFoto`): así lo que se comprueba y se manda es lo reducido, y una
 * foto del móvil de 7 MB no se rechaza por pesar más de 5.
 */
export function CamposDocumentos({ form, prefijo }: { form: Formulario; prefijo: string }) {
  return (
    <>
      {(['foto', 'certificadoBautismo'] as const).map((cual) => (
        <Grid key={cual} size={{ xs: 12, sm: 6 }}>
          <Controller
            control={form.control}
            name={`${prefijo}${cual}`}
            render={({ field }) => (
              <CampoDocumento
                etiqueta={cual === 'foto' ? 'Foto' : 'Partida de bautismo'}
                ayuda={`${DOCUMENTOS_ALTA[cual].ayuda} Hasta ${DOCUMENTOS_ALTA[cual].megas} MB.`}
                aceptar={DOCUMENTOS_ALTA[cual].extensiones}
                valor={field.value as File | null}
                onCambiar={async (fichero) => {
                  field.onChange(fichero ? await reducirFoto(fichero) : null)
                  void form.trigger(`${prefijo}${cual}`)
                }}
                error={falloDe(form, `${prefijo}${cual}`)?.message}
              />
            )}
          />
        </Grid>
      ))}
    </>
  )
}
