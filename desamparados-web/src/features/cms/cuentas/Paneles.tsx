import type { ReactNode } from 'react'
import { Alert, Box, Button, Chip, Link, Paper, Skeleton, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'
import type { MovimientoDeCuentas, ResumenDeCuentas } from '../../../lib/api/cuentas'
import { SUPERFICIES_CMS } from '../../../theme/cms'
import { DONDE, etiquetaDeDia, eurosDeTexto, importeDeFila } from './frases'

const tituloDeTarjeta = { fontSize: 15, fontWeight: 600 } as const

function Tarjeta({ titulo, cifra, ayuda, destacada = false }: { titulo: string; cifra: string; ayuda: string; destacada?: boolean }) {
  return (
    <Paper
      component="section"
      aria-label={titulo}
      sx={{ p: 2.5, ...(destacada && { bgcolor: SUPERFICIES_CMS.inverso, color: SUPERFICIES_CMS.inversoTexto, border: 0 }) }}
    >
      <Typography component="h2" sx={{ ...tituloDeTarjeta, color: destacada ? SUPERFICIES_CMS.inversoTenue : 'text.secondary' }}>{titulo}</Typography>
      <Typography sx={{ fontFamily: (t) => t.typography.h1.fontFamily, fontSize: destacada ? 44 : 32, lineHeight: 1.15, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>{cifra}</Typography>
      <Typography variant="body2" sx={{ mt: 0.5, color: destacada ? SUPERFICIES_CMS.inversoTenue : 'text.secondary' }}>{ayuda}</Typography>
    </Paper>
  )
}

/** El total y su desglose: lo primero que busca quien abre las cuentas. */
export function TarjetasDeDinero({ saldos }: { saldos: ResumenDeCuentas['saldos'] }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.3fr) repeat(2, minmax(0, 1fr))' }, gap: 2, mb: 3 }}>
      <Tarjeta destacada titulo="Tenemos en total" cifra={eurosDeTexto(saldos.total)} ayuda="la suma de la caja y el banco" />
      <Tarjeta titulo="En la caja (efectivo)" cifra={eurosDeTexto(saldos.caja)} ayuda="lo que guarda la tesorera en mano" />
      <Tarjeta titulo="En el banco" cifra={eurosDeTexto(saldos.banco)} ayuda="debería coincidir con la libreta del banco" />
    </Box>
  )
}

function Fila({ m, hoy, onDeshacer }: { m: MovimientoDeCuentas; hoy: string; onDeshacer: (m: MovimientoDeCuentas) => void }) {
  const color = m.tipo === 'INGRESO' ? 'success.main' : m.tipo === 'GASTO' ? 'text.primary' : 'text.secondary'
  return (
    <Box
      component="li"
      sx={{ display: 'grid', gridTemplateColumns: { xs: '56px minmax(0, 1fr) auto', sm: '64px minmax(0, 1fr) auto auto' }, gap: { xs: 1, sm: 1.5 }, alignItems: 'center', py: 1.5, borderTop: `1px solid ${SUPERFICIES_CMS.filete}` }}
    >
      <Typography variant="body2" color="text.secondary">{etiquetaDeDia(m.fecha, hoy)}</Typography>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{m.concepto}</Typography>
        {m.detalle && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{m.detalle}</Typography>}
      </Box>
      <Stack sx={{ alignItems: 'flex-end', gap: 0.5 }}>
        <Typography sx={{ fontWeight: 600, color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{importeDeFila(m)}</Typography>
        <Chip size="small" label={DONDE[m.donde]} sx={{ bgcolor: SUPERFICIES_CMS.pillNeutro, color: SUPERFICIES_CMS.texto2 }} />
      </Stack>
      <Box sx={{ gridColumn: { xs: '2 / -1', sm: 'auto' }, justifySelf: { xs: 'start', sm: 'end' } }}>
        {m.deshacer && (
          <Button size="small" onClick={() => onDeshacer(m)} aria-label={`Deshacer: ${m.concepto}`} sx={{ minHeight: 44, minWidth: 44 }}>Deshacer</Button>
        )}
      </Box>
    </Box>
  )
}

export function UltimosMovimientos({ movimientos, hoy, onDeshacer }: { movimientos: MovimientoDeCuentas[]; hoy: string; onDeshacer: (m: MovimientoDeCuentas) => void }) {
  return (
    <Paper component="section" aria-label="Últimos movimientos" sx={{ p: 2.5 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}>
        <Typography component="h2" variant="h3">Últimos movimientos</Typography>
        <Link component={RouterLink} to="/cms/contabilidad" sx={{ fontWeight: 600 }}>Ver todos</Link>
      </Stack>
      {movimientos.length === 0
        ? <Typography color="text.secondary" sx={{ py: 3 }}>Aún no hay nada apuntado.</Typography>
        : <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>{movimientos.map((m) => <Fila key={m.clave} m={m} hoy={hoy} onDeshacer={onDeshacer} />)}</Box>}
    </Paper>
  )
}

export function QuienDebe({ deben }: { deben: ResumenDeCuentas['deben'] }) {
  return (
    <Paper component="section" aria-label="Quién debe" sx={{ p: 2.5 }}>
      <Typography component="h2" variant="h3">Quién debe</Typography>
      {deben.hermanos === 0
        ? <Typography color="text.secondary" sx={{ mt: 1 }}>Nadie debe cuotas de años anteriores.</Typography>
        : <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{deben.hermanos} {deben.hermanos === 1 ? 'hermano' : 'hermanos'} · {eurosDeTexto(deben.importe)}</Typography>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {deben.primeros.map((d) => (
              <Box component="li" key={d.hermanoId} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderTop: `1px solid ${SUPERFICIES_CMS.filete}` }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{d.nombre}</Typography>
                  <Typography variant="body2" color="text.secondary">{d.que}</Typography>
                </Box>
                <Typography sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{eurosDeTexto(d.importe)}</Typography>
              </Box>
            ))}
          </Box>
          <Link component={RouterLink} to="/cms/tesoreria?vista=impagos" sx={{ display: 'inline-block', mt: 1.5, fontWeight: 600 }}>Ver los {deben.hermanos}</Link>
        </>}
    </Paper>
  )
}

export function EnLoQueVaDeAnio({ delAnio }: { delAnio: ResumenDeCuentas['delAnio'] }) {
  const diferencia = Number(delAnio.entrado) - Number(delAnio.salido)
  const filas: [string, string, boolean][] = [
    ['Ha entrado', eurosDeTexto(delAnio.entrado), false],
    ['Ha salido', eurosDeTexto(delAnio.salido), false],
    ['Diferencia', eurosDeTexto(String(diferencia)), true],
  ]
  return (
    <Paper component="section" aria-label="En lo que va de año" sx={{ p: 2.5 }}>
      <Typography component="h2" variant="h3" sx={{ mb: 1 }}>En lo que va de año</Typography>
      {filas.map(([etiqueta, cifra, fuerte]) => (
        <Stack key={etiqueta} direction="row" sx={{ justifyContent: 'space-between', py: 1, borderTop: `1px solid ${SUPERFICIES_CMS.filete}` }}>
          <Typography sx={{ fontWeight: fuerte ? 600 : 400 }}>{etiqueta}</Typography>
          <Typography sx={{ fontWeight: fuerte ? 700 : 500, fontVariantNumeric: 'tabular-nums' }}>{cifra}</Typography>
        </Stack>
      ))}
    </Paper>
  )
}

/** Con la forma de la página, para que al llegar los datos nada salte. */
export function EsqueletoDeCuentas() {
  return (
    <Box role="status" aria-label="Cargando las cuentas">
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.3fr) repeat(2, minmax(0, 1fr))' }, gap: 2, mb: 3 }}>
        {[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={i === 0 ? 132 : 116} />)}
      </Box>
      <Skeleton variant="rounded" height={56} sx={{ mb: 3 }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.6fr) minmax(0, 1fr)' }, gap: 2 }}>
        <Skeleton variant="rounded" height={420} />
        <Stack spacing={2}><Skeleton variant="rounded" height={230} /><Skeleton variant="rounded" height={160} /></Stack>
      </Box>
    </Box>
  )
}

export function ErrorDeCuentas({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return <Alert severity="error" action={<Button color="inherit" size="small" onClick={onReintentar}>Reintentar</Button>}>No se han podido cargar las cuentas. {mensaje}</Alert>
}

export const Botonera = ({ children }: { children: ReactNode }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, auto)' }, gap: 1.5, justifyContent: { md: 'start' }, mb: 3 }}>{children}</Box>
)
