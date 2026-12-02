import { FormControl, FormControlLabel, FormLabel, Grid, MenuItem, Radio, RadioGroup, TextField, Typography } from '@mui/material'
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form'
import type { CuotaFormData } from './schema'

const TITULARIDAD = {
  PROPIA: 'Sí, soy titular',
  FAMILIAR_HERMANO: 'No, es un familiar hermano/a',
  OTRA_PERSONA: 'No, es otra persona',
} as const

/**
 * La cuota: domiciliada (con el IBAN y quién es el titular de la cuenta) o en
 * Secretaría. Es el mismo paso en «Hazte hermano» y en el alta desde la
 * cuenta, y solo toca estos cuatro campos del formulario que lo lleve.
 */
export default function PasoCuota({ form, explicacion }: { form: UseFormReturn<CuotaFormData>; explicacion: string }) {
  const { control, register, formState: { errors } } = form
  const formaPago = useWatch({ control, name: 'formaPago' })
  const titularidad = useWatch({ control, name: 'titularidad' })
  const campo = (nombre: 'iban' | 'titularCuenta') => ({
    fullWidth: true,
    error: !!errors[nombre],
    helperText: errors[nombre]?.message,
    ...register(nombre),
  })

  return (
    <>
      <Grid size={{ xs: 12 }}>
        <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary', maxWidth: '60ch' }}>{explicacion}</Typography>
      </Grid>
      <Grid size={{ xs: 12 }}>
        <Controller
          control={control}
          name="formaPago"
          render={({ field }) => (
            <TextField select label="Forma de pago" fullWidth {...field} error={!!errors.formaPago} helperText={errors.formaPago?.message}>
              <MenuItem value="DOMICILIACION">Domiciliación bancaria</MenuItem>
              <MenuItem value="EFECTIVO">En Secretaría</MenuItem>
            </TextField>
          )}
        />
      </Grid>
      {formaPago === 'DOMICILIACION' && (
        <>
          <Grid size={{ xs: 12 }}>
            <TextField
              label="IBAN"
              autoComplete="off"
              placeholder="ES00 0000 0000 0000 0000 0000"
              slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
              {...campo('iban')}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <FormControl>
              <FormLabel id="alta-titularidad" sx={{ fontSize: 15, color: 'text.primary', '&.Mui-focused': { color: 'text.primary' } }}>
                ¿Eres titular de la cuenta?
              </FormLabel>
              <Controller
                control={control}
                name="titularidad"
                render={({ field }) => (
                  <RadioGroup aria-labelledby="alta-titularidad" {...field}>
                    {(Object.entries(TITULARIDAD) as [keyof typeof TITULARIDAD, string][]).map(([valor, texto]) => (
                      <FormControlLabel key={valor} value={valor} control={<Radio />} label={texto} />
                    ))}
                  </RadioGroup>
                )}
              />
            </FormControl>
          </Grid>
          {titularidad !== 'PROPIA' && (
            <Grid size={{ xs: 12 }}>
              <TextField label="Nombre y apellidos del titular" autoComplete="off" {...campo('titularCuenta')} />
            </Grid>
          )}
        </>
      )}
    </>
  )
}
