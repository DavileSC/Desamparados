import { useState } from 'react'
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import {
  cobrarEnMesa, inscribirEnMesa, perdonarCuotas,
  type FichaDeMesa, type MetodoEnMesa,
} from '../../../lib/api/mesa'
import type { Salida } from '../../../lib/api/salidas'
import { useFormasDeCobro } from '../../../hooks/useFormasDeCobro'
import CancelarInscripcion from './CancelarInscripcion'
import { leyenda } from './datosDeLaFicha'
import { AvisoSituacion, type Aviso } from './piezas'
import { METODOS, NOMBRE_METODO, euros } from './formato'
import { mensajeDeFallo, useClaveDeOperacion } from './enVivo'

interface Props {
  ficha: FichaDeMesa
  salida: Salida
  role: string
  onHecho: (aviso: Aviso) => void
  onRecargar: () => void
}

/** Una línea de Tesorería. Las de importe escrito (`editable`) empiezan con el de la ficha, o vacías si no lo hay. */
interface Linea {
  clave: string
  tipo: 'cuota-del-anio' | 'salida' | 'recibo'
  reciboId?: number
  titulo: string
  detalle: string
  /** De otra ficha de su cuenta: viene sin marcar. */
  deOtro: boolean
  importe: number | null
  editable: boolean
  /** La voluntad puede ser 0 (y vacía cuenta como 0); una cuota, no. */
  admiteCero: boolean
  cuota: boolean
}

/** «30,00» → 30; vacío → null; lo que no es un importe → NaN. */
function importeEscrito(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.')
  if (limpio === '') return null
  return /^\d{1,4}(\.\d{1,2})?$/.test(limpio) ? Number(limpio) : NaN
}

const comoTexto = (n: number | null) => (n === null ? '' : n.toFixed(2).replace('.', ','))

/**
 * Tesorería: solo cobra (Mesa de reparto, 13-12-2026). Ni puesto ni
 * observaciones: eso es de Túnicas. Las líneas son la cuota de hermano del
 * año (la de su edad el 1 de enero), lo que debe ya emitido, lo de la salida
 * y, sin marcar, lo de su familia, con el importe ya puesto y que se puede
 * cambiar. Con todo pagado (o perdonado), pasa a Túnicas.
 *
 * Si llega alguien sin apuntar se le apunta aquí mismo, sin puesto, y se
 * cobra: no se le manda de vuelta a Apuntar.
 */
export default function ZonaTesoreria({ ficha, salida, role, onHecho, onRecargar }: Props) {
  const solicitud = ficha.solicitud
  const [metodo, setMetodo] = useState<MetodoEnMesa>('EFECTIVO')
  const formas = useFormasDeCobro().filtrar(METODOS)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [perdonando, setPerdonando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const inscripcion = useClaveDeOperacion()
  const cobro = useClaveDeOperacion()
  const perdon = useClaveDeOperacion()

  const year = ficha.year
  const conDonativo = salida.cobro === 'DONATIVO'
  const cuotaDelAnio = ficha.cuotaDelAnio
  // Una cuota de salida a 0 € no se cobra: sin línea (vacía bloqueaba el botón). Si la solicitud
  // aún debe algo, sí sale. La solicitud se manda con importe 0 al cobrar para que no quede «por cobrar».
  const salidaSinCuota = !conDonativo && salida.importeCuota === 0 && !(solicitud && solicitud.pendiente > 0)
  const ceroPorMarcar = Boolean(solicitud && !solicitud.cobrada && salidaSinCuota)
  const lineas: Linea[] = [
    ...(!cuotaDelAnio.emitida ? [{
      clave: 'cuota-del-anio', tipo: 'cuota-del-anio' as const, titulo: `Cuota de hermano ${cuotaDelAnio.year}`,
      detalle: `${cuotaDelAnio.tramo === 'HASTA_11' ? '11 años o menos' : 'Mayor de 11 años'}: tenía ${cuotaDelAnio.edad} el 1 de enero`,
      deOtro: false, importe: cuotaDelAnio.importe, editable: true, admiteCero: false, cuota: false,
    }] : []),
    // Las cuotas que ya tienen recibo y debe (de este año o de otros): su importe es el del recibo.
    ...ficha.requisitos.cuotasPendientes.map((c) => ({
      clave: `r-${c.id}`, tipo: 'recibo' as const, reciboId: c.id, titulo: c.concepto,
      detalle: c.estado === 'DEVUELTO' ? 'Devuelta por el banco: se cobra su reemisión' : 'Ya emitida',
      deOtro: false, importe: c.importe, editable: false, admiteCero: false, cuota: true,
    })),
    ...(solicitud && !solicitud.cobrada && !salidaSinCuota ? [{
      clave: 'salida', tipo: 'salida' as const,
      titulo: conDonativo ? `Donativo de ${salida.nombre} ${year}` : `Cuota de salida ${year}`,
      detalle: conDonativo ? 'La voluntad: puede ser 0 y dejarse vacía' : 'Un solo precio para todos los puestos',
      deOtro: false,
      importe: conDonativo ? solicitud.donativo : solicitud.pendiente > 0 ? solicitud.pendiente : salida.importeCuota,
      editable: true, admiteCero: conDonativo, cuota: false,
    }] : []),
    ...ficha.familia.flatMap((f) => f.cuotasPendientes.map((c) => ({
      clave: `r-${c.id}`, tipo: 'recibo' as const, reciboId: c.id, titulo: c.concepto,
      detalle: `De ${f.nombre}${c.estado === 'DEVUELTO' ? ' · devuelta por el banco: se cobra su reemisión' : ''}`,
      deOtro: true, importe: c.importe, editable: false, admiteCero: false, cuota: true,
    }))),
  ]

  // Lo suyo viene marcado; lo de la familia, no: se cobra si lo paga quien está delante.
  const [marcadas, setMarcadas] = useState<string[]>(() => lineas.filter((l) => !l.deOtro).map((l) => l.clave))
  const [escritos, setEscritos] = useState<Record<string, string>>(() => Object.fromEntries(lineas.filter((l) => l.editable).map((l) => [l.clave, comoTexto(l.importe)])))
  const alternar = (clave: string) => setMarcadas((m) => (m.includes(clave) ? m.filter((x) => x !== clave) : [...m, clave]))

  // Un donativo vacío es 0: no hay voluntad que escribir y no puede frenar el cobro.
  const importeDe = (l: Linea): number => {
    if (!l.editable) return l.importe ?? 0
    const n = importeEscrito(escritos[l.clave] ?? '')
    return n === null ? (l.admiteCero ? 0 : NaN) : n
  }
  const lineaValida = (l: Linea) => {
    const n = importeDe(l)
    return Number.isFinite(n) && n <= (l.tipo === 'salida' && conDonativo ? 1000 : 9999) && (l.admiteCero ? n >= 0 : n > 0)
  }
  const elegidas = lineas.filter((l) => marcadas.includes(l.clave))
  const importesValidos = elegidas.every(lineaValida)
  const total = importesValidos ? elegidas.reduce((s, l) => s + Math.round(importeDe(l) * 100), 0) / 100 : NaN
  const cuotasElegidas = elegidas.filter((l) => l.cuota)
  // Lo marcado que no es de la salida: la cuota del año y los recibos.
  const cuotasSueltas = elegidas.filter((l) => l.tipo !== 'salida')
  const cuotasValidas = cuotasSueltas.every(lineaValida)
  const totalCuotas = cuotasValidas ? cuotasSueltas.reduce((s, l) => s + Math.round(importeDe(l) * 100), 0) / 100 : NaN
  const puedePerdonar = ['ADMIN', 'TESORERIA', 'HERMANO_MAYOR'].includes(role)
  // Lo suyo que se deja sin marcar se queda debiendo: lo dice al terminar.
  const sinMarcar = lineas.filter((l) => !l.deOtro && !marcadas.includes(l.clave))
  const quien = `${ficha.nombre} ${ficha.primerApellido ?? ficha.apellidos}`.trim()

  if (ficha.papeleta) {
    return (
      <Alert severity="info">
        Ya recogió su papeleta: {ficha.papeleta.puesto}. Búscalo en el listado para corregirlo.
      </Alert>
    )
  }

  /** Cobra lo marcado. Con la persona apuntada, de ahí pasa a Túnicas. */
  const cobrar = async () => {
    setEnviando(true); setError(null)
    try {
      const salidaElegida = elegidas.find((l) => l.tipo === 'salida')
      const cuota = elegidas.find((l) => l.tipo === 'cuota-del-anio')
      const deLaSalida = solicitud && salidaElegida
        ? [{ solicitudId: solicitud.id, importe: importeDe(salidaElegida) }]
        : solicitud && ceroPorMarcar ? [{ solicitudId: solicitud.id, importe: 0 }] : []
      const r = await cobrarEnMesa({
        hermanoId: ficha.id,
        reciboIds: elegidas.flatMap((l) => (l.reciboId ? [l.reciboId] : [])),
        solicitudes: deLaSalida,
        ...(cuota && { cuotaDelAnio: { year: cuotaDelAnio.year, importe: importeDe(cuota) } }),
        metodoPago: metodo,
        clave: cobro.clave,
      })
      cobro.renovar()
      const pago = r.total > 0 ? `Cobrado ${euros(r.total)} en ${NOMBRE_METODO[metodo].toLowerCase()}.` : 'Nada que cobrar.'
      const despues = sinMarcar.length > 0 ? ` Queda por cobrar: ${sinMarcar.map((l) => l.titulo).join(', ')}.` : ' Que pase a Túnicas.'
      onHecho({ tono: sinMarcar.length > 0 ? 'warning' : 'success', texto: `${quien}. ${pago}${despues}` })
    } catch (e) {
      setError(mensajeDeFallo(e, 'No se ha podido cobrar.'))
    } finally {
      setEnviando(false)
    }
  }

  /** Quien llega sin apuntar: se le apunta aquí, sin puesto, y la ficha se recarga con su solicitud para cobrarla. */
  const apuntarAqui = async () => {
    setEnviando(true); setError(null)
    try {
      await inscribirEnMesa({ hermanoId: ficha.id, salida: ficha.salida, clave: inscripcion.clave })
      inscripcion.renovar()
      onRecargar()
    } catch (e) {
      setError(mensajeDeFallo(e, 'No se ha podido apuntar.'))
    } finally {
      setEnviando(false)
    }
  }

  /**
   * Quien no sale en la procesión también paga su cuota de hermano en la mesa
   * (no hay cobro por la web): se cobra sin apuntarlo, sin puesto y sin tocar
   * la salida ni el donativo.
   */
  const soloCuotas = async () => {
    setEnviando(true); setError(null)
    try {
      const cuota = cuotasSueltas.find((l) => l.tipo === 'cuota-del-anio')
      await cobrarEnMesa({
        hermanoId: ficha.id,
        reciboIds: cuotasSueltas.flatMap((l) => (l.reciboId ? [l.reciboId] : [])),
        solicitudes: [],
        ...(cuota && { cuotaDelAnio: { year: cuotaDelAnio.year, importe: importeDe(cuota) } }),
        metodoPago: metodo,
        clave: cobro.clave,
      })
      cobro.renovar()
      onHecho({ tono: 'success', texto: `${quien}, cobrada la cuota (${euros(totalCuotas)} en ${NOMBRE_METODO[metodo].toLowerCase()}). No está apuntado a la salida.` })
    } catch (e) {
      setError(mensajeDeFallo(e, 'No se ha podido cobrar.'))
    } finally {
      setEnviando(false)
    }
  }

  const perdonar = async () => {
    setEnviando(true); setError(null)
    try {
      await perdonarCuotas({ reciboIds: cuotasElegidas.map((l) => l.reciboId!), clave: perdon.clave, ...(motivo.trim() && { motivo: motivo.trim() }) })
      perdon.renovar()
      setPerdonando(false)
      onHecho({ tono: 'success', texto: `${ficha.nombre}: ${cuotasElegidas.length === 1 ? 'cuota perdonada' : `${cuotasElegidas.length} cuotas perdonadas`}.` })
    } catch (e) {
      setPerdonando(false)
      setError(mensajeDeFallo(e, 'No se ha podido perdonar.'))
    } finally {
      setEnviando(false)
    }
  }

  const activo = ficha.situacion === 'activo'
  const cobraAlgo = elegidas.length > 0 && Number.isFinite(total) && total > 0
  const hayQueHacer = elegidas.length > 0 || ceroPorMarcar
  const puedeSeguir = activo && Boolean(solicitud) && importesValidos && hayQueHacer
  const principal = cobraAlgo
    ? `Cobrar ${euros(total)} en ${NOMBRE_METODO[metodo].toLowerCase()} · pasa a Túnicas`
    : hayQueHacer ? 'Pasar a Túnicas' : 'Nada que cobrar'

  return (
    <Stack spacing={2} component="form" onSubmit={(e) => { e.preventDefault(); if (puedeSeguir && !enviando) void cobrar() }}>
      <AvisoSituacion ficha={ficha} role={role} onRecargar={onRecargar} />
      {solicitud && (
        <Alert severity="info" icon={false}>
          {solicitud.origen === 'WEB' ? 'Pidió la papeleta en su área.' : 'Apuntado en la mesa, sin cobrar todavía.'}
        </Alert>
      )}
      {ficha.requisitos.cuotasPendientes.length > 2 && (
        <Alert severity="warning">Debe {ficha.requisitos.cuotasPendientes.length} cuotas: más de dos atrasadas hacen perder la condición de hermano si no se ponen al día.</Alert>
      )}

      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <Typography component="legend" sx={{ ...leyenda, color: 'success.main' }}>Lo que paga hoy</Typography>
        {lineas.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {salidaSinCuota && solicitud ? `La cuota de ${salida.nombre} es de 0 €: no hay nada que pagar por la salida.` : 'No tiene nada que pagar.'}
          </Typography>
        ) : (
          <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {lineas.map((l) => {
              const marcada = marcadas.includes(l.clave)
              return (
                <Box component="li" key={l.clave} sx={{ display: 'grid', gridTemplateColumns: '40px minmax(0, 1fr) auto', alignItems: 'center', gap: 1, borderBottom: 1, borderColor: 'divider', py: 0.5 }}>
                  <Checkbox size="small" checked={marcada} onChange={() => alternar(l.clave)} slotProps={{ input: { 'aria-label': `Cobrar ${l.titulo}` } }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: 14.5, fontWeight: 600 }}>{l.titulo}</Typography>
                    <Typography variant="body2" color="text.secondary">{l.detalle}</Typography>
                  </Box>
                  {l.editable ? (
                    <TextField
                      size="small" value={escritos[l.clave] ?? ''} placeholder={l.admiteCero ? '0,00' : 'Escríbelo'}
                      onChange={(e) => setEscritos({ ...escritos, [l.clave]: e.target.value })}
                      error={marcada && !lineaValida(l)}
                      slotProps={{
                        htmlInput: { inputMode: 'decimal', 'aria-label': `Importe de ${l.titulo}`, style: { textAlign: 'right', width: 84, fontVariantNumeric: 'tabular-nums' } },
                        input: { endAdornment: <Typography component="span" sx={{ ml: 0.5 }}>€</Typography> },
                      }}
                    />
                  ) : (
                    <Typography sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, pr: 1 }}>{euros(l.importe ?? 0)}</Typography>
                  )}
                </Box>
              )
            })}
          </Box>
        )}
        {elegidas.some((l) => l.editable && !l.admiteCero && importeEscrito(escritos[l.clave] ?? '') === null) && (
          <Typography variant="body2" sx={{ color: 'warning.dark', mt: 1 }}>
            Falta el importe: escríbelo, o desmarca lo que no se cobra hoy.
          </Typography>
        )}
        {ficha.requisitos.cuotasEnElBanco.length > 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Tiene {ficha.requisitos.cuotasEnElBanco.length === 1 ? 'una cuota' : `${ficha.requisitos.cuotasEnElBanco.length} cuotas`} en el banco, cobrándose por domiciliación.
          </Typography>
        )}
      </Box>

      {/* Con una sola forma encendida (el efectivo) no hay nada que elegir. */}
      {(cobraAlgo || (cuotasSueltas.length > 0 && totalCuotas > 0)) && formas.length > 1 && (
        <ToggleButtonGroup exclusive size="small" fullWidth value={metodo} onChange={(_e, v: MetodoEnMesa | null) => v && setMetodo(v)} aria-label="Forma de pago">
          {formas.map((m) => <ToggleButton key={m.valor} value={m.valor}>{m.etiqueta}</ToggleButton>)}
        </ToggleButtonGroup>
      )}

      {error && <Alert severity="error">{error}</Alert>}

      {!solicitud && activo && (
        <Box component="section" aria-label="Si llega sin apuntar" sx={{ border: 1, borderStyle: 'dashed', borderColor: 'divider', borderRadius: 1.5, p: 1.5, display: 'grid', gap: 1 }}>
          <Alert
            severity="warning" icon={false}
            action={<Button color="inherit" size="small" onClick={() => void apuntarAqui()} disabled={enviando}>Apuntarlo aquí</Button>}
          >
            <b>{quien}</b> no está apuntado a la salida.
          </Alert>
          <Typography variant="body2" color="text.secondary">
            Se le apunta sin puesto, se cobra y sigue a Túnicas: no se le manda atrás a la cola.
          </Typography>
        </Box>
      )}

      <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {solicitud && <CancelarInscripcion ficha={ficha} onHecho={onHecho} />}
          {!solicitud && cuotasSueltas.length > 0 && (
            <Button onClick={() => void soloCuotas()} disabled={enviando || !activo || !cuotasValidas}>
              Solo cobrar la cuota{cuotasValidas ? ` ${euros(totalCuotas)}` : ''}
            </Button>
          )}
          {puedePerdonar && cuotasElegidas.length > 0 && (
            <Button onClick={() => setPerdonando(true)} disabled={enviando}>Perdonar {cuotasElegidas.length === 1 ? 'la cuota' : 'las cuotas'}</Button>
          )}
        </Stack>
        {solicitud && (
          <Button type="submit" variant="contained" size="large" disabled={enviando || !puedeSeguir} sx={{ bgcolor: '#2e7d4f', '&:hover': { bgcolor: '#276b43' } }}>
            {enviando ? 'Un momento…' : principal}
          </Button>
        )}
      </Stack>

      <Dialog open={perdonando} onClose={() => !enviando && setPerdonando(false)} maxWidth="xs" fullWidth>
        <DialogTitle>¿Perdonar {cuotasElegidas.length === 1 ? 'la cuota' : `${cuotasElegidas.length} cuotas`}?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Lo decide el Hermano Mayor. {cuotasElegidas.map((l) => l.titulo).join(', ')} quedará como perdonada, y así lo verá el hermano en su área.
          </DialogContentText>
          <TextField fullWidth size="small" label="Motivo (opcional)" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPerdonando(false)} disabled={enviando}>Volver</Button>
          <Button variant="contained" onClick={() => void perdonar()} disabled={enviando}>Perdonar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
