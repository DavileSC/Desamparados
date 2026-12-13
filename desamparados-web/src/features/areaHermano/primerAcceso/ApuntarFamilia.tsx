import { useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Alert, Box, Typography } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import Boton from '../../../components/Boton'
import TarjetaCristal from '../../../components/TarjetaCristal'
import { PARENTESCOS, PARENTESCOS_ADULTO } from '../../../lib/api/auth'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { apuntarFamiliaEnElPrimerAcceso } from '../../../lib/api/primerAcceso'
import type { ApiProfile } from '../../../lib/api/perfil'
import { hoy as hoyAqui } from '../../../lib/fechas'
import { useAuthStore } from '../../altas/auth/store'
import { PantallaFamiliar } from '../../altas/public/PasoFamilia'
import { adultoParaLaApi, camposDePantalla, menorParaLaApi, nombreDe, type Lista } from '../../altas/public/familia'
import { adultoVacio, aniosCumplidos, familiaShape, menorVacio, revisarFamilia, type FamiliaFormData } from '../../altas/public/schema'
import { temaTarjeta } from '../../altas/public/temaTarjeta'

/** Quien se ha apuntado desde el asistente y espera a Secretaría: una línea de «Apuntados ahora». */
export interface Apuntado {
  nombre: string
  /** Nombre de pila, para el aviso. */
  nombrePila: string
  lista: Lista
  parentesco: string
  /** Solo los menores. */
  edad: number | null
  /** Solo los adultos: a dónde le llega la invitación. */
  email: string | null
}

const etiqueta = (lista: readonly { value: string; label: string }[], valor: string) => lista.find((p) => p.value === valor)?.label ?? ''

/**
 * Una ficha de la cuenta aún sin aprobar, como línea de «Apuntados ahora»:
 * así sigue en la lista tras recargar o volver otro día. En la cuenta solo
 * quedan los menores (el adulto tiene la suya) y `misFichas` no trae bajas,
 * así que inactiva es pendiente de Secretaría.
 */
export const apuntadoDeLaFicha = (f: ApiProfile): Apuntado => ({
  nombre: [f.nombre, f.apellidos].join(' ').trim(),
  nombrePila: f.nombre,
  lista: 'menores',
  parentesco: etiqueta(PARENTESCOS, f.parentesco ?? ''),
  edad: f.fechaNacimiento ? aniosCumplidos(f.fechaNacimiento.slice(0, 10)) : null,
  email: null,
})

/** Lo guardado en el navegador, que puede venir de otra versión: solo los adultos bien formados. */
export function adultosGuardados(crudo: unknown): Apuntado[] {
  if (!Array.isArray(crudo)) return []
  return crudo.flatMap((a: Partial<Apuntado> | null) =>
    a && typeof a.nombre === 'string' && typeof a.parentesco === 'string' && typeof a.email === 'string'
      ? [{ nombre: a.nombre, nombrePila: typeof a.nombrePila === 'string' ? a.nombrePila : a.nombre.split(' ')[0], lista: 'adultos' as const, parentesco: a.parentesco, edad: null, email: a.email }]
      : [])
}

/** Lo que se dice de un apuntado en la lista y en el repaso final. */
export const detalleDeApuntado = (a: Apuntado) =>
  a.lista === 'adultos'
    ? `${a.parentesco} · invitación a ${a.email}`
    : [a.parentesco, a.edad !== null ? `${a.edad} ${a.edad === 1 ? 'año' : 'años'}` : null].filter(Boolean).join(' · ')

const BOTON_PIE = { minHeight: 44, py: 1.25, px: { xs: 2, sm: 3 }, fontSize: 16 } as const

/**
 * El alta de una sola persona dentro del asistente: las mismas dos pantallas
 * que «Apuntar a un familiar» (datos y bautismo), sin cuota (la del titular) y
 * con un botón que manda en el acto. Un error de la API se queda aquí, junto a
 * lo escrito, y no frena la confirmación de la ficha.
 */
export function FormularioApuntar({ lista, titular, onCancelar, onApuntado }: {
  lista: Lista
  titular: ApiProfile | null
  onCancelar: () => void
  onApuntado: (apuntado: Apuntado, mensaje: string) => void
}) {
  const email = useAuthStore((s) => s.hermano?.email ?? '')
  const [pantalla, setPantalla] = useState<0 | 1>(0)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const hoy = hoyAqui()

  const schema = z.object(familiaShape).superRefine((datos, ctx) => {
    revisarFamilia(datos, ctx, { propio: { dni: titular?.dni ?? '', tipoDocumento: titular?.tipoDocumento ?? '', email }, exigir: 'alguien' })
  })
  const form = useForm<FamiliaFormData>({
    resolver: zodResolver(schema),
    // El adulto no está delante: le llega la invitación. Con `presente` (el de
    // `adultoVacio`) el esquema pediría una contraseña que aquí no se enseña.
    defaultValues: lista === 'menores' ? { menores: [{ ...menorVacio }], adultos: [] } : { menores: [], adultos: [{ ...adultoVacio, presente: false }] },
    mode: 'onTouched',
  })
  const { handleSubmit, trigger, getValues, formState: { isSubmitting } } = form

  const persona = () => (lista === 'menores' ? getValues('menores.0') : getValues('adultos.0'))
  const nombrePila = persona()?.nombre.trim() ?? ''

  // El correo del adulto va con sus datos: le llega una invitación para poner su acceso.
  const campos = [...camposDePantalla(lista, 0, 0), ...(lista === 'adultos' ? [`adultos.0.email`] : [])]

  const enviar = async (datos: FamiliaFormData) => {
    setErrorEnvio(null)
    try {
      const { message } = await apuntarFamiliaEnElPrimerAcceso({
        menores: datos.menores.map(menorParaLaApi),
        adultos: datos.adultos.map(adultoParaLaApi),
      })
      const p = lista === 'menores' ? datos.menores[0] : datos.adultos[0]
      onApuntado({
        nombre: nombreDe(p),
        nombrePila: p.nombre.trim(),
        lista,
        parentesco: etiqueta(lista === 'menores' ? PARENTESCOS : PARENTESCOS_ADULTO, p.parentesco),
        edad: lista === 'menores' && p.fechaNacimiento ? aniosCumplidos(p.fechaNacimiento) : null,
        email: lista === 'adultos' ? datos.adultos[0].email.trim() : null,
      }, message)
    } catch (error) {
      setErrorEnvio(error instanceof ErrorDeApi ? error.message : 'No se ha podido apuntar. Inténtalo de nuevo en unos minutos.')
    }
  }

  // Un fallo en la primera pantalla (tras corregir la segunda) lleva a ella.
  const alFallar = () => setPantalla(0)

  const continuar = async () => {
    if (await trigger(campos as never, { shouldFocus: true })) setPantalla(1)
  }

  return (
    <ThemeProvider theme={temaTarjeta}>
      <TarjetaCristal>
        <Box
          component="form"
          noValidate
          aria-label={lista === 'menores' ? 'Apuntar a un menor' : 'Apuntar a un adulto'}
          onSubmit={(evento: FormEvent<HTMLFormElement>) => {
            evento.preventDefault()
            if (pantalla === 0) void continuar()
            else void handleSubmit(enviar, alFallar)(evento)
          }}
          sx={{ p: { xs: 2, md: 3 }, display: 'grid', gap: 2.5 }}
        >
        <Box>
          <Typography id="apuntar-titulo" component="h2" sx={{ fontSize: { xs: 20, md: 22 }, fontWeight: 600 }}>
            {lista === 'menores' ? 'Apuntar a un menor' : 'Apuntar a un adulto'}
            {' · '}
            {pantalla === 0 ? 'sus datos' : 'bautismo y documentos'}
          </Typography>
        </Box>

        <PantallaFamiliar
          // Una por pantalla: si no, React aprovecha los <input> de la anterior y no vuelve lo escrito.
          key={pantalla}
          form={form}
          edicion={{ lista, indice: 0, pantalla, nueva: true }}
          hoy={hoy}
          primerApellidoDelTitular={titular?.primerApellido ?? ''}
          segundoApellidoDelTitular={titular?.segundoApellido ?? ''}
          conAccesoAparte={false}
        />

        <Typography sx={{ fontSize: 14, color: 'text.secondary', maxWidth: '62ch' }}>
          La cuota será la tuya, la misma forma de pago que ya tienes. Si la quieres de otra forma, la cambias luego en «Mi perfil».
          {lista === 'adultos' && ' A este adulto le llegará un correo para completar su parte: foto, su consentimiento y su contraseña.'}
        </Typography>

        {errorEnvio && <Alert severity="error" role="alert">{errorEnvio}</Alert>}

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
          <Boton type="submit" disabled={isSubmitting} sx={BOTON_PIE}>
            {pantalla === 0 ? 'Continuar' : isSubmitting ? 'Apuntando…' : `Apuntar a ${nombrePila || 'esta persona'}`}
          </Boton>
          {pantalla === 1 && <Boton type="button" appVariant="outline" onClick={() => setPantalla(0)} sx={BOTON_PIE}>Atrás</Boton>}
          <Boton type="button" appVariant="outline" onClick={onCancelar} sx={BOTON_PIE}>Cancelar</Boton>
        </Box>
        </Box>
      </TarjetaCristal>
    </ThemeProvider>
  )
}

/** Los dos botones de apuntar, a continuación de lo que ya hay en el paso. */
export function BloqueApuntar({ titulo, onApuntar }: { titulo: string; onApuntar: (lista: Lista) => void }) {
  return (
    <TarjetaCristal component="section" aria-label={titulo} sx={{ p: { xs: 2, md: 3 }, display: 'flex', flexDirection: 'column', gap: 1.75 }}>
      <Typography component="h2" sx={{ fontSize: { xs: 19, md: 21 }, fontWeight: 600 }}>{titulo}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
        <Boton appVariant="claro" onClick={() => onApuntar('menores')} sx={BOTON_PIE}>Apuntar a un menor</Boton>
        <Boton appVariant="claro" onClick={() => onApuntar('adultos')} sx={BOTON_PIE}>Apuntar a un adulto</Boton>
      </Box>
      <Typography sx={{ fontSize: 14, color: 'text.secondary', maxWidth: '62ch' }}>
        Un adulto tiene su propia cuenta: le llega una invitación al correo que escribas para completar su parte.
      </Typography>
    </TarjetaCristal>
  )
}

/** «Apuntados ahora · los revisa Secretaría»: lo mandado en esta sesión. */
export function ListaApuntados({ apuntados }: { apuntados: Apuntado[] }) {
  if (apuntados.length === 0) return null
  return (
    <Box component="section" aria-label="Apuntados ahora" sx={{ display: 'grid', gap: 1 }}>
      <Typography component="h2" sx={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary' }}>
        Apuntados ahora · los revisa Secretaría
      </Typography>
      <TarjetaCristal component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {apuntados.map((a, i) => (
          <Box component="li" key={`${a.nombre}-${i}`} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, flexWrap: 'wrap', px: { xs: 2, md: 3 }, py: 1.75, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 17, fontWeight: 600 }}>{a.nombre}</Typography>
              <Typography sx={{ fontSize: 14, color: 'text.secondary', overflowWrap: 'anywhere' }}>{detalleDeApuntado(a)}</Typography>
            </Box>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'warning.light' }}>Pendiente de Secretaría</Typography>
          </Box>
        ))}
      </TarjetaCristal>
    </Box>
  )
}

/** Sin nadie del censo (o ya con alguien apuntado): una tarjeta-botón por tipo. */
export function ElegirQuienApuntar({ hayApuntados, onApuntar }: { hayApuntados: boolean; onApuntar: (lista: Lista) => void }) {
  if (hayApuntados) return <BloqueApuntar titulo="¿Alguien más?" onApuntar={onApuntar} />
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
      {([
        ['menores', 'Apuntar a un menor', 'Tus hijos, nietos, sobrinos o ahijados. Su ficha va en tu cuenta.'],
        ['adultos', 'Apuntar a un adulto', 'Tu pareja, un hijo mayor de edad… Tendrá su propia cuenta y le llegará una invitación a su correo.'],
      ] as const).map(([lista, titulo, texto]) => (
        <TarjetaCristal key={lista} sx={{ display: 'flex' }}>
          <Box
            component="button"
            type="button"
            // El nombre es el título; el texto, su descripción.
            aria-labelledby={`elegir-${lista}-titulo`}
            aria-describedby={`elegir-${lista}-texto`}
            onClick={() => onApuntar(lista)}
            sx={{
              appearance: 'none', border: 0, background: 'none', font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer', width: '100%', minHeight: 44,
              p: { xs: 2, md: 3 }, display: 'flex', flexDirection: 'column', gap: 0.75, borderRadius: '8px',
              '&:hover': { backgroundColor: 'rgba(255,255,255,0.06)' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 2 },
            }}
          >
            <Typography id={`elegir-${lista}-titulo`} component="span" sx={{ fontSize: 19, fontWeight: 600 }}>{titulo}</Typography>
            <Typography id={`elegir-${lista}-texto`} component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>{texto}</Typography>
          </Box>
        </TarjetaCristal>
      ))}
    </Box>
  )
}
