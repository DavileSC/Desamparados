import { useState } from 'react'
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import {
  cobrarEnMesa, corregirFicha, inscribirEnMesa, perdonarCuotas,
  type FichaDeMesa, type MetodoEnMesa,
} from '../../../lib/api/mesa'
import type { Salida } from '../../../lib/api/salidas'
import { ESPERADO_DOCUMENTO } from '../../../lib/validacion/identidad'
import { useFormasDeCobro } from '../../../hooks/useFormasDeCobro'
import CancelarInscripcion from './CancelarInscripcion'
import { SelectorDocumento, documentoMal } from './CampoDocumento'
import ListaDeLineas, { comoTexto, importeEscrito, type Linea } from './cobroEnMesa'
import { leyenda, useDatosPersona } from './datosDeLaFicha'
import { mensajeDeFallo, useClaveDeOperacion } from './enVivo'
import { METODOS, NOMBRE_METODO, euros } from './formato'
import { AvisoSituacion, type Aviso } from './piezas'
import { puede, type SujetoCms } from '../../../app/permisos'

interface Props {
  ficha: FichaDeMesa
  salida: Salida
  sesion: SujetoCms | null
  /** `terminado`: se ha acabado con la persona y sale de la lista; si algo queda por cobrar o hacer, sigue en ella. */
  onHecho: (aviso: Aviso, opciones: { terminado: boolean }) => void
  /** Solo muestra el aviso y se queda en la ficha (tras perdonar con algo pendiente, que se recarga). */
  onAviso: (aviso: Aviso) => void
  onRecargar: () => void
  /** Con todo cobrado, la persona pasa a Túnicas: la mesa abre esa pestaña con ella. */
  onAvanzar: (hermanoId: number, aviso: Aviso) => void
}

const NOMBRE_SITUACION = { activo: 'En activo', baja: 'De baja', pendiente: 'Alta pendiente' } as const

/**
 * Pagos (Mesa de reparto, 13-12-2026; renombrada y con «y listo» el 19-12-2026):
 * lo que antes eran Apuntar y Tesorería, en una sola pantalla y de uno en uno.
 * Quien ya está apuntado (por la web o antes) solo cobra; quien no lo está se
 * apunta y se cobra en el mismo paso, con el contacto y el documento
 * corregibles. El puesto no se pide aquí: se pone en Túnicas, adonde pasa al
 * terminar. Las líneas son la cuota de hermano del año, lo ya emitido, la de
 * la salida y, sin marcar, lo de su familia (lo paga quien está delante o no).
 *
 * Hay quien viene a la mesa solo a pagar su cuota de hermano y no sale en la
 * procesión: por eso la salida llega desmarcada («Apuntarlo», solo si sale este
 * año) y cada cobro tiene su «y listo», que cobra y cierra sin pasar a Túnicas.
 * Así quien vuelve luego a por la túnica se busca en Túnicas, ya cobrado.
 */
export default function ZonaInscripcion({ ficha, salida, sesion, onHecho, onAviso, onRecargar, onAvanzar }: Props) {
  const solicitud = ficha.solicitud
  // La maqueta era de una mujer: el texto concuerda con quien está delante (sin sexo en la ficha, en masculino).
  const mujer = ficha.sexo === 'MUJER'
  const { datos, setDatos, correccion, contactoCompleto } = useDatosPersona(ficha)
  const [metodo, setMetodo] = useState<MetodoEnMesa>('EFECTIVO')
  const formas = useFormasDeCobro().filtrar(METODOS)
  // Marcada por defecto: lo normal es que quien viene sin cuenta la reciba.
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [perdonando, setPerdonando] = useState(false)
  const [motivo, setMotivo] = useState('')
  // Si apuntar salió bien y cobrar falló, ya está apuntado: el reintento solo cobra.
  const [apuntadaAhora, setApuntadaAhora] = useState<{ solicitudId: number } | null>(null)
  const inscripcion = useClaveDeOperacion()
  const cobro = useClaveDeOperacion()
  const perdon = useClaveDeOperacion()

  const year = ficha.year
  const conDonativo = salida.cobro === 'DONATIVO'
  const cuotaDelAnio = ficha.cuotaDelAnio
  const activo = ficha.situacion === 'activo'
  const yaApuntada = Boolean(solicitud) || apuntadaAhora !== null
  // Una cuota de salida a 0 € no se cobra: sin línea (vacía bloqueaba el botón). Si la solicitud
  // aún debe algo, sí sale. La solicitud se manda con importe 0 al cobrar para que no quede «por cobrar».
  const salidaSinCuota = !conDonativo && salida.importeCuota === 0 && !(solicitud && solicitud.pendiente > 0)
  const salidaPorCobrar = !solicitud?.cobrada && !salidaSinCuota
  // Ya apuntado con la salida a 0 €: sin línea, pero la solicitud se cierra a 0 al cobrar.
  const ceroPorMarcar = Boolean(solicitud) && !solicitud!.cobrada && salidaSinCuota
  // Sin apuntar sí hay línea aunque cueste 0 €: marcarla es lo que dice «apúntalo».
  const lineaDeApuntar = !solicitud && !conDonativo && salidaSinCuota
  const apuntarLo = `Apuntar${mujer ? 'la' : 'lo'}`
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
    ...(salidaPorCobrar || lineaDeApuntar ? [{
      clave: 'salida', tipo: 'salida' as const,
      titulo: solicitud
        ? (conDonativo ? `Donativo de ${salida.nombre} ${year}` : `Cuota de salida · ${salida.nombre} ${year}`)
        : (conDonativo ? `${apuntarLo}: donativo de ${salida.nombre} ${year}` : `${apuntarLo}: cuota de salida · ${salida.nombre} ${year}`),
      detalle: !solicitud ? 'Márcalo solo si sale este año' : conDonativo ? 'La voluntad: puede ser 0 y dejarse vacía' : 'Un solo precio para todos los puestos',
      deOtro: false,
      importe: lineaDeApuntar ? 0 : conDonativo ? (solicitud?.donativo ?? null) : solicitud && solicitud.pendiente > 0 ? solicitud.pendiente : salida.importeCuota,
      editable: !lineaDeApuntar, admiteCero: conDonativo || lineaDeApuntar, cuota: false,
    }] : []),
    ...ficha.familia.flatMap((f) => f.cuotasPendientes.map((c) => ({
      clave: `r-${c.id}`, tipo: 'recibo' as const, reciboId: c.id, titulo: c.concepto,
      detalle: `De su familia, ${f.nombre}${c.estado === 'DEVUELTO' ? ': devuelta por el banco, se cobra su reemisión' : `: se marca si la paga ${mujer ? 'ella' : 'él'}`}`,
      deOtro: true, importe: c.importe, editable: false, admiteCero: false, cuota: true,
    }))),
  ]

  // Lo suyo viene marcado; lo de la familia, no: se cobra si lo paga quien está delante.
  // La salida de quien aún no está apuntado también viene sin marcar: la cuota de hermano es lo que paga casi todo el que llega.
  const [marcadas, setMarcadas] = useState<string[]>(() => lineas.filter((l) => !l.deOtro && !(l.tipo === 'salida' && !solicitud)).map((l) => l.clave))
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
  // Como /mesa/perdonar: lo decide el Hermano Mayor y lo marca Tesorería.
  const puedePerdonar = puede(sesion, ['ADMIN', 'TESORERIA', 'HERMANO_MAYOR'], 'mesa')
  // Lo suyo que se deja sin marcar se queda debiendo: lo dice al terminar.
  // La salida sin apuntar que se deja sin marcar no es deuda: es que no sale este año.
  const sinMarcar = lineas.filter((l) => !l.deOtro && !marcadas.includes(l.clave) && !(l.tipo === 'salida' && !solicitud))
  // Marcar la salida de quien no está apuntado es lo que lo apunta.
  const apuntar = !yaApuntada && marcadas.includes('salida')
  const nombreCorto = (l: Linea) => l.tipo === 'salida'
    ? (conDonativo ? `donativo de ${salida.nombre} ${year}` : `cuota de salida · ${salida.nombre} ${year}`)
    : l.titulo.charAt(0).toLowerCase() + l.titulo.slice(1)
  const quien = `${ficha.nombre} ${ficha.primerApellido ?? ficha.apellidos}`.trim()
  const salioAntes = ficha.salidaAnterior ?? (ficha.anterior ? { anio: ficha.anterior.year, puesto: ficha.anterior.puesto } : null)

  // Sin apuntar no se piden ni el contacto ni el documento: no frenan el cobro.
  const dniMal = apuntar && contactoCompleto && documentoMal(datos.tipoDocumento, datos.dni)

  if (ficha.papeleta) {
    return (
      <Alert severity="info">
        Ya recogió su papeleta: {ficha.papeleta.puesto}. Búscalo en el listado para corregirlo.
      </Alert>
    )
  }

  const cobraAlgo = elegidas.length > 0 && Number.isFinite(total) && total > 0
  const hayQueCobrar = elegidas.length > 0 || ceroPorMarcar

  /**
   * Cobra lo marcado de la solicitud dada (la de ahora, la recién creada o ninguna si no se apunta).
   * `pasa`: con todo cobrado, la persona pasa a Túnicas; si no, el cobro cierra aquí («y listo»).
   */
  const cobrar = async (solicitudId: number | undefined, { pasa, apuntadoAhora = false }: { pasa: boolean; apuntadoAhora?: boolean }) => {
    const salidaElegida = elegidas.find((l) => l.tipo === 'salida')
    const cuota = elegidas.find((l) => l.tipo === 'cuota-del-anio')
    const deLaSalida = solicitudId === undefined ? []
      : salidaElegida ? [{ solicitudId, importe: importeDe(salidaElegida) }]
        : ceroPorMarcar ? [{ solicitudId, importe: 0 }] : []
    const r = await cobrarEnMesa({
      hermanoId: ficha.id,
      reciboIds: elegidas.flatMap((l) => (l.reciboId ? [l.reciboId] : [])),
      solicitudes: deLaSalida,
      ...(cuota && { cuotaDelAnio: { year: cuotaDelAnio.year, importe: importeDe(cuota) } }),
      metodoPago: metodo,
      clave: cobro.clave,
    })
    cobro.renovar()
    const apuntado = apuntadoAhora ? (mujer ? 'apuntada' : 'apuntado') : null
    const cobrado = elegidas.filter((l) => importeDe(l) > 0).map(nombreCorto).join(', ')
    const pago = r.total > 0
      ? `${quien}: ${apuntado ? `${apuntado} y ` : ''}cobrado ${euros(r.total)} en ${NOMBRE_METODO[metodo].toLowerCase()} (${cobrado}).`
      : `${quien}: ${apuntado ? `${apuntado}. ` : ''}Nada que cobrar.`
    const queda = sinMarcar.length > 0
    const sigue = pasa && !queda
    const texto = `${pago}${queda ? ` Queda por cobrar: ${sinMarcar.map((l) => l.titulo).join(', ')}.` : ''} ${sigue ? 'Pasa a Túnicas.' : 'No pasa a Túnicas.'}`
    const aviso: Aviso = { tono: queda ? 'warning' : 'success', texto }
    if (sigue) onAvanzar(ficha.id, aviso)
    else onHecho(aviso, { terminado: !queda })
  }

  /** Quien ya está apuntado, o quien no sale este año y solo paga lo suyo (sin solicitud): solo se cobra. */
  const soloCobrar = async (pasa: boolean) => {
    setEnviando(true); setError(null)
    try {
      await cobrar(solicitud?.id ?? apuntadaAhora?.solicitudId, { pasa })
    } catch (e) {
      setError(mensajeDeFallo(e, 'No se ha podido cobrar.'))
    } finally {
      setEnviando(false)
    }
  }

  /** Quien llega sin apuntar y sale: se corrige lo que haga falta, se apunta (sin puesto) y se cobra. */
  const apuntarYCobrar = async (pasa: boolean) => {
    setEnviando(true); setError(null)
    let solicitudId: number
    try {
      const cambios = correccion()
      if (Object.keys(cambios).length > 0) await corregirFicha(ficha.id, cambios)
      const r = await inscribirEnMesa({ hermanoId: ficha.id, salida: ficha.salida, clave: inscripcion.clave })
      inscripcion.renovar()
      solicitudId = r.solicitudId
      setApuntadaAhora({ solicitudId })
    } catch (e) {
      setError(mensajeDeFallo(e, 'No se ha podido apuntar.'))
      setEnviando(false)
      return
    }
    try {
      if (hayQueCobrar) await cobrar(solicitudId, { pasa, apuntadoAhora: true })
      else if (pasa) onAvanzar(ficha.id, { tono: 'success', texto: `${quien}: ${mujer ? 'apuntada' : 'apuntado'}. Pasa a Túnicas.` })
      else onHecho({ tono: 'success', texto: `${quien}: ${mujer ? 'apuntada' : 'apuntado'}. No pasa a Túnicas.` }, { terminado: true })
    } catch (e) {
      setError(`${quien} ya está ${mujer ? 'apuntada' : 'apuntado'}, pero no se ha podido cobrar. ${mensajeDeFallo(e, 'Vuelve a pulsar «Cobrar».')}`)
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
      // Perdonar una línea no termina con la persona: lo que le quede (la salida, otras cuotas sin marcar, apuntarla) sigue pendiente.
      // La salida sin apuntar que no se marcó no queda por cobrar: no sale este año.
      const queda = [
        ...lineas.filter((l) => !l.deOtro && !cuotasElegidas.includes(l) && !(l.tipo === 'salida' && !solicitud)).map((l) => l.titulo),
        ...(apuntar ? [`apuntar${mujer ? 'la' : 'lo'} a la salida`] : []),
      ]
      const perdonado = `${quien}: ${cuotasElegidas.length === 1 ? 'cuota perdonada' : `${cuotasElegidas.length} cuotas perdonadas`} (${cuotasElegidas.map((l) => l.titulo).join(', ')}).`
      if (queda.length > 0) {
        onAviso({ tono: 'warning', texto: `${perdonado} Queda por cobrar: ${queda.join(', ')}. No pasa a Túnicas.` })
        onRecargar()
      } else if (yaApuntada) {
        onAvanzar(ficha.id, { tono: 'success', texto: `${perdonado} Pasa a Túnicas.` })
      } else {
        // Sin apuntar no hay nada que hacer en Túnicas: se cierra aquí.
        onHecho({ tono: 'success', texto: `${perdonado} No pasa a Túnicas.` }, { terminado: true })
      }
    } catch (e) {
      setPerdonando(false)
      setError(mensajeDeFallo(e, 'No se ha podido perdonar.'))
    } finally {
      setEnviando(false)
    }
  }

  // Con todo desmarcado y nada que le impida recoger (la cuota del año sin recibo no cuenta), pasa sin cobrar nada (14-12-2026).
  const pasaSinCobrar = yaApuntada && !hayQueCobrar && ficha.requisitos.puedeRecoger
  // Sin apuntar y sin marcar la salida, el único botón cobra: sin nada que cobrar no hay nada que hacer.
  const importeOk = importesValidos && (yaApuntada ? hayQueCobrar || pasaSinCobrar : apuntar || cobraAlgo)
  const puedeSeguir = activo && importeOk && !dniMal
  const textoCobrar = cobraAlgo ? `Cobrar ${euros(total)} · pasa a Túnicas` : hayQueCobrar || pasaSinCobrar ? 'Pasar a Túnicas' : 'Nada que cobrar'
  const textoApuntar = cobraAlgo ? `Apuntar y cobrar ${euros(total)} · pasa a Túnicas` : 'Apuntar · pasa a Túnicas'
  const textoApuntarListo = cobraAlgo ? `Apuntar y cobrar ${euros(total)} y listo` : 'Apuntar y listo'
  const textoListo = `Cobrar ${euros(total)} y listo`
  // El segundo botón («y listo») solo sale si hay algo que cobrar (ya apuntado) o si se apunta.
  const conListo = puedeSeguir && (yaApuntada ? cobraAlgo && !pasaSinCobrar : apuntar)
  const textoUnico = yaApuntada ? textoCobrar : apuntar ? textoApuntar : cobraAlgo ? textoListo : 'Nada que cobrar'

  const estado = yaApuntada
    ? [solicitud?.origen === 'WEB' ? 'La pidió en su área' : mujer ? 'Apuntada en la mesa' : 'Apuntado en la mesa', salioAntes && `En ${salioAntes.anio} salió de ${salioAntes.puesto}`]
    : [
      ficha.cuentaWeb === 'sin-cuenta' ? 'Sin cuenta en la web' : 'Ya tiene cuenta en la web',
      NOMBRE_SITUACION[ficha.situacion],
      'No está apuntado',
      salioAntes && `En ${salioAntes.anio} salió de ${salioAntes.puesto}`,
    ]

  return (
    <Stack spacing={2} component="form" onSubmit={(e) => {
      e.preventDefault()
      if (!puedeSeguir || enviando) return
      if (pasaSinCobrar) onAvanzar(ficha.id, { tono: 'success', texto: `${quien}. ${sinMarcar.length > 0 ? `Sin cobrar hoy: ${sinMarcar.map((l) => l.titulo).join(', ')}.` : 'Nada que cobrar.'} Pasa a Túnicas.` })
      else if (yaApuntada) void soloCobrar(true)
      else if (apuntar) void apuntarYCobrar(true)
      else void soloCobrar(false)
    }}>
      <AvisoSituacion ficha={ficha} sesion={sesion} onRecargar={onRecargar} />

      <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        {yaApuntada && <Chip size="small" color="success" label={mujer ? 'Ya apuntada' : 'Ya apuntado'} />}
        <Typography variant="body2" color="text.secondary">{estado.filter(Boolean).join(' · ')}</Typography>
      </Stack>

      {ficha.requisitos.cuotasPendientes.length > 2 && (
        <Alert severity="warning">Debe {ficha.requisitos.cuotasPendientes.length} cuotas: más de dos atrasadas hacen perder la condición de hermano si no se ponen al día.</Alert>
      )}

      {!yaApuntada && activo && apuntar && (
        <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
          <Typography component="legend" sx={{ gridColumn: '1 / -1', ...leyenda }}>Contacto y documento</Typography>
          <TextField
            size="small" label="Teléfono" value={datos.telefono} onChange={(e) => setDatos({ ...datos, telefono: e.target.value })}
            slotProps={{ htmlInput: { inputMode: 'tel', readOnly: !contactoCompleto } }}
          />
          <TextField
            size="small" label="Correo" value={datos.email} onChange={(e) => setDatos({ ...datos, email: e.target.value })}
            slotProps={{ htmlInput: { readOnly: !contactoCompleto } }}
          />
          <Box sx={{ opacity: contactoCompleto ? 1 : 0.7 }}>
            {contactoCompleto
              ? <SelectorDocumento valor={datos.tipoDocumento} onCambiar={(t) => setDatos({ ...datos, tipoDocumento: t })} />
              : <TextField size="small" fullWidth label="Documento" value={datos.tipoDocumento} slotProps={{ htmlInput: { readOnly: true } }} />}
          </Box>
          <TextField
            size="small" label="Número" value={datos.dni} onChange={(e) => setDatos({ ...datos, dni: e.target.value })}
            error={dniMal} helperText={dniMal ? ESPERADO_DOCUMENTO[datos.tipoDocumento] : undefined}
            slotProps={{ htmlInput: { readOnly: !contactoCompleto } }}
          />
        </Box>
      )}

      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <Typography component="legend" sx={{ ...leyenda, color: 'success.main' }}>Lo que paga hoy, en {NOMBRE_METODO[metodo].toLowerCase()}</Typography>
        <ListaDeLineas
          lineas={lineas}
          escritos={escritos}
          onEscrito={(clave, texto) => setEscritos({ ...escritos, [clave]: texto })}
          lineaValida={lineaValida}
          importeDe={importeDe}
          marcadas={marcadas}
          onAlternar={alternar}
          total={total}
          vacio={salidaSinCuota && yaApuntada ? `La cuota de ${salida.nombre} es de 0 €: no hay nada que pagar por la salida.` : 'No tiene nada que pagar.'}
        />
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

      <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {solicitud && <CancelarInscripcion ficha={ficha} onHecho={(a) => onHecho(a, { terminado: a.tono !== 'warning' })} />}
          {puedePerdonar && cuotasElegidas.length > 0 && (
            <Button onClick={() => setPerdonando(true)} disabled={enviando}>Perdonar {cuotasElegidas.length === 1 ? 'la cuota' : 'las cuotas'}</Button>
          )}
        </Stack>
        {(yaApuntada || activo) && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {conListo && (
              <Button
                variant="outlined" size="large" disabled={enviando}
                onClick={() => void (yaApuntada ? soloCobrar(false) : apuntarYCobrar(false))}
              >
                {yaApuntada ? textoListo : textoApuntarListo}
              </Button>
            )}
            <Button type="submit" variant="contained" size="large" disabled={enviando || !puedeSeguir} sx={{ bgcolor: '#1d6f6a', '&:hover': { bgcolor: '#17605b' } }}>
              {enviando ? 'Un momento…' : textoUnico}
            </Button>
          </Stack>
        )}
      </Stack>
      {yaApuntada && conListo && (
        <Typography variant="body2" color="text.secondary">
          «Y listo»: queda cobrado y apuntado; cuando vuelva a por la túnica, se le busca en Túnicas.
        </Typography>
      )}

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
