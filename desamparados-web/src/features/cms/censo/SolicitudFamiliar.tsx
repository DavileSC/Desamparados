import { useState } from 'react'
import { Box, Button, ButtonBase, Link, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material'
import { PARENTESCOS, PARENTESCOS_ADULTO } from '../../../lib/api/auth'
import { urlDocumentoPrivado } from '../../../lib/api/cliente'
import type { AdminBrother, EstadoDelInvitado, FamiliarInvitado, PendingRequest } from '../../../lib/api/hermanos'
import { nombreDelCargo } from '../../../app/permisos'
import { NOMBRE_DOCUMENTO } from '../../../lib/validacion/identidad'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { SUPERFICIES_CMS } from '../../../theme/cms'
import MarcaDeLlegada from './MarcaDeLlegada'

const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-ES') : '—')

// En oscuro las tarjetas del CMS no llevan borde, y estas, una tras otra sobre
// el mismo fondo, se leían como una sola: `&&` gana al del tema.
const TARJETA = { overflow: 'hidden', '&&': { border: `1px solid ${SUPERFICIES_CMS.emergenteBorde}` } }

const DIA = 24 * 60 * 60 * 1000

/** «hoy», «ayer», «hace 3 días»: cuánto lleva esperando importa más que la fecha. */
function hace(iso: string, ahora = Date.now()) {
  const dias = Math.floor((ahora - new Date(iso).getTime()) / DIA)
  return dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`
}

/** Una persona de la solicitud, sea una ficha de la cuenta o un adulto invitado. */
export interface PersonaDeSolicitud {
  ficha: AdminBrother
  es: string
  /** El adulto invitado, si lo es: su estado decide si se puede aprobar. */
  invitado?: FamiliarInvitado
}

const ESTADO: Record<EstadoDelInvitado, string> = {
  lista: 'Lista',
  esperando: 'Esperando sus datos',
  caducada: 'Invitación caducada',
  'sin-enviar': 'Correo sin enviar',
}

/**
 * El correo con un corte posible tras la arroba: en la columna estrecha se
 * partía a mitad del dominio («ejemplo.invali / d»).
 */
function correoPartible(email: string) {
  const arroba = email.indexOf('@')
  if (arroba < 0) return email
  return <>{email.slice(0, arroba + 1)}<wbr />{email.slice(arroba + 1)}</>
}

/** Las personas de una familia, en el orden en que Secretaría las revisa: titular, menores, adultos. */
function personasDe(solicitud: PendingRequest): PersonaDeSolicitud[] {
  const deLaCuenta = [...solicitud.hermanos]
    .sort((a, b) => Number(b.esTitular) - Number(a.esTitular))
    .map((ficha) => ({
      ficha,
      es: ficha.esTitular
        ? 'Titular'
        : `Menor · ${(PARENTESCOS.find((p) => p.value === ficha.parentesco)?.label ?? 'a su cargo').toLowerCase()}`,
    }))
  const adultos = (solicitud.familiares ?? []).flatMap((invitado) =>
    invitado.hermanos.map((ficha) => ({
      ficha,
      invitado,
      es: `Adulto · ${(PARENTESCOS_ADULTO.find((p) => p.value === invitado.altaFamiliarParentesco)?.label ?? 'familiar').toLowerCase()}`,
    })),
  )
  return [...deLaCuenta, ...adultos]
}

interface Props {
  solicitud: PendingRequest
  ocupado: boolean
  procesando: boolean
  onAprobar: (soloListas: boolean) => void
  onRechazar: (persona: PersonaDeSolicitud) => void
  onReenviar: (invitado: FamiliarInvitado) => void
  /** Apartarla en «Finalizar en Secretaría» (true) o devolverla a las que hay por atender. */
  onApartar: (apartar: boolean) => void
}

/**
 * Una solicitud de alta, con la familia entera: quien la mandó, los menores a
 * su cargo y los adultos que apuntó, cada uno con su cuenta. Los adultos no se
 * pueden aprobar hasta que completan lo suyo (bautismo, foto, consentimiento y
 * contraseña): por eso hay dos botones, la familia entera o solo los listos.
 *
 * Apartada en «Finalizar en Secretaría» sale en una línea, que se abre al pulsarla.
 */
export default function SolicitudFamiliar({ solicitud, ocupado, procesando, onAprobar, onRechazar, onReenviar, onApartar }: Props) {
  const [abierta, setAbierta] = useState(false)
  const personas = personasDe(solicitud)
  const faltan = personas.filter((p) => p.invitado && p.invitado.estado !== 'lista')
  const listos = personas.length - faltan.length
  const cargo = solicitud.role && solicitud.role !== 'USER' ? nombreDelCargo(solicitud.role) : null
  // Con la cuenta ya activa (o con cargo) solo hay personas nuevas; si no, es una cuenta que nace con la solicitud.
  // No dice «desde su cuenta»: una familia que llegó por la web y de la que ya
  // se aprobó al titular también tiene la cuenta activa, y no se sabe por dónde vino.
  const origen = cargo
    ? `Cuenta ya activa (tiene cargo: ${cargo})`
    : solicitud.active ? 'Cuenta ya activa' : 'Nueva cuenta'
  const nuevas = solicitud.active || cargo ? `${personas.length} ${personas.length === 1 ? 'persona nueva' : 'personas nuevas'}` : `${personas.length} ${personas.length === 1 ? 'persona' : 'personas'}`

  const apartada = Boolean(solicitud.finalizaEnSecretariaDesde)
  // Una persona sola no es una familia.
  const variasPersonas = personas.length > 1
  const titulo = `${variasPersonas ? 'Familia de ' : ''}${solicitud.nombre} ${solicitud.apellidos}`
  // Un familiar que apunta quien ya tiene cuenta no llegó por ninguna de las dos puertas.
  const marca = solicitud.active || cargo ? null : <MarcaDeLlegada yaEsHermano={solicitud.diceQueYaEsHermano} />

  if (apartada && !abierta) return (
    <Paper variant="outlined" component="section" aria-labelledby={`solicitud-${solicitud.id}`} sx={TARJETA}>
      <ButtonBase
        aria-expanded={false}
        onClick={() => setAbierta(true)}
        sx={{ width: '100%', minHeight: 52, px: 2, py: 1, display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-start', columnGap: 1.5, rowGap: 0.5, textAlign: 'left', '&:hover, &.Mui-focusVisible': { backgroundColor: 'action.hover' }, '&.Mui-focusVisible': { outline: '2px solid', outlineOffset: -2 } }}
      >
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ExpandMoreIcon aria-hidden sx={{ transform: 'rotate(-90deg)' }} />
          <Typography id={`solicitud-${solicitud.id}`} component="span" sx={{ fontWeight: 600 }}>{titulo}</Typography>
        </Box>
        {marca}
        <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
          {nuevas} · {fecha(solicitud.createdAt)}
        </Typography>
      </ButtonBase>
    </Paper>
  )

  return (
    <Paper variant="outlined" component="section" aria-labelledby={`solicitud-${solicitud.id}`} sx={TARJETA}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap', p: 2 }}>
        <Box sx={{ minWidth: 0, flex: '1 1 320px' }}>
          <Typography id={`solicitud-${solicitud.id}`} component="h3" sx={{ fontWeight: 600 }}>
            {titulo}{marca && <> {marca}</>}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            {origen} · enviada el {fecha(solicitud.createdAt)} · {solicitud.email} · {nuevas}
          </Typography>
        </Box>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
          {apartada && <Button onClick={() => setAbierta(false)}>Minimizar</Button>}
          <Button variant="outlined" disabled={ocupado} onClick={() => onApartar(!apartada)}>
            {apartada ? 'Volver a por atender' : 'Finalizar en Secretaría'}
          </Button>
          {faltan.length > 0 && listos > 0 && (
            <Button variant="outlined" disabled={ocupado} onClick={() => onAprobar(true)}>
              {`Aprobar a ${listos === 1 ? 'la persona lista' : `los ${listos} listos`}`}
            </Button>
          )}
          <Button variant="contained" disabled={ocupado || faltan.length > 0} onClick={() => onAprobar(false)}>
            {procesando ? 'Procesando…' : variasPersonas ? 'Aprobar la familia' : 'Aprobar'}
          </Button>
        </Stack>
      </Box>

      <TableContainer>
        <Table size="small" aria-label={`Personas de la solicitud de ${solicitud.nombre} ${solicitud.apellidos}`}>
          <TableHead>
            <TableRow>
              <TableCell>Persona</TableCell>
              <TableCell>Es</TableCell>
              {/* «Identidad» y no «Documento»: al lado van «Documentos» (foto y partida). */}
              <TableCell>Identidad</TableCell>
              <TableCell>Nacimiento</TableCell>
              <TableCell>Documentos</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell><Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Acciones</Box></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {personas.map((persona) => {
              const { ficha, invitado } = persona
              const estado = invitado?.estado ?? 'lista'
              return (
                <TableRow key={ficha.id}>
                  <TableCell>
                    {ficha.nombre} {ficha.apellidos}
                    {invitado && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{correoPartible(invitado.email)}</Typography>}
                  </TableCell>
                  <TableCell>{persona.es}</TableCell>
                  {/* Con su tipo: un pasaporte se comprueba distinto que un DNI, y Secretaría lo coteja con el papel. */}
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{ficha.dni ? `${NOMBRE_DOCUMENTO[ficha.tipoDocumento ?? 'DNI']} ${ficha.dni}` : 'Sin documento'}</TableCell>
                  <TableCell>{fecha(ficha.fechaNacimiento)}</TableCell>
                  <TableCell>
                    {ficha.certificadoBautismo || ficha.foto ? (
                      <Stack direction="row" spacing={1} component="span">
                        {ficha.certificadoBautismo && <Link href={urlDocumentoPrivado(ficha.certificadoBautismo)} target="_blank" rel="noopener">Bautismo</Link>}
                        {ficha.foto && <Link href={urlDocumentoPrivado(ficha.foto)} target="_blank" rel="noopener">Foto</Link>}
                      </Stack>
                    ) : (estado === 'lista' ? 'Ninguno' : 'Aún no')}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" component="span" sx={{ color: estado === 'lista' ? 'success.main' : estado === 'esperando' ? 'text.primary' : 'error.main', fontWeight: 600 }}>
                      {ESTADO[estado]}
                    </Typography>
                    {invitado && estado !== 'lista' && (
                      <Typography variant="body2" color="text.secondary">
                        {invitado.invitadoEn && estado === 'esperando' ? `Invitación enviada ${hace(invitado.invitadoEn)} · ` : ''}
                        <Link component="button" type="button" disabled={ocupado} onClick={() => onReenviar(invitado)} sx={{ verticalAlign: 'baseline' }}>
                          {estado === 'sin-enviar' ? 'Enviar' : 'Reenviar'}
                        </Link>
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <Button color="error" size="small" disabled={ocupado} onClick={() => onRechazar(persona)}>Rechazar</Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {faltan.length > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, py: 1.5 }}>
          {`Falta que complete sus datos: ${faltan.map((p) => p.ficha.nombre).join(', ')}. Hasta entonces se puede aprobar al resto.`}
        </Typography>
      )}
      {cargo && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1.5 }}>
          Rechazar aquí solo quita la ficha nueva: la cuenta de un cargo nunca se borra.
        </Typography>
      )}
    </Paper>
  )
}
