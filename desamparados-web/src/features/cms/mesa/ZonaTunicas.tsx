import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { visuallyHidden } from '@mui/utils'
import { Alert, Box, Button, Divider, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { entregarEnMesa, type CinguloEnMesa, type FichaDeMesa, type OrigenTunica, type TipoRopa } from '../../../lib/api/mesa'
import type { Salida } from '../../../lib/api/salidas'
import CampoCingulo from './CampoCingulo'
import { cinguloInicial } from './cinguloInicial'
import CampoPrenda from './CampoPrenda'
import CancelarInscripcion from './CancelarInscripcion'
import { AvisoSituacion, CampoPuesto, type Aviso } from './piezas'
import { alturaEnMetros, nombreEnAviso, puestoDelCatalogo, ropaSinDevolver } from './formato'
import { mensajeDeFallo, useClaveDeOperacion } from './enVivo'
import { borradorInicial, mismoBorrador, type BorradorTunicas, type Tocado } from './borradorTunicas'
import type { Repetido } from './useProbador'
import type { SujetoCms } from '../../../app/permisos'

interface Props {
  ficha: FichaDeMesa
  salida: Salida
  sesion: SujetoCms | null
  onHecho: (aviso: Aviso) => void
  onRecargar: () => void
  /** Lo que se le llevaba escrito en el probador: se sigue donde se dejó. */
  borrador?: BorradorTunicas
  /** Cada cambio, al probador; `sucio` es que difiere de lo propuesto. */
  onBorrador?: (b: BorradorTunicas, sucio: boolean) => void
  /** Números suyos que ya lleva otro del probador. */
  repetidos?: Repetido[]
  onAbrirOtro?: (id: number) => void
}

const NOMBRE_PRENDA: Record<TipoRopa, string> = { TUNICA: 'Túnica', CAPIROTE: 'Capirote', FARAONA: 'Faraona' }

/**
 * Zona de Túnicas: con todo pagado (o perdonado), se confirma el puesto, se
 * le da la ropa y entonces nace su papeleta. Llega todo propuesto —la túnica
 * del año pasado (o la que trae sin devolver), su capirote o su faraona, el
 * cíngulo, su talla—: se prueba, se cambia lo que haga falta y se pulsa. En
 * una salida sin ropa (de traje) solo se confirma el puesto.
 *
 * Sin pagar no sale la túnica. El proceso es lineal: no hay vuelta a Inscripción;
 * si algo falla, se corrige en la lista de Inscripción desde la que pasó.
 */
export default function ZonaTunicas({ ficha, salida, sesion, onHecho, onRecargar, borrador, onBorrador, repetidos = [], onAbrirOtro }: Props) {
  const solicitud = ficha.solicitud
  const sinRopa = !salida.conRopa
  const propuesto = useMemo(() => borradorInicial(ficha, salida), [ficha, salida])
  const [escrito, setEscrito] = useState<BorradorTunicas>(() => borrador ?? propuesto)
  const cambiar = (parcial: Partial<BorradorTunicas>) => setEscrito((actual) => ({ ...actual, ...parcial }))
  const { puesto, origen, tunica, tocado, capirote, faraona, cingulo, altura, observaciones } = escrito
  const setPuesto = (v: string) => cambiar({ puesto: v })
  const setTunica = (v: string) => cambiar({ tunica: v })
  const setTocado = (v: Tocado) => cambiar({ tocado: v })
  const setCapirote = (v: string) => cambiar({ capirote: v })
  const setFaraona = (v: string) => cambiar({ faraona: v })
  const setCingulo = (v: CinguloEnMesa) => cambiar({ cingulo: v })
  const setAltura = (v: string) => cambiar({ altura: v })
  const setObservaciones = (v: string) => cambiar({ observaciones: v })
  // Si trae un cíngulo sin devolver, se le cambia por este: no gasta uno del ropero.
  const traeCingulo = ficha.cingulosSinDevolver.length > 0
  const quedanCingulos = ficha.cingulos.enElRopero
  // También al abrirla: así el probador conoce sus números aunque no se toque nada.
  const avisar = useRef(onBorrador)
  useEffect(() => { avisar.current = onBorrador })
  useEffect(() => { avisar.current?.(escrito, !mismoBorrador(escrito, propuesto)) }, [escrito, propuesto])
  const [bloqueos, setBloqueos] = useState<Record<TipoRopa, boolean>>({ TUNICA: false, CAPIROTE: false, FARAONA: false })
  // Las filas que el puesto no lleva no se pintan; estas las abren a mano para el caso raro.
  const [abiertas, setAbiertas] = useState({ tunica: false, tocado: false })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { clave, renovar } = useClaveDeOperacion()

  // Estables: cada campo de prenda avisa con ellas desde un efecto.
  const bloquear = (tipo: TipoRopa, b: boolean) => setBloqueos((actual) => (actual[tipo] === b ? actual : { ...actual, [tipo]: b }))
  const bloqueoTunica = useCallback((b: boolean) => bloquear('TUNICA', b), [])
  const bloqueoCapirote = useCallback((b: boolean) => bloquear('CAPIROTE', b), [])
  const bloqueoFaraona = useCallback((b: boolean) => bloquear('FARAONA', b), [])

  if (ficha.papeleta) return <Alert severity="info">Ya ha recogido{sinRopa ? '' : ' la ropa'}: {ficha.papeleta.puesto}. Para cambiar algo, búscalo en el listado.</Alert>
  if (!solicitud) return <Alert severity="info">Todavía no está apuntado: que pase por Inscripción.</Alert>

  const catalogo = puestoDelCatalogo(puesto, salida.puestos)
  // La talla al hombro, solo en los puestos que la llevan (los de trono); el
  // capirote o la faraona, solo en los que llevan tocado.
  const conAltura = Boolean(catalogo?.alturaHombro)
  const conTocado = !catalogo || catalogo.tocado !== null
  const hayBloqueo = !sinRopa && ((origen === 'ROPERO' && tunica.trim() && bloqueos.TUNICA)
    || (tocado === 'CAPIROTE' && capirote.trim() && bloqueos.CAPIROTE)
    || (tocado === 'FARAONA' && faraona.trim() && bloqueos.FARAONA))
  const { requisitos } = ficha
  // Un aviso por cada otro del probador, con todo lo que comparten: «Túnica 140-107 y capirote 150».
  const porOtro = [...new Set(repetidos.map((r) => r.otro.id))].map((id) => {
    const suyos = repetidos.filter((r) => r.otro.id === id)
    const prendas = suyos.map((r, i) => `${i === 0 ? NOMBRE_PRENDA[r.tipo] : NOMBRE_PRENDA[r.tipo].toLowerCase()} ${r.numero}`)
    return { otro: suyos[0].otro, varias: prendas.length > 1, prendas: prendas.length > 1 ? `${prendas.slice(0, -1).join(', ')} y ${prendas.at(-1)}` : prendas[0] }
  })

  // El cíngulo va con la túnica: del ropero se presta (o se le debe), propia lleva el suyo, sin túnica ninguno.
  const cambiarOrigen = (nuevo: OrigenTunica) => cambiar({
    origen: nuevo,
    cingulo: cinguloInicial(nuevo === 'ROPERO' ? 'PRESTADO' : nuevo === 'PROPIA' ? 'PROPIO' : 'NINGUNO', quedanCingulos, traeCingulo),
  })

  const elegirPuesto = (nuevo: string) => {
    setPuesto(nuevo)
    setAbiertas({ tunica: false, tocado: false })
    const c = puestoDelCatalogo(nuevo, salida.puestos)
    if (!c || sinRopa) return
    // Los cambios se van sumando sobre el borrador de cada momento (`cambiar` los encadena).
    setTocado(c.tocado ?? 'NINGUNO')
    if (!c.tunica) cambiarOrigen('NINGUNA')
    else if (origen === 'NINGUNA') cambiarOrigen(ficha.tieneTunicaPropia ? 'PROPIA' : 'ROPERO')
  }

  const entregar = async () => {
    setEnviando(true); setError(null)
    try {
      const r = await entregarEnMesa({
        solicitudId: solicitud.id,
        clave,
        puesto: puesto.trim(),
        observaciones: observaciones.trim(),
        ...(altura.trim() && { alturaHombro: altura.trim() }),
        // Los números de la ficha del hermano los apunta el servidor según lo que se da.
        ...(!sinRopa && {
          origenTunica: origen,
          ...(origen === 'ROPERO' && tunica.trim() && { numTunicaAsignada: tunica.trim() }),
          ...(tocado === 'CAPIROTE' && capirote.trim() && { numCapiroteAsignado: capirote.trim() }),
          ...(tocado === 'FARAONA' && faraona.trim() && { numFaraonaAsignada: faraona.trim() }),
          cingulo,
        }),
      })
      renovar()
      onHecho({
        tono: 'success',
        papeletaId: r.papeletaId,
        texto: sinRopa
          ? `${nombreEnAviso(ficha)}: ${r.puesto}, confirmado.`
          : `${nombreEnAviso(ficha)}: ${r.puesto}${r.numTunicaAsignada ? `, túnica ${r.numTunicaAsignada}` : ''}${r.cingulo === 'DEBIDO' ? ', sin cíngulo (se le debe)' : ''}. Recogida.`,
      })
    } catch (e) {
      setError(mensajeDeFallo(e, 'No se ha podido dar la ropa.'))
    } finally {
      setEnviando(false)
    }
  }

  // En una pantalla con más alto que la del portátil (552 px), la ficha crece
  // para llenarlo: espacios, campos y botones más holgados (20-10-2026). Por
  // debajo de 560 px de alto se queda como está, que ahí ya cabe justa.
  const crece = (min: number, max: number, ritmo: number) => `clamp(${min}px, calc(${min}px + (100vh - 560px) * ${ritmo}), ${max}px)`
  const relleno = crece(8.5, 14, 0.02)
  // Alto de un campo de una línea (relleno arriba y abajo y la línea de texto): la etiqueta de la fila se centra con él.
  const altoCampo = `calc(2 * ${relleno} + 23px)`
  const botonesEnUnaLinea = {
    '& .MuiOutlinedInput-root:not(.MuiAutocomplete-inputRoot):not(.MuiInputBase-multiline) .MuiInputBase-input': { py: relleno },
    '& .MuiAutocomplete-inputRoot .MuiAutocomplete-input': { py: `calc(${relleno} - 6px)` },
    '& .MuiInputBase-multiline': { py: relleno },
    // El mensaje de debajo de cada campo ocupa siempre su línea, con o sin texto: nada se descuadra.
    '& .MuiFormHelperText-root': { mt: 0.25, mx: 0.25, minHeight: 18, lineHeight: 1.5, fontSize: 12 },
  }

  // Una sola rejilla para toda la ficha: etiqueta | campo | campo. En pantallas estrechas se apila.
  const ANCHO = '@container (min-width: 560px)'
  const enDos = { [ANCHO]: { gridColumn: '2 / -1' } }
  const fila = (clave: string, etiqueta: string, campo: ReactNode, segundo?: ReactNode) => (
    <Fragment key={clave}>
      <Typography component="div" sx={{ fontSize: 13, color: 'text.secondary', [ANCHO]: { height: altoCampo, display: 'flex', alignItems: 'center' } }}>{etiqueta}</Typography>
      <Box sx={segundo === undefined ? enDos : undefined}>{campo}</Box>
      {segundo !== undefined && <Box>{segundo}</Box>}
    </Fragment>
  )
  const separador = (clave: string) => <Divider key={clave} sx={{ gridColumn: '1 / -1' }} />
  const desplegable = (nombre: string, valor: string, onCambiar: (v: string) => void, opciones: [string, string][]) => (
    <TextField select fullWidth size="small" value={valor} onChange={(e) => onCambiar(e.target.value)} helperText=" " slotProps={{ htmlInput: { 'aria-label': nombre } }}>
      {opciones.map(([v, texto]) => <MenuItem key={v} value={v}>{texto}</MenuItem>)}
    </TextField>
  )

  // Inscripción no da puesto: aquí se elige, y sin él no se da nada.
  const campoPuesto = <CampoPuesto enRejilla valor={puesto} onCambiar={elegirPuesto} puestos={salida.puestos} actual={ficha.solicitud?.puesto ?? null} ayuda={!puesto.trim() ? 'Falta el puesto: elige uno de la lista.' : undefined} />
  const delAnioPasado = ficha.alturaHombro !== null && altura === alturaEnMetros(ficha.alturaHombro)
  const campoAltura = (
    <TextField size="small" fullWidth placeholder="1,45" value={altura} onChange={(e) => setAltura(e.target.value)} slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': 'Talla (hombro)' } }} helperText={delAnioPasado ? 'La del año pasado, en metros' : 'En metros'} />
  )
  const campoObservaciones = (
    <TextField size="small" fullWidth placeholder="Lo que haya que saber" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} multiline minRows={1} maxRows={3} helperText=" " slotProps={{ htmlInput: { 'aria-label': 'Observaciones' } }} />
  )
  const campoTunicaNumero = origen === 'ROPERO' ? (
    <CampoPrenda tipo="TUNICA" etiqueta="N.º de túnica" valor={tunica} onCambiar={setTunica} hermanoId={ficha.id} salida={ficha.salida} onBloqueo={bloqueoTunica} autoFocus />
  ) : undefined
  const campoTocadoNumero = tocado === 'CAPIROTE'
    ? <CampoPrenda tipo="CAPIROTE" etiqueta="N.º de capirote" valor={capirote} onCambiar={setCapirote} hermanoId={ficha.id} salida={ficha.salida} onBloqueo={bloqueoCapirote} />
    : tocado === 'FARAONA'
      ? <CampoPrenda tipo="FARAONA" etiqueta="N.º de faraona" valor={faraona} onCambiar={setFaraona} hermanoId={ficha.id} salida={ficha.salida} onBloqueo={bloqueoFaraona} />
      : undefined

  // Lo que la ficha del hermano va a apuntar sola al dar la ropa (solo lo que cambia).
  const limpio = (t: string) => t.trim().replace(/\s+/g, '').toUpperCase()
  const seApunta = [
    origen === 'ROPERO' && tunica.trim() && limpio(tunica) !== limpio(ficha.numeroTunica ?? '') ? `túnica ${limpio(tunica)}` : null,
    tocado === 'CAPIROTE' && capirote.trim() && limpio(capirote) !== limpio(ficha.numeroTocado ?? '') ? `capirote ${limpio(capirote)}` : null,
    tocado === 'FARAONA' && faraona.trim() && limpio(faraona) !== limpio(ficha.numeroTocado ?? '') ? `faraona ${limpio(faraona)}` : null,
  ].filter((t): t is string => t !== null)
  const queFicha = seApunta.length > 1 ? `${seApunta.slice(0, -1).join(', ')} y ${seApunta.at(-1)}` : seApunta[0]

  // Un puesto que no lleva túnica o tocado no los pinta; un botón de texto abre la fila para el caso raro.
  const verTunica = !catalogo || catalogo.tunica || origen !== 'NINGUNA' || abiertas.tunica
  const verTocado = conTocado || tocado !== 'NINGUNO' || abiertas.tocado
  const abrirTunica = () => { setAbiertas((a) => ({ ...a, tunica: true })); cambiarOrigen(ficha.tieneTunicaPropia ? 'PROPIA' : 'ROPERO') }
  const abrirTocado = () => { setAbiertas((a) => ({ ...a, tocado: true })); setTocado('CAPIROTE') }

  const filas: ReactNode[] = [fila('puesto', 'Puesto', campoPuesto)]
  if (conAltura) filas.push(fila('hombro', 'Hombro', campoAltura))
  if (!sinRopa) {
    filas.push(separador('s1'))
    if (verTunica) {
      filas.push(fila('tunica', 'Túnica',
        desplegable('Túnica', origen, (v) => cambiarOrigen(v as OrigenTunica), [['ROPERO', 'Del ropero'], ['PROPIA', 'Propia'], ['NINGUNA', 'No lleva']]),
        campoTunicaNumero ?? <Box sx={{ minHeight: 1 }} />))
    }
    if (verTocado) {
      filas.push(fila('tocado', 'Tocado',
        desplegable('Capirote o faraona', tocado, (v) => setTocado(v as Tocado), [['CAPIROTE', 'Capirote'], ['FARAONA', 'Faraona'], ['NINGUNO', 'Ninguno']]),
        campoTocadoNumero ?? <Box sx={{ minHeight: 1 }} />))
    }
    if (!verTunica || !verTocado) {
      filas.push(
        <Box key="abrir" sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', gridColumn: '1 / -1', [ANCHO]: { gridColumn: '2 / -1' }, mt: -1 }}>
          {!verTunica && <Button size="small" onClick={abrirTunica} sx={{ textTransform: 'none' }}>+ Túnica</Button>}
          {!verTocado && <Button size="small" onClick={abrirTocado} sx={{ textTransform: 'none' }}>+ Capirote o faraona</Button>}
        </Box>,
      )
    }
    filas.push(fila('cingulo', 'Cíngulo', <CampoCingulo enRejilla valor={cingulo} onCambiar={setCingulo} quedan={quedanCingulos} sinGastar={traeCingulo} />))
  }
  filas.push(separador('s2'), fila('notas', 'Notas', campoObservaciones))

  const altoBoton = crece(42, 64, 0.06)

  return (
    <Stack useFlexGap component="form" onSubmit={(e) => { e.preventDefault(); void entregar() }} sx={{ flexGrow: 1, gap: crece(7, 20, 0.04), containerType: 'inline-size', ...botonesEnUnaLinea }}>
      <AvisoSituacion ficha={ficha} sesion={sesion} onRecargar={onRecargar} />
      {!requisitos.puedeRecoger && (
        <Alert severity="error">
          <strong>{sinRopa ? 'Todavía no se le confirma el puesto.' : 'La túnica no sale todavía.'}</strong> {requisitos.motivos.join(' ')}
        </Alert>
      )}
      {!sinRopa && (ficha.prendas.length > 0 || traeCingulo) && (
        <Alert severity="warning" icon={false} sx={{ py: 0 }}>
          Tiene sin devolver: {ropaSinDevolver(ficha.prendas, ficha.cingulosSinDevolver.length)}. Que lo traiga: se le cambia por lo de este año.
        </Alert>
      )}
      {porOtro.length > 0 && (
        <Alert severity="warning" sx={{ py: 0 }}>
          {porOtro.map(({ otro, prendas, varias }) => (
            <Box key={otro.id}>
              {prendas}: también se le {varias ? 'han' : 'ha'} puesto a {otro.nombre} {otro.apellidos}, en el probador.
              {onAbrirOtro && <Button color="inherit" size="small" aria-label={`Abrir a ${otro.nombre} ${otro.apellidos}`} onClick={() => onAbrirOtro(otro.id)} sx={{ ml: 1, py: 0 }}>Abrir</Button>}
            </Box>
          ))}
        </Alert>
      )}
      {((solicitud.puesto && puesto.trim() !== solicitud.puesto) || (!sinRopa && ficha.anterior)) && (
        <Typography variant="body2" color="text.secondary">
          {solicitud.puesto && puesto.trim() !== solicitud.puesto && `Pidió: ${solicitud.puesto}. `}
          {!sinRopa && ficha.anterior && <>
            En {ficha.anterior.year}: {ficha.anterior.puesto}
            {ficha.anterior.numTunicaAsignada && ` · túnica ${ficha.anterior.numTunicaAsignada}`}
            {ficha.anterior.origenTunica === 'PROPIA' && ' · túnica propia'}
            {ficha.anterior.numCapiroteAsignado && ` · capirote ${ficha.anterior.numCapiroteAsignado}`}
            {ficha.anterior.numFaraonaAsignada && ` · faraona ${ficha.anterior.numFaraonaAsignada}`}
          </>}
        </Typography>
      )}

      {/* Lo que sobre de alto se reparte entre las filas, no en un hueco. */}
      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
        {/* Para el lector de pantalla: a la vista, los campos ya dicen lo que son. */}
        <Typography component="legend" sx={visuallyHidden}>{sinRopa ? 'Puesto' : 'Puesto y ropa'}</Typography>
        <Box sx={{ flexGrow: 1, display: 'grid', alignContent: 'space-between', rowGap: crece(2, 12, 0.03), columnGap: '16px', alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)', [ANCHO]: { gridTemplateColumns: '110px minmax(0, 1fr) minmax(0, 1fr)' } }}>
          {filas}
        </Box>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      {/* Los botones, bajo las columnas de los campos: «Dar la ropa» en la segunda, cancelar en la tercera. */}
      <Box sx={{ display: 'grid', gap: '16px', gridTemplateColumns: 'minmax(0, 1fr)', [ANCHO]: { gridTemplateColumns: '110px minmax(0, 1fr) minmax(0, 1fr)' } }}>
        <Button type="submit" variant="contained" size="large" disabled={enviando || !requisitos.puedeRecoger || !puesto.trim() || Boolean(hayBloqueo)} sx={{ minHeight: altoBoton, [ANCHO]: { gridColumn: 2 } }}>
          {enviando ? 'Guardando…' : sinRopa ? 'Confirmar el puesto' : 'Dar la ropa'}
        </Button>
        <Box sx={{ display: 'flex', [ANCHO]: { gridColumn: 3 } }}><CancelarInscripcion enRejilla altoMinimo={altoBoton} ficha={ficha} onHecho={onHecho} /></Box>
        {queFicha && (
          <Typography variant="body2" color="text.secondary" sx={{ gridColumn: '1 / -1', [ANCHO]: { gridColumn: '2 / -1' } }}>
            Al dar la ropa, su ficha queda con {queFicha}.
          </Typography>
        )}
      </Box>
    </Stack>
  )
}
