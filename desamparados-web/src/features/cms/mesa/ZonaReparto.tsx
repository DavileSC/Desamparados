import { useState } from 'react'
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import {
  cancelarSolicitud, cobrarEnMesa, corregirFicha, corregirSolicitud, inscribirEnMesa, perdonarCuotas,
  type FichaDeMesa, type MetodoEnMesa,
} from '../../../lib/api/mesa'
import type { Salida } from '../../../lib/api/salidas'
import { useFormasDeCobro } from '../../../hooks/useFormasDeCobro'
import DatosPersona from './DatosPersona'
import CancelarInscripcion from './CancelarInscripcion'
import { leyenda, useDatosPersona } from './datosDeLaFicha'
import { AvisoCupoLleno, AvisoSituacion, CampoPuesto, CupoDelPuesto, type Aviso } from './piezas'
import { METODOS, NOMBRE_METODO, alturaEnMetros, euros, puestoDelCatalogo } from './formato'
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
  /** La voluntad puede ser 0; una cuota, no. */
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
 * Inscripción y Tesorería, en una sola zona (Mesa de reparto, 07-12-2026):
 * arriba se apunta (o se confirma lo que pidió en su área) con el puesto del
 * año pasado ya elegido y su cupo al lado; abajo se cobra lo de este año, la
 * cuota de hermano (la de su edad el 1 de enero) y la de salida, con el
 * importe ya puesto y que se puede cambiar. Lo normal es comprobar y pulsar
 * «Apuntar y cobrar»; con todo pagado, pasa a Túnicas.
 */
export default function ZonaReparto({ ficha, salida, role, onHecho, onRecargar }: Props) {
  const solicitud = ficha.solicitud
  const { datos, setDatos, correccion, contactoCompleto } = useDatosPersona(ficha)
  const [puesto, setPuesto] = useState(solicitud ? (solicitud.puesto ?? ficha.propuesta.puesto) : ficha.propuesta.puesto)
  const [altura, setAltura] = useState(alturaEnMetros(ficha.alturaHombro))
  const [observaciones, setObservaciones] = useState(solicitud?.observaciones ?? '')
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
    ...(!solicitud?.cobrada ? [{
      clave: 'salida', tipo: 'salida' as const,
      titulo: conDonativo ? `Donativo de ${salida.nombre} ${year}` : `Cuota de salida ${year}`,
      detalle: conDonativo ? 'La voluntad: puede ser 0' : 'Un solo precio para todos los puestos',
      deOtro: false,
      importe: conDonativo
        ? solicitud?.donativo ?? null
        : solicitud && solicitud.pendiente > 0 ? solicitud.pendiente : salida.importeCuota > 0 ? salida.importeCuota : null,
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

  const importeDe = (l: Linea): number => {
    if (!l.editable) return l.importe ?? 0
    const n = importeEscrito(escritos[l.clave] ?? '')
    return n === null ? NaN : n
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

  const conAltura = !solicitud && Boolean(puestoDelCatalogo(puesto, salida.puestos)?.alturaHombro)
  const actual = solicitud?.puesto ?? null
  // Sin papeleta anterior, el puesto propuesto es el de la ficha: el censo
  // importado trae ahí el del año pasado y aún no tiene papeletas.
  const ayudaPuesto = ficha.anterior
    ? `El de ${ficha.anterior.year}. Si pide otro, se cambia aquí.`
    : ficha.propuesta.puesto
      ? 'El de su ficha. Si pide otro, se cambia aquí.'
      : 'Sin puesto el año pasado: elige uno.'
  const quien = `${datos.nombre.trim()} ${datos.primerApellido.trim()}`

  if (ficha.papeleta) {
    return (
      <Alert severity="info">
        Ya recogió su papeleta: {ficha.papeleta.puesto}. Búscalo en el listado para corregirlo.
      </Alert>
    )
  }

  /**
   * Apunta (o confirma) y, si `cobrar`, cobra lo marcado. Son dos operaciones,
   * cada una con su clave: si el cobro falla después de apuntar, la persona
   * queda apuntada y la ficha se recarga para volver a cobrar.
   */
  const hacer = async (cobrar: boolean) => {
    setEnviando(true); setError(null)
    let solicitudId = solicitud?.id ?? null
    let apuntadoAhora = false
    try {
      const cambios = correccion()
      if (Object.keys(cambios).length > 0) await corregirFicha(ficha.id, cambios)
      const lineaSalida = lineas.find((l) => l.tipo === 'salida')
      const salidaElegida = elegidas.find((l) => l.tipo === 'salida')
      if (!solicitud) {
        const r = await inscribirEnMesa({
          hermanoId: ficha.id,
          salida: ficha.salida,
          puesto: puesto.trim(),
          clave: inscripcion.clave,
          ...(observaciones.trim() && { observaciones: observaciones.trim() }),
          ...(conAltura && altura.trim() && { alturaHombro: altura.trim() }),
          // La voluntad que dice dar se guarda aunque no se cobre ahora.
          ...(conDonativo && lineaSalida && lineaValida(lineaSalida) && { donativo: importeDe(lineaSalida) }),
        })
        inscripcion.renovar()
        solicitudId = r.solicitudId
        apuntadoAhora = true
      } else {
        const nuevoPuesto = puesto.trim() !== (solicitud.puesto ?? '') ? puesto.trim() : undefined
        const nuevasObservaciones = observaciones.trim() !== (solicitud.observaciones ?? '') ? observaciones.trim() || null : undefined
        if (nuevoPuesto !== undefined || nuevasObservaciones !== undefined) {
          await corregirSolicitud(solicitud.id, { ...(nuevoPuesto !== undefined && { puesto: nuevoPuesto }), ...(nuevasObservaciones !== undefined && { observaciones: nuevasObservaciones }) })
        }
      }

      let cobrado = 0
      if (cobrar && elegidas.length > 0) {
        const cuota = elegidas.find((l) => l.tipo === 'cuota-del-anio')
        const r = await cobrarEnMesa({
          hermanoId: ficha.id,
          reciboIds: elegidas.flatMap((l) => (l.reciboId ? [l.reciboId] : [])),
          solicitudes: salidaElegida && solicitudId ? [{ solicitudId, importe: importeDe(salidaElegida) }] : [],
          ...(cuota && { cuotaDelAnio: { year: cuotaDelAnio.year, importe: importeDe(cuota) } }),
          metodoPago: metodo,
          clave: cobro.clave,
        })
        cobro.renovar()
        cobrado = r.total
      }

      const hecho = `${quien}, ${solicitud ? 'confirmado' : 'apuntado'} como ${puesto.trim()}.`
      const pago = cobrado > 0 ? ` Cobrado ${euros(cobrado)} en ${NOMBRE_METODO[metodo].toLowerCase()}.` : ''
      // Lo suyo que no se ha cobrado: todo si fue «sin cobrar», o lo que se desmarcó.
      const queda = cobrar ? sinMarcar : lineas.filter((l) => !l.deOtro)
      const despues = queda.length > 0 ? ` Queda por cobrar: ${queda.map((l) => l.titulo).join(', ')}.` : ' Que pase a Túnicas.'
      // Recién apuntado y sin cobrar, un clic de más se deshace desde el aviso.
      const id = solicitudId
      const deshacer = apuntadoAhora && cobrado === 0 && id !== null
        ? async (): Promise<Aviso> => { await cancelarSolicitud(id); return { tono: 'info', texto: `Deshecho: ${quien} ya no está apuntado.` } }
        : undefined
      onHecho({ tono: queda.length > 0 ? 'warning' : 'success', texto: `${hecho}${pago}${despues}`, ...(deshacer && { deshacer }) })
    } catch (e) {
      const motivoDelFallo = mensajeDeFallo(e, cobrar ? 'No se ha podido cobrar.' : 'No se ha podido apuntar.')
      if (apuntadoAhora) {
        // Quedó apuntado: la ficha se recarga como «apuntado en la mesa» para volver a cobrar.
        setError(`Apuntado, pero sin cobrar: ${motivoDelFallo}`)
        onRecargar()
      } else {
        setError(motivoDelFallo)
      }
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
      const cambios = correccion()
      if (Object.keys(cambios).length > 0) await corregirFicha(ficha.id, cambios)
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

  const cobraAlgo = elegidas.length > 0 && Number.isFinite(total) && total > 0
  const puedeSeguir = ficha.situacion === 'activo' && puesto.trim() !== '' && importesValidos
  const verbo = solicitud ? 'Confirmar' : 'Apuntar'
  const principal = cobraAlgo ? `${verbo} y cobrar ${euros(total)}` : verbo

  return (
    <Stack spacing={2} component="form" onSubmit={(e) => { e.preventDefault(); if (puedeSeguir && !enviando) void hacer(true) }}>
      <AvisoSituacion ficha={ficha} role={role} onRecargar={onRecargar} />
      {solicitud && (
        <Alert severity="info" icon={false}>
          {solicitud.origen === 'WEB'
            ? `Pidió la papeleta en su área${solicitud.puesto ? '' : ', sin puesto'}.${ficha.anterior ? ` Se le propone el de ${ficha.anterior.year}: si quiere otro, se cambia aquí.` : ''}`
            : 'Apuntado en la mesa, sin cobrar todavía.'}
        </Alert>
      )}
      {ficha.requisitos.cuotasPendientes.length > 2 && (
        <Alert severity="warning">Debe {ficha.requisitos.cuotasPendientes.length} cuotas: más de dos atrasadas hacen perder la condición de hermano si no se ponen al día.</Alert>
      )}

      <DatosPersona datos={datos} onCambiar={setDatos} plegados contactoCompleto={contactoCompleto} />

      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, display: 'grid', gap: 1.25 }}>
        <Typography component="legend" sx={leyenda}>Inscripción · {salida.nombre}</Typography>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 2fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
          <CampoPuesto valor={puesto} onCambiar={setPuesto} puestos={salida.puestos} actual={actual} ayuda={ayudaPuesto} />
          <CupoDelPuesto puesto={puesto} puestos={salida.puestos} actual={actual} />
        </Box>
        <AvisoCupoLleno puesto={puesto} puestos={salida.puestos} actual={actual} />
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: conAltura ? { xs: '1fr', sm: 'minmax(0, 2fr) minmax(0, 1fr)' } : '1fr' }}>
          <TextField size="small" label="Observaciones" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} multiline minRows={1} maxRows={4} />
          {conAltura && (
            <TextField size="small" label="Talla (hombro)" placeholder="1,45" value={altura} onChange={(e) => setAltura(e.target.value)} slotProps={{ htmlInput: { inputMode: 'decimal' } }} helperText="En metros" />
          )}
        </Box>
      </Box>

      <Box component="fieldset" sx={{ border: 0, borderTop: 1, borderColor: 'divider', p: 0, pt: 1.5, m: 0 }}>
        <Typography component="legend" sx={{ ...leyenda, color: 'success.main', display: 'flex', alignItems: 'center', gap: 0.875, pr: 1 }}>
          <Box component="span" aria-hidden sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: 'success.main' }} />
          Tesorería
        </Typography>
        {lineas.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No tiene nada que pagar.</Typography>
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
                      size="small" value={escritos[l.clave] ?? ''} placeholder="Escríbelo"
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
        {elegidas.some((l) => l.editable && importeEscrito(escritos[l.clave] ?? '') === null) && (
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

      <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {solicitud
            ? <CancelarInscripcion ficha={ficha} onHecho={onHecho} />
            : cobraAlgo && <Button onClick={() => void hacer(false)} disabled={enviando || ficha.situacion !== 'activo' || !puesto.trim()}>Apuntar sin cobrar</Button>}
          {!solicitud && cuotasSueltas.length > 0 && (
            <Button onClick={() => void soloCuotas()} disabled={enviando || ficha.situacion !== 'activo' || !cuotasValidas}>
              Solo cobrar la cuota{cuotasValidas ? ` ${euros(totalCuotas)}` : ''}
            </Button>
          )}
          {puedePerdonar && cuotasElegidas.length > 0 && (
            <Button onClick={() => setPerdonando(true)} disabled={enviando}>Perdonar {cuotasElegidas.length === 1 ? 'la cuota' : 'las cuotas'}</Button>
          )}
        </Stack>
        <Button type="submit" variant="contained" size="large" disabled={enviando || !puedeSeguir}>
          {enviando ? 'Un momento…' : principal}
        </Button>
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
