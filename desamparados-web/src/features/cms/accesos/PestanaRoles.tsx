import { useRef, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import { useQuery } from '@tanstack/react-query'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import { borrarRol, listarRoles, type RolCreado } from '../../../lib/api/accesos'
import FormularioRol from './FormularioRol'

/** Clave de React Query de los roles; la pantalla de Accesos la invalida al cambiarlos. */
export const CLAVE_ROLES = ['accesos', 'roles'] as const

export const textoPersonas = (n: number) => (n === 0 ? 'Nadie' : n === 1 ? '1 persona' : `${n} personas`)
const textoSecciones = (n: number) => (n === 1 ? '1 sección' : `${n} secciones`)

interface Props {
  /** Tras crear, editar o borrar: el padre refresca roles y personas. */
  onCambio: (mensaje: string) => void
}

export default function PestanaRoles({ onCambio }: Props) {
  const consulta = useQuery({ queryKey: CLAVE_ROLES, queryFn: listarRoles })
  // `undefined` cerrado, `null` rol nuevo, un rol para editarlo.
  const [formulario, setFormulario] = useState<RolCreado | null | undefined>(undefined)
  const [porBorrar, setPorBorrar] = useState<RolCreado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const enMarcha = useRef(false)

  const borrar = async (rol: RolCreado) => {
    if (enMarcha.current) return
    enMarcha.current = true
    setError(null)
    try {
      await borrarRol(rol.id)
      onCambio(`Rol «${rol.nombre}» borrado.`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se ha podido borrar el rol.')
    } finally { enMarcha.current = false }
  }

  const roles = consulta.data ?? []

  return <>
    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap', mb: 3 }}>
      <Typography color="text.secondary" sx={{ maxWidth: '60ch' }}>
        Un rol marca entradas del menú del CMS. Dentro de cada una, la persona hace lo que haría el
        cargo titular de esa entrada. Sistema (Accesos, Módulos, Auditoría) no se puede dar.
      </Typography>
      <Button variant="contained" startIcon={<AddIcon />} onClick={() => setFormulario(null)}>Nuevo rol</Button>
    </Stack>

    {error && <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>{error}</Alert>}

    {formulario !== undefined && (
      <FormularioRol
        key={formulario?.id ?? 'nuevo'}
        rol={formulario}
        onCerrar={() => setFormulario(undefined)}
        onGuardado={() => {
          const nombre = formulario?.nombre
          setFormulario(undefined)
          onCambio(nombre ? 'Rol guardado.' : 'Rol creado.')
        }}
      />
    )}

    <DialogoConfirmacion
      abierto={porBorrar !== null}
      titulo="¿Borrar este rol?"
      mensaje={porBorrar ? `El rol «${porBorrar.nombre}» se borra del todo. Nadie lo lleva, así que no cambia el acceso de nadie.` : ''}
      textoConfirmar="Borrar rol"
      peligro
      onConfirmar={() => { const r = porBorrar; setPorBorrar(null); if (r) void borrar(r) }}
      onCancelar={() => setPorBorrar(null)}
    />

    {consulta.isPending ? <CircularProgress aria-label="Cargando los roles" /> : consulta.isError ? (
      <Alert severity="error">No se han podido cargar los roles.</Alert>
    ) : <Stack spacing={2}>
      {roles.map((rol) => (
        <Paper key={rol.id} sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h6" component="div">{rol.nombre}</Typography>
            <Typography variant="body2" color="text.secondary">
              {textoSecciones(rol.secciones.length)} · {textoPersonas(rol.personas)}
            </Typography>
            {rol.personas > 0 && (
              <Typography variant="body2" color="text.secondary">
                {rol.personas === 1 ? 'Lo lleva 1 persona' : `Lo llevan ${rol.personas} personas`}: cámbiales el cargo antes de borrarlo.
              </Typography>
            )}
          </Box>
          <Stack direction="row" spacing={1}>
            <Button aria-label={`Editar el rol ${rol.nombre}`} onClick={() => setFormulario(rol)}>Editar</Button>
            <Button color="error" disabled={rol.personas > 0} aria-label={`Borrar el rol ${rol.nombre}`} onClick={() => setPorBorrar(rol)}>
              Borrar
            </Button>
          </Stack>
        </Paper>
      ))}
      {roles.length === 0 && <Alert severity="info">Todavía no hay roles creados.</Alert>}
    </Stack>}
  </>
}
