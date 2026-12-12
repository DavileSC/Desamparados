import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Checkbox, CircularProgress, Collapse, FormControlLabel, LinearProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import SendIcon from '@mui/icons-material/Send'
import { Helmet } from 'react-helmet-async'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  borrarComunicado, comunicado, comunicados, destinatariosDe, devolverABorrador, enviarComunicado, enviarPrueba, guardarComunicado, programarComunicado, reintentarFallidos,
  type ComunicadoCompleto, type ComunicadoEnLista, type DatosComunicado, type Segmento, type TipoComunicado,
} from '../../lib/api/comunicados'
import { limpiarHtml } from '../../lib/limpiarHtml'
import DialogoConfirmacion from '../../components/DialogoConfirmacion'
import PantallaEdicion from './PantallaEdicion'
import CabeceraSeccion from './CabeceraSeccion'
import EditorTexto from './EditorTexto'
import VentanaDeEnvio from './VentanaDeEnvio'
import { fechaEnMadrid } from '../../lib/horaDeMadrid'
import { plantillasLibres } from '../../lib/api/emails'
import { site } from '../../config/site'
import { useSalidas } from '../procesion/useSalidas'
import { aArticulo, deArticulo } from '../../domain/articulos'
import { useModulos } from '../../hooks/useModulos'
import { useAuthStore } from '../altas/auth/store'
import { rolesPorRutaCms } from '../../app/rolesCms'

const LISTADO = '/cms/comunicados'
const mensaje = (err: unknown, porDefecto: string) => (err instanceof Error ? err.message : porDefecto)
const plural = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`)

const aDatos = (c: ComunicadoCompleto): DatosComunicado => ({
  tipo: c.tipo, asunto: c.asunto, cuerpo: c.cuerpo,
  segmento: { conPapeleta: c.segmento.conPapeleta ?? null, apuntadosA: c.segmento.apuntadosA ?? null, conDeuda: c.segmento.conDeuda ?? false, edad: c.segmento.edad ?? null, poblacion: c.segmento.poblacion ?? '' },
})

/**
 * Un boletín o un aviso. Mientras es borrador se escribe, se elige a quién va
 * (con el recuento de direcciones a la vista), se prueba y se envía. Enviado,
 * se enseña tal cual salió y cómo va el envío.
 */
export default function ComunicadoEditPage() {
  const id = Number(useParams().id)
  const navegar = useNavigate()
  const { activo } = useModulos()
  const [original, setOriginal] = useState<ComunicadoCompleto | null>(null)
  const [form, setForm] = useState<DatosComunicado | null>(null)
  // Las salidas solo hacen falta para el filtro «con papeleta de», que es de Procesión.
  const { data: salidas = [] } = useSalidas({ enabled: activo('procesion') })
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [cuenta, setCuenta] = useState<Awaited<ReturnType<typeof destinatariosDe>> | null>(null)
  const [confirmar, setConfirmar] = useState<'enviarYa' | 'borrar' | 'devolver' | null>(null)
  // La ventana de «Enviar» (con «Ahora» marcado) o la de «Cambiar la hora» (con la que tenía).
  const [ventana, setVentana] = useState<'enviar' | 'cambiar' | null>(null)
  const [progreso, setProgreso] = useState<ComunicadoEnLista['envios'] | null>(null)
  // «Ver quiénes» lleva al censo: solo a quien puede abrirlo (Redes escribe comunicados, pero no ve fichas).
  const role = useAuthStore((state) => state.cms?.role ?? 'USER')
  const veElCenso = rolesPorRutaCms.hermanos.includes(role)
  // A quién va, plegado salvo que el comunicado ya traiga algún filtro: null es «sin tocar», y entonces manda lo guardado.
  const [filtrosAbiertos, setFiltrosAbiertos] = useState<boolean | null>(null)
  // La prueba va por defecto a la cuenta de quien está conectado; null es «sin tocar».
  const emailDeLaCuenta = useAuthStore((state) => state.cms?.email ?? '')
  const [destinoDePrueba, setDestinoDePrueba] = useState<string | null>(null)
  // Las plantillas libres de Emails; si no llegan (sin permiso, o sin red), no hay desplegable.
  const [libres, setLibres] = useState<Awaited<ReturnType<typeof plantillasLibres>> | null>(null)
  useEffect(() => {
    let cancelado = false
    plantillasLibres().then((l) => { if (!cancelado) setLibres(l) }).catch(() => undefined)
    return () => { cancelado = true }
  }, [])

  const cargar = useCallback(async () => {
    const c = await comunicado(id)
    setOriginal(c)
    setForm(aDatos(c))
    if (c.estado !== 'BORRADOR') setProgreso((await comunicados()).find((x) => x.id === id)?.envios ?? null)
  }, [id])

  useEffect(() => {
    let cancelado = false
    comunicado(id)
      .then(async (c) => {
        if (cancelado) return
        setOriginal(c); setForm(aDatos(c))
        if (c.estado !== 'BORRADOR') {
          const envios = (await comunicados()).find((x) => x.id === id)?.envios ?? null
          if (!cancelado) setProgreso(envios)
        }
      })
      .catch((err: unknown) => { if (!cancelado) setError(mensaje(err, 'No se ha podido cargar el comunicado.')) })
    return () => { cancelado = true }
  }, [id])

  // Mientras se envía, cómo va: cada pocos segundos, hasta que termina.
  const enviandose = original?.estado === 'ENVIANDO'
  useEffect(() => {
    if (!enviandose) return
    const reloj = setInterval(() => { void cargar().catch(() => undefined) }, 3000)
    return () => clearInterval(reloj)
  }, [enviandose, cargar])

  // Programado: al pasar su hora, el servidor lo pone a salir (mira cada minuto).
  // Se recarga entonces para enseñar cómo va, sin tener que salir y volver.
  const programadoPara = original?.estado === 'PROGRAMADO' ? original.programadoPara : null
  useEffect(() => {
    if (!programadoPara) return
    const espera = Math.max(0, new Date(programadoPara).getTime() - Date.now()) + 70_000
    // setTimeout no admite más de unos 24 días: más allá, ya se habrá recargado la pantalla.
    if (espera > 2 ** 31 - 1) return
    const reloj = setTimeout(() => { void cargar().catch(() => undefined) }, espera)
    return () => clearTimeout(reloj)
  }, [programadoPara, cargar])

  // A cuántas direcciones llegaría, cuando se deja de tocar el segmento.
  const tipo = form?.tipo
  const segmentoTexto = JSON.stringify(form?.segmento ?? null)
  useEffect(() => {
    if (!tipo || (original?.estado !== 'BORRADOR' && original?.estado !== 'PROGRAMADO')) return
    let cancelado = false
    const reloj = setTimeout(() => {
      destinatariosDe(tipo, JSON.parse(segmentoTexto) as Segmento)
        .then((c) => { if (!cancelado) setCuenta(c) })
        .catch(() => { if (!cancelado) setCuenta(null) })
    }, 350)
    return () => { cancelado = true; clearTimeout(reloj) }
  }, [tipo, segmentoTexto, original?.estado])

  if (!original || !form) {
    return error ? <Alert severity="error">{error}</Alert> : <CircularProgress aria-label="Cargando el comunicado" />
  }

  const sucio = JSON.stringify(form) !== JSON.stringify(aDatos(original))
  const campo = <K extends keyof DatosComunicado>(k: K, v: DatosComunicado[K]) => setForm({ ...form, [k]: v })
  const segmento = (cambios: Partial<Segmento>) => setForm({ ...form, segmento: { ...form.segmento, ...cambios } })
  const hayFiltros = !!(form.segmento.conPapeleta || form.segmento.apuntadosA || form.segmento.conDeuda || form.segmento.edad || form.segmento.poblacion?.trim())
  const verFiltros = filtrosAbiertos ?? hayFiltros
  const quitarFiltros = () => {
    setForm({ ...form, segmento: { conPapeleta: null, apuntadosA: null, conDeuda: false, edad: null, poblacion: '' } })
    setFiltrosAbiertos(false)
  }
  const destino = (destinoDePrueba ?? emailDeLaCuenta).trim()
  const destinoValido = /^[^\s@,;<>()":\\[\]]+@[^\s@,;<>()":\\[\]]+\.[^\s@,;<>()":\\[\]]+$/.test(destino) && destino.length <= 191
  const cuerpoVacio = form.cuerpo.replace(/<[^>]*>/g, '').trim() === '' && !/<img/i.test(form.cuerpo)

  const guardar = async () => {
    setGuardando(true); setError(null); setAviso(null)
    try { const c = await guardarComunicado(id, form); setOriginal(c); setForm(aDatos(c)); setAviso('Borrador guardado.') }
    catch (err: unknown) { setError(mensaje(err, 'No se ha podido guardar.')) }
    finally { setGuardando(false) }
  }

  const probar = async () => {
    setGuardando(true); setError(null); setAviso(null)
    try {
      if (sucio) { const c = await guardarComunicado(id, form); setOriginal(c); setForm(aDatos(c)) }
      setAviso((await enviarPrueba(id, destino)).message)
    } catch (err: unknown) { setError(mensaje(err, 'No se ha podido enviar la prueba.')) }
    finally { setGuardando(false) }
  }

  const enviar = async () => {
    setConfirmar(null); setVentana(null); setGuardando(true); setError(null); setAviso(null)
    try {
      if (sucio) await guardarComunicado(id, form)
      setAviso((await enviarComunicado(id)).message)
      await cargar()
    } catch (err: unknown) { setError(mensaje(err, 'No se ha podido enviar.')) }
    finally { setGuardando(false) }
  }

  const programar = async (cuando: string) => {
    setVentana(null); setGuardando(true); setError(null); setAviso(null)
    try {
      if (sucio) await guardarComunicado(id, form)
      const c = await programarComunicado(id, cuando)
      setOriginal(c); setForm(aDatos(c))
      setAviso(`Programado: empieza a salir el ${fechaEnMadrid(cuando, { weekday: 'long', day: 'numeric', month: 'long' })}, a las ${fechaEnMadrid(cuando, { hour: 'numeric', minute: '2-digit' })}.`)
    } catch (err: unknown) { setError(mensaje(err, 'No se ha podido programar.')) }
    finally { setGuardando(false) }
  }

  const devolver = async () => {
    setConfirmar(null); setError(null); setAviso(null)
    try { const c = await devolverABorrador(id); setOriginal(c); setForm(aDatos(c)); setAviso('Vuelve a ser un borrador: ya se puede corregir.') }
    catch (err: unknown) { setError(mensaje(err, 'No se ha podido devolver a borrador.')) }
  }

  const borrar = async () => {
    setConfirmar(null)
    try { await borrarComunicado(id); navegar(LISTADO) }
    catch (err: unknown) { setError(mensaje(err, 'No se ha podido borrar.')) }
  }

  const reintentar = async () => {
    setError(null)
    try { setAviso((await reintentarFallidos(id)).message); await cargar() }
    catch (err: unknown) { setError(mensaje(err, 'No se ha podido reintentar.')) }
  }

  const titulo = `${original.tipo === 'BOLETIN' ? 'Boletín' : 'Aviso'}: ${original.asunto}`
  const ventanaDeEnvio = cuenta && (
    <VentanaDeEnvio
      abierto={ventana !== null}
      descripcion={`${form.asunto} · ${form.tipo === 'BOLETIN' ? 'boletín' : 'aviso'}`}
      correos={cuenta.correos}
      ritmo={cuenta.ritmo}
      modoInicial={ventana === 'cambiar' ? 'programado' : 'ahora'}
      programadoPara={original.programadoPara}
      onEnviarAhora={() => void enviar()}
      onProgramar={(cuando) => void programar(cuando)}
      onCerrar={() => setVentana(null)}
    />
  )

  if (original.estado === 'PROGRAMADO' && original.programadoPara) {
    const cuando = original.programadoPara
    return <>
      <Helmet><title>{`${original.asunto} | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <CabeceraSeccion titulo={titulo} subtitulo={original.para}>
        <Button component={Link} to={LISTADO}>Volver al listado</Button>
      </CabeceraSeccion>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {aviso && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setAviso(null)}>{aviso}</Alert>}
      <Paper sx={{ p: 2.5, mb: 3, maxWidth: 760, display: 'grid', gap: 2 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          {/* La hoja de calendario: el día se lee de un vistazo. */}
          <Box aria-hidden sx={{ flex: '0 0 64px', height: 64, borderRadius: 1.5, bgcolor: 'primary.main', color: 'primary.contrastText', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>
            <Typography component="span" sx={{ fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' }}>{fechaEnMadrid(cuando, { month: 'short' }).replace('.', '')}</Typography>
            <Typography component="span" sx={{ fontSize: 26, fontWeight: 700 }}>{fechaEnMadrid(cuando, { day: 'numeric' })}</Typography>
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 600, fontSize: 18 }}>
              {`Programado para el ${fechaEnMadrid(cuando, { weekday: 'long', day: 'numeric', month: 'long' })}, a las ${fechaEnMadrid(cuando, { hour: 'numeric', minute: '2-digit' })}`}
            </Typography>
            {cuenta && <Typography variant="body2" color="text.secondary">{`Hoy llegaría a ${plural(cuenta.correos, 'dirección', 'direcciones')}.`}</Typography>}
          </Box>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          Hasta esa hora se puede cambiar la hora o devolverlo a borrador para corregir el texto. A quién va se calcula al empezar: quien entre en el segmento hasta entonces también lo recibe.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <Button variant="outlined" disabled={!cuenta} onClick={() => setVentana('cambiar')}>Cambiar la hora</Button>
          <Button variant="outlined" onClick={() => setConfirmar('devolver')}>Devolver a borrador</Button>
          <Button disabled={!cuenta?.correos} onClick={() => setConfirmar('enviarYa')}>Enviarlo ya</Button>
        </Stack>
      </Paper>
      <Paper sx={{ p: { xs: 2.5, md: 4 }, maxWidth: 760, '& img': { maxWidth: '100%', height: 'auto' } }}>
        <Box dangerouslySetInnerHTML={{ __html: limpiarHtml(original.cuerpo) }} />
      </Paper>
      {ventanaDeEnvio}
      <DialogoConfirmacion
        abierto={confirmar === 'enviarYa'}
        titulo="¿Enviarlo ya?"
        mensaje={`Empieza a salir ahora, sin esperar a su hora, a ${plural(cuenta?.correos ?? 0, 'dirección', 'direcciones')}. Una vez enviado ya no se puede cambiar ni retirar.`}
        textoConfirmar="Enviarlo ya"
        onConfirmar={() => void enviar()}
        onCancelar={() => setConfirmar(null)}
      />
      <DialogoConfirmacion
        abierto={confirmar === 'devolver'}
        titulo="¿Devolver a borrador?"
        mensaje="Deja de estar programado: no saldrá hasta que lo vuelvas a enviar o a programar."
        textoConfirmar="Devolver a borrador"
        onConfirmar={() => void devolver()}
        onCancelar={() => setConfirmar(null)}
      />
    </>
  }

  if (original.estado !== 'BORRADOR') {
    // Lo que rebotó sí salió: cuenta como enviado y el aviso de abajo dice cuántos no llegaron.
    const total = progreso ? progreso.enviados + progreso.fallidos + progreso.rebotados + progreso.pendientes : 0
    const hechos = progreso ? progreso.enviados + progreso.fallidos + progreso.rebotados : 0
    return <>
      <Helmet><title>{`${original.asunto} | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <CabeceraSeccion titulo={titulo} subtitulo={original.para}>
        <Button component={Link} to={LISTADO}>Volver al listado</Button>
      </CabeceraSeccion>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {aviso && <Alert severity="success" sx={{ mb: 2 }}>{aviso}</Alert>}
      {progreso && (
        <Paper sx={{ p: 2.5, mb: 3, maxWidth: 760 }}>
          <Typography sx={{ fontWeight: 600, mb: 1 }}>
            {original.estado === 'ENVIANDO' ? `Enviando: ${hechos} de ${total}` : `Enviado a ${plural(progreso.enviados + progreso.rebotados, 'dirección', 'direcciones')}`}
          </Typography>
          <LinearProgress variant="determinate" value={total ? (hechos / total) * 100 : 100} aria-label="Progreso del envío" sx={{ mb: 1.5 }} />
          {original.estado === 'ENVIANDO' && <Typography variant="body2" color="text.secondary">Sale poco a poco, con un tope de correos al día: lo que no quepa hoy sale mañana. Se puede cerrar esta pantalla: sigue enviándose.</Typography>}
          {progreso.fallidos > 0 && (
            <Alert severity="warning" sx={{ mt: 1.5 }} action={original.estado === 'ENVIADO' ? <Button color="inherit" size="small" onClick={() => void reintentar()}>Reintentar</Button> : undefined}>
              {plural(progreso.fallidos, 'correo no ha salido', 'correos no han salido')}. Suele ser el cupo diario de la cuenta: reinténtalo mañana.
            </Alert>
          )}
          {progreso.rebotados > 0 && (
            <Alert severity="info" sx={{ mt: 1.5 }} action={veElCenso ? <Button color="inherit" size="small" component={Link} to="/cms/hermanos?correo=rebota">Ver quiénes</Button> : undefined}>
              {plural(progreso.rebotados, 'correo rebotó', 'correos rebotaron')}: la dirección no existe o no admite correo. No se vuelve a intentar; hay que corregirla en la ficha.
            </Alert>
          )}
        </Paper>
      )}
      <Paper sx={{ p: { xs: 2.5, md: 4 }, maxWidth: 760, '& img': { maxWidth: '100%', height: 'auto' } }}>
        <Box dangerouslySetInnerHTML={{ __html: limpiarHtml(original.cuerpo) }} />
      </Paper>
    </>
  }

  return <>
    <Helmet><title>{`${original.asunto} | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
    <PantallaEdicion titulo="Escribir el comunicado" nombre={original.asunto} sucio={sucio} guardando={guardando} volverA={LISTADO} onGuardar={guardar}
      aviso={error ? { tipo: 'error', texto: error } : aviso ? { tipo: 'exito', texto: aviso } : null}>
      <Stack spacing={2.5}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField select label="Qué es" value={form.tipo} onChange={(e) => campo('tipo', e.target.value as TipoComunicado)} sx={{ minWidth: 180 }}>
            <MenuItem value="BOLETIN">Boletín</MenuItem>
            <MenuItem value="AVISO">Aviso</MenuItem>
          </TextField>
          <TextField label="Asunto" value={form.asunto} onChange={(e) => campo('asunto', e.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} fullWidth />
        </Stack>
        {libres && libres.length > 0 && (
          <TextField select size="small" label="Partir de una plantilla" value="" sx={{ maxWidth: 420 }}
            helperText="Pone el asunto y el texto de la plantilla en lugar de lo escrito. Se crean en Emails."
            onChange={(e) => {
              const p = libres.find((x) => x.id === Number(e.target.value))
              if (p) setForm({ ...form, asunto: p.asunto || form.asunto, cuerpo: p.cuerpo })
            }}>
            {libres.map((p) => <MenuItem key={p.id} value={p.id}>{p.nombre}</MenuItem>)}
          </TextField>
        )}
        <EditorTexto
          valor={form.cuerpo}
          onCambio={(html) => campo('cuerpo', html)}
          etiqueta="Texto"
          ayuda="Empieza tras el saludo («Estimado Pablo:»), que se pone solo con el nombre de cada uno. La firma también va sola."
        />

        <Paper variant="outlined" sx={{ p: 2.5, display: 'grid', gap: 2 }}>
          <Typography sx={{ fontWeight: 600 }}>A quién va</Typography>
          {!verFiltros && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
              <Alert severity={cuenta && cuenta.correos === 0 ? 'warning' : 'info'} sx={{ flex: 1 }}>
                {form.tipo === 'BOLETIN' ? 'A todos los suscritos al boletín' : 'A todos los hermanos activos'}
                {cuenta ? (cuenta.correos > 0 ? `: ${plural(cuenta.correos, 'dirección', 'direcciones')} (un correo por dirección)` : ': no llegaría a nadie') : ''}
                {'.'}
                {cuenta && cuenta.sinCorreo > 0 ? ` ${plural(cuenta.sinCorreo, 'ficha no tiene', 'fichas no tienen')} correo.` : ''}
              </Alert>
              <Button size="small" onClick={() => setFiltrosAbiertos(true)} sx={{ alignSelf: { xs: 'flex-start', sm: 'center' } }}>Solo a algunos…</Button>
            </Stack>
          )}
          <Collapse in={verFiltros} unmountOnExit>
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="body2" color="text.secondary">
                {form.tipo === 'BOLETIN' ? 'A los hermanos activos suscritos al boletín' : 'A los hermanos activos'}{', y de ellos, solo a quienes cumplan lo que marques aquí.'}
              </Typography>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(3, minmax(0, 1fr))' } }}>
                {activo('procesion') && (
                  // Un solo desplegable para los dos filtros de una salida: «apuntados»
                  // ya incluye a quien tiene la papeleta, y juntos no dirían nada más.
                  <TextField
                    select size="small" label="Papeleta"
                    slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                    value={form.segmento.apuntadosA ? `apuntados-${form.segmento.apuntadosA}` : form.segmento.conPapeleta ? `papeleta-${form.segmento.conPapeleta}` : ''}
                    onChange={(e) => {
                      const [filtro, salida] = e.target.value.split('-')
                      segmento({ conPapeleta: filtro === 'papeleta' ? Number(salida) : null, apuntadosA: filtro === 'apuntados' ? Number(salida) : null })
                    }}
                    helperText={form.segmento.apuntadosA ? 'Con su papeleta de este año, o pedida y aún sin recoger.' : undefined}
                  >
                    <MenuItem value="">Da igual</MenuItem>
                    {salidas.flatMap((s) => [
                      <MenuItem key={`papeleta-${s.id}`} value={`papeleta-${s.id}`}>{`Con papeleta ${deArticulo(s.articulo, s.nombre)}`}</MenuItem>,
                      <MenuItem key={`apuntados-${s.id}`} value={`apuntados-${s.id}`}>{`Apuntados ${aArticulo(s.articulo, s.nombre)}`}</MenuItem>,
                    ])}
                  </TextField>
                )}
                <TextField select size="small" label="Edad" slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} value={form.segmento.edad ?? ''} onChange={(e) => segmento({ edad: (e.target.value || null) as Segmento['edad'] })}>
                  <MenuItem value="">Da igual</MenuItem>
                  <MenuItem value="MAYORES">Mayores de edad</MenuItem>
                  <MenuItem value="MENORES">Menores (les llega a su tutor)</MenuItem>
                </TextField>
                <TextField size="small" label="Población" value={form.segmento.poblacion ?? ''} onChange={(e) => segmento({ poblacion: e.target.value })} placeholder="Todas" slotProps={{ htmlInput: { maxLength: 100 }, inputLabel: { shrink: true } }} />
              </Box>
              <FormControlLabel control={<Checkbox checked={form.segmento.conDeuda ?? false} onChange={(e) => segmento({ conDeuda: e.target.checked })} />} label="Solo quien tiene cuotas pendientes" />
              {cuenta && (
                <Alert severity={cuenta.correos > 0 ? 'info' : 'warning'}>
                  {cuenta.correos > 0 ? `Llegará a ${plural(cuenta.correos, 'dirección', 'direcciones')}` : 'No llegaría a nadie'}
                  {cuenta.sinCorreo > 0 ? ` (${plural(cuenta.sinCorreo, 'ficha no tiene', 'fichas no tienen')} correo).` : '.'}
                  {' '}Una familia con varias fichas recibe un solo correo.
                </Alert>
              )}
              <Box>
                <Button size="small" onClick={quitarFiltros}>Quitar los filtros</Button>
              </Box>
            </Box>
          </Collapse>
        </Paper>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between' }}>
          <Button color="error" onClick={() => setConfirmar('borrar')}>Borrar el borrador</Button>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField
              size="small" type="email" label="Mandar la prueba a" value={destinoDePrueba ?? emailDeLaCuenta}
              onChange={(e) => setDestinoDePrueba(e.target.value)}
              error={destino !== '' && !destinoValido} sx={{ minWidth: { sm: 340 } }}
              slotProps={{ htmlInput: { maxLength: 191 } }}
            />
            <Button variant="outlined" disabled={guardando || cuerpoVacio || !form.asunto.trim() || !destinoValido} onClick={() => void probar()}>Enviar una prueba</Button>
            <Button variant="contained" startIcon={<SendIcon />} disabled={guardando || cuerpoVacio || !form.asunto.trim() || !cuenta?.correos} onClick={() => setVentana('enviar')}>
              Enviar
            </Button>
          </Stack>
        </Stack>
      </Stack>
    </PantallaEdicion>

    {ventanaDeEnvio}
    <DialogoConfirmacion
      abierto={confirmar === 'borrar'}
      titulo="¿Borrar el borrador?"
      mensaje="Se pierde lo escrito. No se puede deshacer."
      textoConfirmar="Borrar"
      peligro
      onConfirmar={() => void borrar()}
      onCancelar={() => setConfirmar(null)}
    />
  </>
}
