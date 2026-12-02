import { useState } from 'react'
import { Alert, Box, Grid, MenuItem, TextField, Typography } from '@mui/material'
import { useWatch, type FieldError, type UseFormReturn } from 'react-hook-form'
import Boton from '../../../components/Boton'
import AvisoSuave from '../../../components/AvisoSuave'
import { PARENTESCOS, PARENTESCOS_ADULTO } from '../../../lib/api/auth'
import { GOLD, SERIF } from '../../inicio/estilos'
import { FILETE_TARJETA } from './temaTarjeta'
import {
  MAXIMO_ADULTOS, MAXIMO_MENORES, adultoVacio, aniosCumplidos, menorVacio, type FamiliaFormData,
} from './schema'

type Lista = 'menores' | 'adultos'
type CampoPersona = 'nombre' | 'primerApellido' | 'segundoApellido' | 'fechaNacimiento' | 'dni' | 'email' | 'parentesco'

interface Props {
  /**
   * El formulario que lleva a la familia. Es el de «Hazte hermano» o el del
   * alta desde la cuenta: los dos tienen `menores` y `adultos`, y es lo único
   * que este paso toca.
   */
  form: UseFormReturn<FamiliaFormData>
  /** Quien manda la solicitud, encabezando la lista. */
  titular: { nombre: string; detalle: string } | null
  /** Quienes ya están en la cuenta (desde el área de hermanos): se ven, pero no se tocan aquí. */
  yaEnElGrupo?: string[]
  /** Los del titular: se proponen como respaldo, solo cuando es hijo o hija. */
  primerApellidoDelTitular: string
  hoy: string
  /** Si quien manda la solicitud cuenta como una persona más (se hace hermano). */
  titularCuenta: boolean
}

const etiqueta = (lista: readonly { value: string; label: string }[], valor: string) =>
  (lista.find((p) => p.value === valor)?.label ?? '').toLowerCase()

/**
 * El paso de la familia: los menores a cargo de quien manda la solicitud y los
 * otros adultos de casa, en una sola lista.
 *
 * Cada persona se rellena en su ficha y, con «Listo», se pliega en una línea
 * que dice quién es: así una familia de cinco no es una pared de campos. Una
 * ficha con algo mal no se pliega, para que se vea qué corregir.
 *
 * Dice «menor», nunca «hijo»: quien apunta puede ser un tío, un abuelo o un
 * padrino que ejerce de tutor, y sus apellidos no tienen por qué ser los del
 * niño. Los adultos traen su DNI y su correo porque tendrán su propia cuenta,
 * y lo que es suyo (bautismo, foto, consentimiento, contraseña) lo pone cada
 * uno desde la invitación que le llega.
 */
export default function PasoFamilia({ form, titular, yaEnElGrupo, primerApellidoDelTitular, hoy, titularCuenta }: Props) {
  const { control, register, setValue, getValues, trigger, formState: { errors } } = form
  const menores = useWatch({ control, name: 'menores' })
  const adultos = useWatch({ control, name: 'adultos' })
  // Las plegadas, por lista y posición. Al quitar a alguien, las de detrás se corren.
  const [plegadas, setPlegadas] = useState<Record<Lista, number[]>>({ menores: [], adultos: [] })

  const fallosDe = (lista: Lista, indice: number) => {
    const fallos = errors[lista]
    return Array.isArray(fallos) ? (fallos[indice] as Partial<Record<CampoPersona, FieldError>> | undefined) : undefined
  }

  const anadir = (lista: Lista) => {
    if (lista === 'menores') setValue('menores', [...getValues('menores'), { ...menorVacio }], { shouldValidate: false })
    else setValue('adultos', [...getValues('adultos'), { ...adultoVacio }], { shouldValidate: false })
  }

  const quitar = (lista: Lista, indice: number) => {
    if (lista === 'menores') setValue('menores', getValues('menores').filter((_, i) => i !== indice), { shouldValidate: false })
    else setValue('adultos', getValues('adultos').filter((_, i) => i !== indice), { shouldValidate: false })
    setPlegadas((antes) => ({ ...antes, [lista]: antes[lista].filter((i) => i !== indice).map((i) => (i > indice ? i - 1 : i)) }))
  }

  const plegar = async (lista: Lista, indice: number) => {
    if (await trigger(`${lista}.${indice}`, { shouldFocus: true })) {
      setPlegadas((antes) => ({ ...antes, [lista]: [...antes[lista], indice] }))
    }
  }

  const desplegar = (lista: Lista, indice: number) =>
    setPlegadas((antes) => ({ ...antes, [lista]: antes[lista].filter((i) => i !== indice) }))

  // Al pasar a hijo/a se propone el primer apellido del titular, si aún no se
  // ha escrito otro; al dejar de serlo se retira, que es justo el error que se
  // colaba con un sobrino.
  const cambiarParentesco = (indice: number, valor: string) => {
    const actual = getValues(`menores.${indice}.primerApellido`)
    if (valor === 'HIJO' && !actual) {
      setValue(`menores.${indice}.primerApellido`, primerApellidoDelTitular)
    } else if (valor !== 'HIJO' && actual === primerApellidoDelTitular) {
      setValue(`menores.${indice}.primerApellido`, '')
    }
  }

  const resumen = (lista: Lista, indice: number) => {
    if (lista === 'menores') {
      const menor = menores[indice]
      const edad = menor.fechaNacimiento ? aniosCumplidos(menor.fechaNacimiento) : null
      return [
        'Menor',
        etiqueta(PARENTESCOS, menor.parentesco),
        edad !== null ? `${edad} ${edad === 1 ? 'año' : 'años'}` : null,
        menor.dni.trim() ? menor.dni.trim().toUpperCase() : 'sin DNI',
      ].filter(Boolean).join(' · ')
    }
    const adulto = adultos[indice]
    return ['Adulto', etiqueta(PARENTESCOS_ADULTO, adulto.parentesco), `invitación a ${adulto.email.trim()}`].join(' · ')
  }

  const personas = menores.length + adultos.length + (titularCuenta ? 1 : 0)
  const hayAjeno = menores.some((menor) => menor.parentesco !== 'HIJO')
  const falloGeneral = errors.menores?.message ?? errors.adultos?.message

  const fichaAbierta = (lista: Lista, indice: number) => {
    const fallo = fallosDe(lista, indice)
    const numero = indice + 1
    const nombre = lista === 'menores' ? `Menor ${numero}` : `Adulto ${numero}`
    const campo = (nombreCampo: Exclude<CampoPersona, 'parentesco'>, ayuda?: string) => ({
      fullWidth: true,
      error: !!fallo?.[nombreCampo],
      helperText: fallo?.[nombreCampo]?.message ?? ayuda,
      ...register(`${lista}.${indice}.${nombreCampo}`),
    })
    const persona = lista === 'menores' ? menores[indice] : adultos[indice]

    return (
      <Box
        key={`${lista}-${indice}`}
        component="fieldset"
        sx={{ border: '1px solid', borderColor: GOLD, borderRadius: '3px', p: { xs: 1.5, md: 2 }, m: 0, minWidth: 0 }}
      >
        <Box component="legend" sx={{ px: 0.75, fontSize: 13, color: 'text.secondary' }}>{nombre}</Box>
        <Grid container spacing={{ xs: 1.5, md: 2 }}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              label="Es mi…"
              fullWidth
              value={persona.parentesco}
              error={!!fallo?.parentesco}
              helperText={fallo?.parentesco?.message}
              {...register(`${lista}.${indice}.parentesco`, lista === 'menores'
                ? { onChange: (e: { target: { value: string } }) => cambiarParentesco(indice, e.target.value) }
                : {})}
            >
              {(lista === 'menores' ? PARENTESCOS : PARENTESCOS_ADULTO).map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Fecha de nacimiento"
              type="date"
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }}
              {...campo('fechaNacimiento')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField label="Nombre" {...campo('nombre')} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField label="Primer apellido" {...campo('primerApellido')} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField label="Segundo apellido" {...campo('segundoApellido')} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label={lista === 'menores' ? 'DNI/NIE (si ya tiene)' : 'DNI/NIE'}
              slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
              {...campo('dni', lista === 'menores' ? 'Desde los 14 años suelen tenerlo.' : 'Con la letra final.')}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              label={lista === 'menores' ? 'Su email (si tiene)' : 'Su correo (el suyo, no el tuyo)'}
              type="email"
              {...campo('email', lista === 'menores' ? 'Si no, se usa el tuyo.' : undefined)}
            />
          </Grid>
          {lista === 'adultos' && (
            <Grid size={{ xs: 12 }}>
              <Typography sx={{ fontSize: 14, lineHeight: 1.55, color: 'text.secondary' }}>
                {`A ${persona.nombre.trim() || 'esta persona'} le llegará un correo para completar su alta: bautismo, foto, su consentimiento y su contraseña. Eso lo pone y lo acepta cada uno.`}
              </Typography>
            </Grid>
          )}
        </Grid>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
          <Boton type="button" appVariant="outline" onClick={() => quitar(lista, indice)} sx={{ borderRadius: '3px', height: 40 }} aria-label={`Quitar a ${nombre.toLowerCase()}`}>
            Quitar
          </Boton>
          <Boton type="button" onClick={() => void plegar(lista, indice)} sx={{ borderRadius: '3px', height: 40, px: 3 }}>
            Listo
          </Boton>
        </Box>
      </Box>
    )
  }

  const lineaPlegada = (lista: Lista, indice: number) => {
    const persona = lista === 'menores' ? menores[indice] : adultos[indice]
    const nombre = [persona.nombre, persona.primerApellido, persona.segundoApellido].map((t) => t.trim()).filter(Boolean).join(' ')
    return (
      <Box
        key={`${lista}-${indice}`}
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap', p: { xs: 1.5, md: 2 }, border: '1px solid', borderColor: FILETE_TARJETA, borderRadius: '3px' }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontFamily: SERIF, fontSize: 17, lineHeight: 1.3 }}>{nombre}</Typography>
          <Typography sx={{ fontSize: 13.5, color: 'text.secondary', overflowWrap: 'anywhere' }}>{resumen(lista, indice)}</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Boton type="button" appVariant="outline" onClick={() => desplegar(lista, indice)} sx={{ borderRadius: '3px', height: 36 }} aria-label={`Editar a ${nombre}`}>
            Editar
          </Boton>
          <Boton type="button" appVariant="outline" onClick={() => quitar(lista, indice)} sx={{ borderRadius: '3px', height: 36 }} aria-label={`Quitar a ${nombre}`}>
            Quitar
          </Boton>
        </Box>
      </Box>
    )
  }

  const persona = (lista: Lista, indice: number) =>
    plegadas[lista].includes(indice) && !fallosDe(lista, indice) ? lineaPlegada(lista, indice) : fichaAbierta(lista, indice)

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary', maxWidth: '60ch' }}>
        Añade a quien quieras apuntar contigo. Los menores van a tu cargo; cada adulto tendrá su propia cuenta.
      </Typography>

      {titular && (
        <Box sx={{ p: { xs: 1.5, md: 2 }, borderLeft: `3px solid ${GOLD}`, backgroundColor: 'action.hover' }}>
          <Typography sx={{ fontFamily: SERIF, fontSize: 17, lineHeight: 1.3 }}>{titular.nombre}</Typography>
          <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>{titular.detalle}</Typography>
        </Box>
      )}

      {yaEnElGrupo && yaEnElGrupo.length > 0 && (
        <Box>
          <Typography sx={{ fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary' }}>Ya en tu cuenta</Typography>
          <Typography sx={{ fontSize: 15 }}>{yaEnElGrupo.join(' · ')}</Typography>
        </Box>
      )}

      {yaEnElGrupo && (menores.length > 0 || adultos.length > 0) && (
        <Typography sx={{ fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary', mt: 1 }}>Nuevos en esta solicitud</Typography>
      )}

      {menores.map((_, indice) => persona('menores', indice))}
      {adultos.map((_, indice) => persona('adultos', indice))}

      {hayAjeno && (
        <AvisoSuave sx={{ fontSize: 14 }}>
          Para un menor que no es hijo o hija tuya, Secretaría te pedirá la autorización firmada de sus padres o tutores
          legales cuando pases a formalizar el alta.
        </AvisoSuave>
      )}

      {typeof falloGeneral === 'string' && (
        <Alert severity="error" role="alert" sx={{ fontSize: 14 }}>{falloGeneral}</Alert>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mt: 0.5 }}>
        {menores.length < MAXIMO_MENORES && (
          <Boton type="button" appVariant="outline" onClick={() => anadir('menores')} sx={{ borderRadius: '3px', height: 44 }}>
            Añadir un menor
          </Boton>
        )}
        {adultos.length < MAXIMO_ADULTOS && (
          <Boton type="button" appVariant="outline" onClick={() => anadir('adultos')} sx={{ borderRadius: '3px', height: 44 }}>
            Añadir un adulto
          </Boton>
        )}
        <Typography aria-live="polite" sx={{ fontSize: 13, color: 'text.secondary', ml: 'auto' }}>
          {`${personas} ${personas === 1 ? 'persona' : 'personas'}`}
        </Typography>
      </Box>
    </Box>
  )
}
