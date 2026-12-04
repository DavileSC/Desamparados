import { Alert, Box, Checkbox, FormControl, FormControlLabel, FormHelperText, Grid, TextField, Typography } from '@mui/material'
import { Controller, useWatch, type FieldValues, type UseFormReturn } from 'react-hook-form'
import { Link } from 'react-router-dom'
import Boton from '../../../components/Boton'
import AvisoSuave from '../../../components/AvisoSuave'
import CampoContrasena from '../../../components/CampoContrasena'
import { PARENTESCOS, PARENTESCOS_ADULTO } from '../../../lib/api/auth'
import { LONGITUD_MINIMA } from '../../../lib/politicaDeContrasena'
import { deLaCorporacion } from '../../../domain/articulos'
import { GOLD } from '../../inicio/estilos'
import {
  CamposBautismo, CamposDocumentos, Desplegable, NumeroDocumento, SelectorDocumento,
} from './CamposDePersona'
import { OPCIONES_ESTADO_CIVIL, OPCIONES_SEXO, campoDe, falloDe } from './formularioDePersona'
import { MAXIMO_ADULTOS, MAXIMO_MENORES, aniosCumplidos, type FamiliaFormData } from './schema'
import { nombreDe, type Edicion, type EditorFamilia, type Lista } from './familia'

/**
 * La familia de una solicitud: los menores a cargo de quien la manda y los
 * otros adultos de casa. Lo usan «Hazte hermano» y el alta desde la cuenta.
 *
 * Desde el 03-12-2026 cada familiar se rellena en dos pantallas propias (sus
 * datos; bautismo y documentos) en vez de en una ficha desplegada en la
 * lista: con el bautismo y los documentos de cada uno, la ficha era una pared
 * de campos. La lista solo dice quién va y deja editarlo o quitarlo.
 *
 * Dice «menor», nunca «hijo»: quien apunta puede ser un tío, un abuelo o un
 * padrino que ejerce de tutor, y sus apellidos no tienen por qué ser los del
 * niño. La lógica (quién se edita, qué campos, cómo va a la API) está en `familia.ts`.
 */
type Formulario = UseFormReturn<FamiliaFormData>
const suelto = (form: Formulario) => form as unknown as UseFormReturn<FieldValues>

const etiqueta = (lista: readonly { value: string; label: string }[], valor: string) =>
  (lista.find((p) => p.value === valor)?.label ?? '').toLowerCase()

interface ListaProps {
  form: Formulario
  editor: EditorFamilia
  /** Quien manda la solicitud, encabezando la lista. */
  titular: { nombre: string; detalle: string } | null
  /** Quienes ya están en la cuenta (desde el área de hermanos): se ven, pero no se tocan aquí. */
  yaEnElGrupo?: string[]
  /** Solo menores: quien no se hace hermano no puede apuntar a adultos. */
  soloMenores?: boolean
  conAccesoAparte: boolean
  explicacion: string
}

/** La lista de quien va en la solicitud, con «Añadir». */
export function ListaFamilia({ form, editor, titular, yaEnElGrupo, soloMenores = false, conAccesoAparte, explicacion }: ListaProps) {
  const { control, formState: { errors } } = form
  const menores = useWatch({ control, name: 'menores' })
  const adultos = useWatch({ control, name: 'adultos' })

  const conFallo = (lista: Lista, indice: number) => {
    const fallos = errors[lista]
    return Array.isArray(fallos) && !!fallos[indice]
  }

  const detalle = (lista: Lista, indice: number) => {
    if (lista === 'menores') {
      const menor = menores[indice]
      const edad = menor.fechaNacimiento ? aniosCumplidos(menor.fechaNacimiento) : null
      return ['Menor', etiqueta(PARENTESCOS, menor.parentesco), edad !== null ? `${edad} ${edad === 1 ? 'año' : 'años'}` : null].filter(Boolean).join(' · ')
    }
    const adulto = adultos[indice]
    return [
      'Adulto',
      etiqueta(PARENTESCOS_ADULTO, adulto.parentesco),
      conAccesoAparte ? 'pondrá su acceso al final' : `invitación a ${adulto.email.trim()}`,
    ].join(' · ')
  }

  const fila = (lista: Lista, indice: number) => {
    const persona = lista === 'menores' ? menores[indice] : adultos[indice]
    const nombre = nombreDe(persona)
    const mal = conFallo(lista, indice)
    return (
      <Box
        key={`${lista}-${indice}`}
        sx={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap',
          py: 0.75, pl: 2.25, pr: 0.75, backgroundColor: 'action.hover', borderLeft: '3px solid', borderLeftColor: mal ? 'error.main' : 'transparent',
        }}
      >
        <Box sx={{ minWidth: 0, py: 0.5 }}>
          <Typography sx={{ fontSize: 16, lineHeight: 1.35 }}>{nombre}</Typography>
          <Typography sx={{ fontSize: 13, color: mal ? 'error.main' : 'text.secondary', overflowWrap: 'anywhere' }}>
            {mal ? 'Hay algo que corregir: pulsa «Editar»' : detalle(lista, indice)}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex' }}>
          <Box component="button" type="button" onClick={() => editor.editar(lista, indice)} aria-label={`Editar a ${nombre}`} sx={BOTON_TEXTO(GOLD)}>
            Editar
          </Box>
          <Box component="button" type="button" onClick={() => editor.quitar(lista, indice)} aria-label={`Quitar a ${nombre}`} sx={BOTON_TEXTO('text.secondary')}>
            Quitar
          </Box>
        </Box>
      </Box>
    )
  }

  const hayAjeno = menores.some((menor) => menor.parentesco !== 'HIJO')
  const falloGeneral = errors.menores?.message ?? errors.adultos?.message
  const verAdultos = !soloMenores

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary', maxWidth: '60ch' }}>{explicacion}</Typography>

      <Box sx={{ display: 'grid', gap: 1 }}>
        {titular && (
          <Box sx={{ py: 1.75, px: 2.25, backgroundColor: 'action.hover' }}>
            <Typography sx={{ fontSize: 16, lineHeight: 1.35 }}>{titular.nombre}</Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{titular.detalle}</Typography>
          </Box>
        )}
        {yaEnElGrupo && yaEnElGrupo.length > 0 && (
          <Box sx={{ py: 1 }}>
            <Typography sx={{ fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary' }}>Ya en tu cuenta</Typography>
            <Typography sx={{ fontSize: 15 }}>{yaEnElGrupo.join(' · ')}</Typography>
          </Box>
        )}
        {verAdultos && adultos.map((_, indice) => fila('adultos', indice))}
        {menores.map((_, indice) => fila('menores', indice))}
      </Box>

      {hayAjeno && (
        <AvisoSuave sx={{ fontSize: 14 }}>
          Para un menor que no es hijo o hija tuya, Secretaría te pedirá la autorización firmada de sus padres o tutores
          legales antes de aprobar el alta.
        </AvisoSuave>
      )}

      {typeof falloGeneral === 'string' && (
        <Alert severity="error" role="alert" sx={{ fontSize: 14 }}>{falloGeneral}</Alert>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap', mt: 0.5 }}>
        {verAdultos && adultos.length < MAXIMO_ADULTOS && (
          <Boton type="button" appVariant="claro" onClick={() => editor.anadir('adultos')} sx={{ borderRadius: '3px', height: 44 }}>
            Añadir un adulto
          </Boton>
        )}
        {menores.length < MAXIMO_MENORES && (
          <Boton type="button" appVariant="claro" onClick={() => editor.anadir('menores')} sx={{ borderRadius: '3px', height: 44 }}>
            {soloMenores && menores.length > 0 ? 'Añadir otro menor' : 'Añadir un menor'}
          </Boton>
        )}
      </Box>
    </Box>
  )
}

/** Lo que pone el adulto en su pantalla de acceso (para borrar sus fallos al cambiar quién la rellena). */
const CAMPOS_DEL_ACCESO = ['email', 'password', 'repetir', 'aceptarPolitica'] as const

const BOTON_TEXTO = (color: string) => ({
  appearance: 'none', border: 0, background: 'none', font: 'inherit', fontSize: 14, color, px: 1.5, minHeight: 44, cursor: 'pointer',
  '&:focus-visible': { outline: `2px solid ${GOLD}`, outlineOffset: -2 },
}) as const

interface PantallaProps {
  form: Formulario
  edicion: Edicion
  hoy: string
  /** Los del titular: se proponen al menor que es hijo o hija. */
  primerApellidoDelTitular: string
  segundoApellidoDelTitular?: string
  conAccesoAparte: boolean
}

/** Las dos pantallas de un familiar: sus datos, y su bautismo con sus documentos. */
export function PantallaFamiliar({ form, edicion, hoy, primerApellidoDelTitular, segundoApellidoDelTitular = '', conAccesoAparte }: PantallaProps) {
  const libre = suelto(form)
  const { lista, indice, pantalla } = edicion
  const prefijo = `${lista}.${indice}.`
  const mismoDomicilio = useWatch({ control: form.control, name: `adultos.${indice}.mismoDomicilio` as const })

  if (pantalla === 1) {
    return (
      <Grid container spacing={{ xs: 1.5, md: 2 }}>
        <Grid size={{ xs: 12 }}>
          <Typography sx={{ fontSize: 15, lineHeight: 1.6, color: 'text.secondary' }}>Nada es obligatorio: lo que falte lo pide Secretaría.</Typography>
        </Grid>
        <CamposBautismo form={libre} prefijo={prefijo} hoy={hoy} />
        <CamposDocumentos form={libre} prefijo={prefijo} />
      </Grid>
    )
  }

  // Al pasar a hijo o hija se proponen los apellidos del titular, si aún no se
  // ha escrito otro; al dejar de serlo se retiran, que es justo el error que se
  // colaba con un sobrino.
  const cambiarParentesco = (valor: string) => {
    const actual = form.getValues(`menores.${indice}.primerApellido`)
    if (valor === 'HIJO' && !actual) {
      form.setValue(`menores.${indice}.primerApellido`, primerApellidoDelTitular)
    } else if (valor !== 'HIJO' && actual === primerApellidoDelTitular) {
      form.setValue(`menores.${indice}.primerApellido`, '')
      if (form.getValues(`menores.${indice}.segundoApellido`) === segundoApellidoDelTitular) form.setValue(`menores.${indice}.segundoApellido`, '')
    }
  }

  const comunes = (
    <>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField label="Nombre" {...campoDe(libre, `${prefijo}nombre`)} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField label="Primer apellido" {...campoDe(libre, `${prefijo}primerApellido`)} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField label="Segundo apellido (opcional)" {...campoDe(libre, `${prefijo}segundoApellido`)} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField
          label="Fecha de nacimiento"
          type="date"
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoy } }}
          {...campoDe(libre, `${prefijo}fechaNacimiento`)}
        />
      </Grid>
    </>
  )

  if (lista === 'menores') {
    return (
      <Grid container spacing={{ xs: 1.5, md: 2 }}>
        {comunes}
        <Grid size={{ xs: 12, sm: 6 }}>
          <Desplegable form={libre} ruta={`${prefijo}parentesco`} etiqueta="Es tu…" opciones={PARENTESCOS} alCambiar={cambiarParentesco} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Su correo (opcional)" type="email" {...campoDe(libre, `${prefijo}email`, 'Si tiene. Si no, se usa el tuyo.')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <SelectorDocumento form={libre} prefijo={prefijo} opcionalSi="si tiene" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <NumeroDocumento form={libre} prefijo={prefijo} opcionalSi="si tiene" />
        </Grid>
      </Grid>
    )
  }

  return (
    <Grid container spacing={{ xs: 1.5, md: 2 }}>
      {comunes}
      <Grid size={{ xs: 12, sm: 6 }}>
        <SelectorDocumento form={libre} prefijo={prefijo} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <NumeroDocumento form={libre} prefijo={prefijo} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <Desplegable form={libre} ruta={`${prefijo}sexo`} etiqueta="Sexo" opciones={OPCIONES_SEXO} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <Desplegable form={libre} ruta={`${prefijo}estadoCivil`} etiqueta="Estado civil" opciones={OPCIONES_ESTADO_CIVIL} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <Desplegable form={libre} ruta={`${prefijo}parentesco`} etiqueta="Es tu…" opciones={PARENTESCOS_ADULTO} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField label="Su teléfono (opcional)" type="tel" {...campoDe(libre, `${prefijo}telefono`, 'Si es otro que el tuyo.')} />
      </Grid>
      {!conAccesoAparte && (
        <Grid size={{ xs: 12 }}>
          <TextField label="Su correo" type="email" {...campoDe(libre, `${prefijo}email`, 'El suyo, no el tuyo: le llegará la invitación para entrar.')} />
        </Grid>
      )}
      <Grid size={{ xs: 12 }}>
        <Controller
          control={form.control}
          name={`adultos.${indice}.mismoDomicilio`}
          render={({ field }) => (
            <FormControlLabel
              control={<Checkbox checked={field.value} onChange={(e) => field.onChange(e.target.checked)} sx={{ mt: '-6px' }} />}
              label="Vive en tu mismo domicilio"
              slotProps={{ typography: { sx: { fontSize: 16, lineHeight: 1.5, pt: '3px' } } }}
              sx={{ alignItems: 'flex-start' }}
            />
          )}
        />
      </Grid>
      {!mismoDomicilio && (
        <>
          <Grid size={{ xs: 12 }}>
            <TextField label="Dirección" {...campoDe(libre, `${prefijo}direccion`)} />
          </Grid>
          <Grid size={{ xs: 5, sm: 4 }}>
            <TextField label="Código postal" slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 5 } }} {...campoDe(libre, `${prefijo}codigoPostal`)} />
          </Grid>
          <Grid size={{ xs: 7, sm: 8 }}>
            <TextField label="Población" {...campoDe(libre, `${prefijo}poblacion`)} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField label="Provincia (opcional)" {...campoDe(libre, `${prefijo}provincia`)} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField label="País (opcional)" {...campoDe(libre, `${prefijo}pais`)} />
          </Grid>
        </>
      )}
    </Grid>
  )
}

interface AccesoProps {
  form: Formulario
  indice: number
  /** Quien manda la solicitud: su nombre para el aviso. */
  quienManda: string
  politica: React.ReactNode
}

/**
 * La pantalla de acceso de otro adulto, que rellena él: su correo, su
 * contraseña y lo que acepta, que no puede aceptar otro por él. Si no está
 * delante («no está ahora»), basta su correo: le llega una invitación.
 */
export function AccesoDeFamiliar({ form, indice, quienManda, politica }: AccesoProps) {
  const libre = suelto(form)
  const prefijo = `adultos.${indice}.`
  const [nombre, presente] = useWatch({ control: form.control, name: [`adultos.${indice}.nombre`, `adultos.${indice}.presente`] })
  const suNombre = nombre.trim() || 'Esta persona'
  const politicaFallo = falloDe(libre, `${prefijo}aceptarPolitica`)

  /**
   * «No está ahora» / «está aquí». El correo tiene el foco al abrir la
   * pantalla y el formulario valida al perderlo: pulsar el enlace lo dejaba
   * en rojo («falta el correo») antes de escribir nada. El enlace no se lleva
   * el foco (mousedown), se borran los fallos de este acceso y el foco vuelve
   * al correo, que además deja la pantalla a su altura (el formulario encoge).
   */
  const cambiarPresencia = () => {
    form.setValue(`adultos.${indice}.presente`, !presente)
    form.clearErrors(CAMPOS_DEL_ACCESO.map((c) => `adultos.${indice}.${c}`) as never)
    form.setFocus(`adultos.${indice}.email`)
  }

  return (
    <Grid container spacing={{ xs: 1.5, md: 2 }}>
      <Grid size={{ xs: 12 }}>
        <Typography sx={{ fontSize: 14, lineHeight: 1.6, p: '12px 14px', backgroundColor: 'action.hover', borderLeft: `3px solid ${GOLD}` }}>
          {presente
            ? `${suNombre}, esta pantalla es tuya: tu correo, tu contraseña y lo que aceptas. ${quienManda} no puede aceptarlo por ti.`
            : `${suNombre} no está ahora: escribe su correo y le llegará una invitación para poner su contraseña y aceptar lo suyo.`}
        </Typography>
        <Box
          component="button"
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={cambiarPresencia}
          sx={{ ...BOTON_TEXTO(GOLD), px: 0, textDecoration: 'underline', textUnderlineOffset: 3 }}
        >
          {presente ? `${suNombre} no está ahora` : `${suNombre} está aquí`}
        </Box>
      </Grid>
      <Grid size={{ xs: 12 }}>
        <TextField
          label={presente ? 'Tu correo' : 'Su correo'}
          type="email"
          autoComplete="off"
          {...campoDe(libre, `${prefijo}email`, `Distinto del de ${quienManda}: cada adulto entra con el suyo.`)}
        />
      </Grid>
      {presente && (
        <>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CampoContrasena
              label="Contraseña"
              autoComplete="new-password"
              {...campoDe(libre, `${prefijo}password`, `Al menos ${LONGITUD_MINIMA} caracteres.`)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CampoContrasena label="Repítela" autoComplete="new-password" {...campoDe(libre, `${prefijo}repetir`)} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Casilla form={libre} ruta={`${prefijo}boletin`} texto="Quiero recibir el boletín de noticias por correo" />
            <Casilla form={libre} ruta={`${prefijo}autorizaImagen`} texto={`Autorizo que se publiquen en la web y en las redes ${deLaCorporacion()} las fotos de cultos y salidas en que aparezca`} />
            <FormControl error={!!politicaFallo} sx={{ mt: 0.5, display: 'flex' }}>
              <Casilla form={libre} ruta={`${prefijo}aceptarPolitica`} texto={politica} />
              {politicaFallo && <FormHelperText sx={{ ml: '33px', mt: 0, fontSize: 13 }}>{politicaFallo.message}</FormHelperText>}
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Typography sx={{ fontSize: 14, lineHeight: 1.6, color: 'text.secondary' }}>
              Al enviar se crean las cuentas. A tu correo llegará un aviso: «Se ha creado tu cuenta; si no has sido tú, avísanos».
            </Typography>
          </Grid>
        </>
      )}
    </Grid>
  )
}

/** Una casilla registrada en el formulario, con su texto a la altura de la marca. */
export function Casilla({ form, ruta, texto }: { form: UseFormReturn<FieldValues>; ruta: string; texto: React.ReactNode }) {
  return (
    <Controller
      control={form.control}
      name={ruta}
      render={({ field }) => (
        <FormControlLabel
          control={<Checkbox checked={!!field.value} onChange={(e) => field.onChange(e.target.checked)} onBlur={field.onBlur} slotProps={{ input: { ref: field.ref } }} sx={{ mt: '-6px' }} />}
          label={texto}
          slotProps={{ typography: { sx: { fontSize: 16, lineHeight: 1.5, pt: '3px' } } }}
          sx={{ alignItems: 'flex-start', display: 'flex', mb: 1 }}
        />
      )}
    />
  )
}

/** El enlace a la política, para el texto de «Acepto…». */
export const TextoPolitica = () => (
  <>
    He leído y acepto la{' '}
    <Box component={Link} to="/politica-privacidad" target="_blank" rel="noopener" sx={{ color: 'secondary.main', textDecoration: 'underline', textUnderlineOffset: 3 }}>
      política de privacidad
    </Box>
  </>
)
