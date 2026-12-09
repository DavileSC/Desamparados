import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Alert, Box, Button, Checkbox, CircularProgress, Paper, Stack, TextField, Typography } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { Helmet } from 'react-helmet-async'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import DialogoConfirmacion from '../../components/DialogoConfirmacion'
import TarjetaNoticia from '../../components/TarjetaNoticia'
import { hoy } from '../../lib/fechas'
import { direccionAutomatica } from '../../lib/slug'
import { ANCHO_EDICION } from './PantallaEdicion'
import AvisoCambiosSinGuardar from './ficha/AvisoCambiosSinGuardar'
import { IrA, useFichaCms } from './ficha/useFichaCms'
import CampoImagen from './CampoImagen'
import EncuadreDeFoto from './EncuadreDeFoto'
import topes from '../../../../shared/topes-contenido.json'
import { PROPORCION_DEL_RECORTE } from '../../../../shared/instagram.mjs'
import EditorTexto from './EditorTexto'
import { EtiquetaEstado, Progreso } from './redaccion/FilaRedaccion'
import { haceCuanto, piezasDeNoticia, tieneTexto } from './redaccion/completitud'
import { useTemaCms } from '../../app/useTemaCms'
import { CLAVE_PANEL_HOY } from '../../app/usePanelDeHoy'
import { crearNoticia, noticiaDelCms, actualizarNoticia, invalidarNoticiasPublicas, type BorradoresDeRedes, type NoticiaDeLaApi, type DatosDeNoticia } from '../../lib/api/noticias'
import { ErrorDeApi } from '../../lib/api/cliente'
import { CLAVE_INSTAGRAM, estadoInstagram, publicarNoticiaEnInstagram, type EstadoInstagram } from '../../lib/api/instagram'
import { CLAVE_X, enlaceParaPublicarEnX, estadoX, publicarNoticiaEnX, type EstadoX } from '../../lib/api/x'
import { CLAVE_LISTAS_DE_REDES, guardarHashtagParaOtrasVeces, listasDeRedes } from '../../lib/api/redes'
import { CLAVE_PLANTILLAS_NOTICIA, plantillasNoticia, type PlantillaNoticia } from '../../lib/api/plantillasNoticia'
import { site } from '../../config/site'
import { useAhora } from '../../hooks/useAhora'
import {
  NOMBRE_DE_LA_RED, REDES, borradoresDe, borradoresNuevos, imagenParaRedes, pieDeLaFicha, postDeLaFicha,
  problemaEnInstagram, problemaEnX, textoDePublicar, type Red,
} from './redes/borradores'
import EstadoDeLaRed from './redes/EstadoDeLaRed'
import PestanaInstagram from './redes/PestanaInstagram'
import PestanaX from './redes/PestanaX'
import { VistaInstagram, VistaX } from './redes/VistasPrevias'
import { VentanaConectarInstagram, VentanaConectarX } from './redes/Conexiones'
import MenuDePlantillas from './redes/MenuDePlantillas'
import { avisoDeHuecosDeLaWeb, cambiosDeLaPlantilla, hayAlgoEscrito, type PestanaDePlantilla } from './redes/plantillas'
import { MEGAS_FOTO } from '../../lib/api/subida'

/** El tope del extracto: el de su columna en la base, que la API también comprueba. */
const EXTRACTO_MAXIMO = topes.extractoNoticia

type Accion = 'borrador' | 'publicar' | 'guardar' | 'despublicar'
type Pestana = 'web' | Red
type Formulario = DatosDeNoticia & BorradoresDeRedes

/** Lo que la ficha se dice a sí misma al volver a abrirse tras mandar a las redes. */
interface Vuelta {
  volver?: string
  aviso?: string
  /** Por qué no llegó a cada red, para decirlo en su pestaña. */
  fallos?: Partial<Record<Red, string>>
}

const mensajeDeError = (e: unknown, siNo: string) => (e instanceof Error ? e.message : siNo)

/**
 * La ficha de una noticia, nueva o ya escrita, con tres pestañas: la noticia
 * de la web, lo que va a Instagram y lo que va a X. Cada red lleva su casilla
 * y solo se manda lo marcado; lo preparado en una pestaña desmarcada se guarda.
 *
 * La pantalla se vuelve a montar entera en cada navegación (`key`): tras
 * publicar, si una red falla, se vuelve a esta misma ficha con lo que pasó, y
 * tiene que leerse otra vez del servidor, ya publicada.
 *
 * Una nueva espera a saber qué cuentas hay conectadas: con ellas se marcan
 * las redes de partida.
 */
export default function NoticiaEditPage() {
  const { id } = useParams()
  const { key } = useLocation()
  const cuentaIg = useQuery({ queryKey: CLAVE_INSTAGRAM, queryFn: estadoInstagram, retry: false })
  const cuentaX = useQuery({ queryKey: CLAVE_X, queryFn: estadoX, retry: false })
  if (id === undefined && (cuentaIg.isPending || cuentaX.isPending)) return <CircularProgress aria-label="Cargando la noticia" />
  return <FichaDeNoticia key={key} cuentaIg={cuentaIg.data} cuentaX={cuentaX.data} />
}

function FichaDeNoticia({ cuentaIg, cuentaX }: { cuentaIg: EstadoInstagram | undefined; cuentaX: EstadoX | undefined }) {
  const { id } = useParams()
  const nueva = id === undefined
  const vuelta = (useLocation().state ?? {}) as Vuelta
  const queryClient = useQueryClient()
  const [confirmando, setConfirmando] = useState<Accion | Red | null>(null)
  const [pestana, setPestana] = useState<Pestana>(() => REDES.find((r) => vuelta.fallos?.[r]) ?? 'web')
  const [enviando, setEnviando] = useState<Red | null>(null)
  const [conectando, setConectando] = useState<Red | null>(null)
  const { data: listas } = useQuery({ queryKey: CLAVE_LISTAS_DE_REDES, queryFn: listasDeRedes })
  const { data: plantillas } = useQuery({ queryKey: CLAVE_PLANTILLAS_NOTICIA, queryFn: plantillasNoticia })
  // La plantilla elegida en una pestaña que ya tenía algo escrito: se pregunta antes de pisarlo.
  const [plantillaPorConfirmar, setPlantillaPorConfirmar] = useState<{ plantilla: PlantillaNoticia; pestana: PestanaDePlantilla } | null>(null)

  const { cargado: guardada, form, inicial, sucio, guardando, error, bloqueo, borrador, volverAlListado, campo, setForm, guardar: guardarFicha } =
    useFichaCms<NoticiaDeLaApi, Formulario>({
      listado: '/cms/noticias',
      origen: nueva ? null : Number(id),
      cargar: noticiaDelCms,
      aFormulario: (item) => ({
        titulo: item.titulo, contenido: item.contenido, extracto: item.extracto ?? '',
        imagenUrl: item.imagenUrl ?? '', encuadreX: item.encuadreX, encuadreY: item.encuadreY,
        visible: item.visible, fecha: item.fecha.slice(0, 10), slug: item.slug,
        ...borradoresDe(item),
      }),
      vacio: vacia({ ig: cuentaIg?.conectada ?? false, x: cuentaX?.conectada ?? false }),
      errorAlCargar: 'No se ha podido cargar la noticia.',
    })

  const ahora = useAhora()

  if (error && !form) return <Alert severity="error">{error}</Alert>
  if (!form || !inicial) return <CircularProgress aria-label="Cargando la noticia" />

  const publicada = !nueva && inicial.visible
  const conTitulo = form.titulo.trim() !== ''
  const conTexto = tieneTexto(form.contenido)
  // En la web cada noticia va con su foto (la principal del archivo y su
  // miniatura): sin ella no se publica, y a una publicada no se le quita.
  // La API lo comprueba igual; aquí se avisa antes de pulsar.
  const conFoto = Boolean(form.imagenUrl)
  const quitandoLaFoto = publicada && !conFoto && Boolean(inicial.imagenUrl)
  const avisoFoto = !publicada && !conFoto
    ? 'Para publicarla, sube una foto.'
    : quitandoLaFoto ? 'Una noticia publicada necesita su foto: sube otra o pásala a borrador.' : null

  const slug = guardada?.slug ?? (form.slug || direccionAutomatica(form.titulo, form.fecha ?? hoy()))
  const marcada = (red: Red) => (red === 'ig' ? form.igActiva : form.xActiva)
  const mandada = (red: Red) => {
    const el = red === 'ig' ? guardada?.instagramEl : guardada?.xEl
    return el ? { el, enlace: (red === 'ig' ? guardada?.instagramEnlace : guardada?.xEnlace) ?? null } : null
  }
  const problemaDe = (red: Red) => (red === 'ig' ? problemaEnInstagram(form, cuentaIg) : problemaEnX(form, slug, cuentaX))
  // Al publicar un borrador se manda a las marcadas que aún no tienen nada
  // allí: una que se despublicó y se vuelve a publicar no se repite sola.
  const redesAlPublicar = REDES.filter((r) => marcada(r) && !mandada(r))
  // Lo que dejó una plantilla sin rellenar no sale en la web: la API tampoco
  // lo deja publicar. En una publicada, solo si se ha tocado el texto, como allí.
  const huecosWeb = avisoDeHuecosDeLaWeb(form)
  const cambiaElTexto = form.titulo !== inicial.titulo || form.extracto !== inicial.extracto || form.contenido !== inicial.contenido
  const frenanLosHuecos = Boolean(huecosWeb) && (!publicada || cambiaElTexto)
  const problemasAlPublicar = [
    huecosWeb && `Noticia: ${huecosWeb}`,
    ...redesAlPublicar.map((r) => problemaDe(r) && `${NOMBRE_DE_LA_RED[r]}: ${problemaDe(r)}`),
  ].filter(Boolean)

  const datosPara = (visible: boolean): DatosDeNoticia => ({
    ...form,
    visible,
    // El esquema pide contenido no vacío; un borrador puede no tener texto aún.
    contenido: form.contenido || '<p></p>',
    // En una nueva, la fecha solo se manda si se ha tocado: si no, el servidor
    // pone el momento de guardar, con su hora, y el orden del día se respeta.
    fecha: nueva && form.fecha === inicial.fecha ? undefined : form.fecha,
    slug: form.slug?.trim() || undefined,
  })

  const trasGuardar = () => {
    // El contador de borradores del menú sale del panel del Inicio.
    void queryClient.invalidateQueries({ queryKey: CLAVE_PANEL_HOY })
    // Y la portada y el archivo públicos, o en esta misma pestaña la web
    // seguiría enseñando lo de antes hasta que caducara su caché.
    invalidarNoticiasPublicas(queryClient)
  }

  /**
   * Manda la noticia ya guardada a las redes, una tras otra. Un fallo no para
   * la siguiente: cada red dice lo suyo en su pestaña.
   */
  const mandar = async (noticiaId: number, redes: Red[]) => {
    const fallos: Partial<Record<Red, string>> = {}
    for (const red of redes) {
      setEnviando(red)
      try {
        if (red === 'ig') await publicarNoticiaEnInstagram(noticiaId, Boolean(mandada('ig')))
        else await publicarNoticiaEnX(noticiaId, Boolean(mandada('x')))
      } catch (e) {
        fallos[red] = mensajeDeError(e, `No se ha podido hablar con ${NOMBRE_DE_LA_RED[red]}.`)
        // El token caducado o las claves malas: el servidor lo ha apuntado en la cuenta.
        if (e instanceof ErrorDeApi && e.status === 409) void queryClient.invalidateQueries({ queryKey: red === 'ig' ? CLAVE_INSTAGRAM : CLAVE_X })
      }
    }
    setEnviando(null)
    return fallos
  }

  const vueltaAEstaFicha = (noticiaId: number, fallos: Partial<Record<Red, string>>, aviso?: string) =>
    new IrA(`/cms/noticias/${noticiaId}/editar`, { volver: vuelta.volver, fallos, aviso } satisfies Vuelta)

  const guardar = async (accion: Accion) => {
    setConfirmando(null)
    const redes = accion === 'publicar' ? redesAlPublicar : []
    const nombres = redes.map((r) => NOMBRE_DE_LA_RED[r]).join(' y ')
    await guardarFicha(
      async () => {
        const datos = datosPara(accion === 'publicar' || accion === 'guardar')
        const resultado = nueva ? await crearNoticia(datos) : await actualizarNoticia(Number(id), datos)
        trasGuardar()
        const fallos = await mandar(resultado.id, redes)
        // Publicada en la web pase lo que pase en las redes: si alguna falla,
        // se vuelve a la ficha, que dice qué ha pasado y deja reintentarlo.
        if (Object.keys(fallos).length > 0) return vueltaAEstaFicha(resultado.id, fallos)
      },
      {
        siFalla: 'No se ha podido guardar la noticia.',
        aviso: {
          borrador: 'Borrador guardado. No se ve en la web hasta que se publique.',
          publicar: redes.length ? `Noticia publicada en la web y mandada a ${nombres}.` : 'Noticia publicada: ya se ve en la web.',
          guardar: 'Cambios guardados: ya se ven en la web.',
          despublicar: 'Noticia pasada a borrador: ya no se ve en la web.',
        }[accion],
      },
    )
  }

  /** Desde la pestaña de una noticia ya publicada: guarda lo que haya y la manda a esa red. */
  const mandarDesdeLaPestana = async (red: Red) => {
    setConfirmando(null)
    const noticiaId = Number(id)
    await guardarFicha(
      async () => {
        if (sucio) {
          await actualizarNoticia(noticiaId, datosPara(true))
          trasGuardar()
        }
        const fallos = await mandar(noticiaId, [red])
        return vueltaAEstaFicha(noticiaId, fallos, fallos[red] ? undefined : `Mandada a ${NOMBRE_DE_LA_RED[red]}.`)
      },
      { siFalla: 'No se ha podido guardar la noticia.', aviso: '' },
    )
  }

  // Guardar un borrador no se ve fuera: va directo. Lo demás cambia la web o las redes y se confirma.
  const pedir = (accion: Accion) => (accion === 'borrador' ? void guardar(accion) : setConfirmando(accion))

  const titulo = nueva ? 'Nueva noticia' : (guardada?.titulo ?? form.titulo)
  const estadoTexto = nueva
    ? 'Sin guardar todavía'
    : `${inicial.visible ? 'Publicada' : 'Borrador'}${guardada?.updatedAt ? ` · guardada ${haceCuanto(guardada.updatedAt)}` : ''}`
  const ocupada = guardando || enviando !== null
  const encuadre = { x: form.encuadreX ?? 50, y: form.encuadreY ?? 50 }
  const cambiarBorrador = <K extends keyof BorradoresDeRedes>(clave: K, valor: BorradoresDeRedes[K]) => campo(clave, valor as Formulario[K])
  const guardarHashtag = (hashtag: string) => {
    guardarHashtagParaOtrasVeces(hashtag)
      .then((nuevas) => queryClient.setQueryData(CLAVE_LISTAS_DE_REDES, nuevas))
      // Si no se guarda para otras veces, se queda puesto en esta noticia igual.
      .catch(() => {})
  }
  const usarPlantilla = (plantilla: PlantillaNoticia, pestana: PestanaDePlantilla) => {
    setPlantillaPorConfirmar(null)
    const conectadas = { ig: cuentaIg?.conectada ?? false, x: cuentaX?.conectada ?? false }
    setForm((actual) => (actual ? { ...actual, ...cambiosDeLaPlantilla(plantilla, pestana, conectadas) } : actual))
  }
  const elegirPlantilla = (pestana: PestanaDePlantilla) => (plantilla: PlantillaNoticia) => {
    if (hayAlgoEscrito(form, pestana)) setPlantillaPorConfirmar({ plantilla, pestana })
    else usarPlantilla(plantilla, pestana)
  }
  const menuDePlantillas = (pestana: PestanaDePlantilla) => (
    <MenuDePlantillas plantillas={plantillas} onElegir={elegirPlantilla(pestana)} donde={pestana === 'web' ? 'la noticia' : NOMBRE_DE_LA_RED[pestana]} />
  )
  const confirmacion = dialogoDe(confirmando, { redes: redesAlPublicar, sucio, cuentaIg, cuentaX, otraVez: (r: Red) => Boolean(mandada(r)) })

  const estadoDeLaRed = (red: Red) => {
    const cuenta = red === 'ig' ? cuentaIg : cuentaX
    return (
      <EstadoDeLaRed
        red={red}
        cuenta={cuenta}
        avisoDeLaCuenta={red === 'ig' ? (cuentaIg?.errorAlRenovar ?? null) : (cuentaX?.errorDeClaves ?? null)}
        onConectar={() => setConectando(red)}
        mandada={mandada(red)}
        publicada={publicada}
        problema={problemaDe(red)}
        enviando={enviando === red}
        fallo={vuelta.fallos?.[red] ?? null}
        onMandar={() => setConfirmando(red)}
        sinCuenta={red === 'x' && publicada ? (
          <Button size="small" color="inherit" href={enlaceParaPublicarEnX(postDeLaFicha(form, slug))} target="_blank" rel="noopener" startIcon={<OpenInNewIcon />}>
            Abrir X con el post escrito
          </Button>
        ) : undefined}
      />
    )
  }

  return (
    <>
      <Helmet><title>{`${nueva ? 'Nueva noticia' : 'Editar noticia'} | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <Box sx={{ maxWidth: ANCHO_EDICION, mx: 'auto' }}>
        <Button component={Link} to={volverAlListado} startIcon={<ArrowBackIcon />} size="small" color="inherit" sx={{ mb: 1.5, color: 'text.secondary' }}>Noticias</Button>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'space-between', alignItems: 'flex-end', mb: 3 }}>
          <Box sx={{ minWidth: 0, flex: '1 1 320px' }}>
            <Typography variant="h2" component="h1" sx={{ fontSize: { xs: 26, md: 32 }, textWrap: 'balance', overflowWrap: 'anywhere' }}>{titulo}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>{estadoTexto}</Typography>
          </Box>
          <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {publicada ? (
              <>
                <Button variant="outlined" color="inherit" disabled={ocupada} onClick={() => pedir('despublicar')} sx={{ borderColor: 'divider' }}>Pasar a borrador</Button>
                <Button variant="contained" disabled={ocupada || !sucio || !conTitulo || !conTexto || quitandoLaFoto || frenanLosHuecos} onClick={() => pedir('guardar')}>Guardar cambios</Button>
              </>
            ) : (
              <>
                <Button variant="outlined" color="inherit" disabled={ocupada || !conTitulo || (!nueva && !sucio)} onClick={() => pedir('borrador')} sx={{ borderColor: 'divider' }}>Guardar borrador</Button>
                <Button variant="contained" disabled={ocupada || !conTitulo || !conTexto || !conFoto || problemasAlPublicar.length > 0} onClick={() => pedir('publicar')}>
                  {enviando ? `Mandando a ${NOMBRE_DE_LA_RED[enviando]}…` : textoDePublicar(redesAlPublicar)}
                </Button>
              </>
            )}
          </Stack>
          {(avisoFoto || (!publicada && problemasAlPublicar.length > 0) || (publicada && frenanLosHuecos)) && (
            <Box sx={{ flexBasis: '100%', textAlign: { sm: 'right' } }}>
              {[avisoFoto, ...(publicada ? [frenanLosHuecos && `Noticia: ${huecosWeb}`] : problemasAlPublicar)].filter((a): a is string => Boolean(a)).map((aviso) => (
                <Typography key={aviso} variant="body2" sx={{ color: 'text.secondary' }}>{aviso}</Typography>
              ))}
            </Box>
          )}
        </Box>

        {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
        {vuelta.aviso && <Alert severity="success" sx={{ mb: 3 }}>{vuelta.aviso}</Alert>}

        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 340px' }, alignItems: 'start' }}>
          <Paper>
            <BarraDePestanas
              pestana={pestana}
              onElegir={setPestana}
              marcadas={{ ig: form.igActiva, x: form.xActiva }}
              onMarcar={(red, valor) => cambiarBorrador(red === 'ig' ? 'igActiva' : 'xActiva', valor)}
            />
            <Box role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`pestana-${pestana}`} sx={{ p: { xs: 2.5, md: 3.5 } }}>
              {pestana === 'web' && (
                <Stack spacing={3}>
                  <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 1, mt: -1.5, ml: -1 }}>
                    {menuDePlantillas('web')}
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>Trae el título, el extracto y el texto, con huecos por rellenar.</Typography>
                  </Box>
                  <TextField
                    label="Título"
                    value={form.titulo}
                    onChange={(e) => campo('titulo', e.target.value)}
                    fullWidth
                    multiline
                    variant="standard"
                    slotProps={{ input: { sx: { fontSize: { xs: 22, md: 26 }, fontWeight: 600, lineHeight: 1.25 } } }}
                  />
                  <TextField
                    label="Extracto"
                    value={form.extracto}
                    onChange={(e) => campo('extracto', e.target.value)}
                    fullWidth
                    multiline
                    minRows={2}
                    slotProps={{ htmlInput: { maxLength: EXTRACTO_MAXIMO } }}
                    helperText={<ContadorExtracto largo={form.extracto?.length ?? 0} />}
                  />
                  <EditorTexto valor={form.contenido} onCambio={(html) => campo('contenido', html)} etiqueta="Contenido de la noticia" conHuecos completo emojisFrecuentes={listas?.emojis ?? []} />
                  {huecosWeb && <AvisoDeHuecos texto={huecosWeb} />}
                </Stack>
              )}
              {pestana !== 'web' && !marcada(pestana) && (
                <RedApagada red={pestana} onEncender={() => cambiarBorrador(pestana === 'ig' ? 'igActiva' : 'xActiva', true)} />
              )}
              {pestana === 'ig' && form.igActiva && (
                <>
                  {estadoDeLaRed('ig')}
                  <PestanaInstagram
                    ficha={form}
                    cambiar={cambiarBorrador}
                    encuadre={encuadre}
                    hashtagsOfrecidos={listas?.hashtags ?? []}
                    emojisFrecuentes={listas?.emojis ?? []}
                    onGuardarHashtag={guardarHashtag}
                    plantilla={menuDePlantillas('ig')}
                  />
                </>
              )}
              {pestana === 'x' && form.xActiva && (
                <>
                  {estadoDeLaRed('x')}
                  <PestanaX ficha={form} slug={slug} cambiar={cambiarBorrador} hashtagsOfrecidos={listas?.hashtags ?? []} emojisFrecuentes={listas?.emojis ?? []} plantilla={menuDePlantillas('x')} />
                </>
              )}
            </Box>
          </Paper>

          <Stack spacing={2.5}>
            <Panel titulo="Dónde se publica">
              <DondeSePublica
                publicada={publicada}
                filas={REDES.map((r) => ({
                  red: r,
                  cuenta: (r === 'ig' ? cuentaIg : cuentaX)?.usuario ?? null,
                  marcada: marcada(r),
                  mandada: mandada(r)?.el ?? null,
                  enviando: enviando === r,
                  fallo: Boolean(vuelta.fallos?.[r]),
                }))}
              />
            </Panel>

            {pestana === 'web' && (
              <>
                <Panel titulo="Publicación">
                  <Stack spacing={1.5}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <EtiquetaEstado visible={inicial.visible && !nueva} />
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        {publicada ? 'Se ve en la web.' : 'Nadie la ve hasta que se publique.'}
                      </Typography>
                    </Box>
                    <Progreso piezas={piezasDeNoticia(form)} />
                    <TextField
                      label="Fecha"
                      type="date"
                      size="small"
                      value={form.fecha ?? ''}
                      onChange={(e) => campo('fecha', e.target.value)}
                      helperText="Ordena las noticias: la más reciente sale la primera en la portada."
                      slotProps={{ inputLabel: { shrink: true } }}
                      fullWidth
                    />
                    {publicada && guardada && (
                      <Button size="small" href={`/noticias/${guardada.slug}`} target="_blank" rel="noopener" startIcon={<OpenInNewIcon />} sx={{ alignSelf: 'flex-start' }}>
                        Ver en la web
                      </Button>
                    )}
                  </Stack>
                </Panel>

                <Panel titulo="Foto">
                  <CampoImagen
                    apilada
                    etiqueta="Foto de la noticia"
                    valor={form.imagenUrl ?? ''}
                    onCambio={(ruta) => campo('imagenUrl', ruta)}
                    ayuda={`JPG, PNG o WebP de hasta ${MEGAS_FOTO} MB. Obligatoria para publicar. Mejor apaisada: la web la recorta de varias formas.`}
                  />
                  {form.imagenUrl && (
                    <Box sx={{ mt: 2 }}>
                      <EncuadreDeFoto
                        foto={form.imagenUrl}
                        valor={encuadre}
                        onCambio={({ x, y }) => { campo('encuadreX', x); campo('encuadreY', y) }}
                      />
                    </Box>
                  )}
                </Panel>

                <Panel titulo="Dirección en la web">
                  <Direccion nueva={nueva} slug={form.slug ?? ''} automatica={direccionAutomatica(form.titulo, form.fecha ?? hoy())} onCambio={(s) => campo('slug', s)} />
                </Panel>

                <Panel titulo="Así sale en la portada">
                  {/* La tarjeta de verdad, la misma que en la web, pero sin poder pulsarla. */}
                  <div inert style={{ pointerEvents: 'none' }} data-testid="vista-previa-tarjeta">
                    <TarjetaNoticia noticia={{
                      id: String(id ?? 'nueva'), slug: form.slug || 'vista-previa', categoria: 'Noticias',
                      titulo: form.titulo.trim() || 'Título de la noticia', extracto: form.extracto ?? '', contenido: form.contenido,
                      imagen: form.imagenUrl || undefined, fecha: form.fecha ? `${form.fecha}T12:00:00` : ahora.toISOString(),
                      encuadre,
                    }} />
                  </div>
                </Panel>
              </>
            )}

            {pestana !== 'web' && (
              <Panel titulo={`Así sale en ${NOMBRE_DE_LA_RED[pestana]}`}>
                {!marcada(pestana) ? (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>No se publica aquí.</Typography>
                ) : pestana === 'ig' ? (
                  <VistaInstagram
                    usuario={cuentaIg?.usuario ?? null}
                    imagen={imagenParaRedes(form)}
                    proporcion={PROPORCION_DEL_RECORTE[form.igRecorte]}
                    encuadre={form.igImagenUrl ? { x: 50, y: 50 } : encuadre}
                    pie={pieDeLaFicha(form)}
                  />
                ) : (
                  <VistaX usuario={cuentaX?.usuario ?? null} texto={postDeLaFicha(form, slug)} imagen={form.xConImagen ? imagenParaRedes(form) || null : null} />
                )}
              </Panel>
            )}
          </Stack>
        </Box>
      </Box>

      <DialogoConfirmacion
        abierto={confirmando !== null}
        titulo={confirmacion.titulo}
        mensaje={confirmacion.mensaje}
        textoConfirmar={confirmacion.confirmar}
        onConfirmar={() => {
          if (confirmando === 'ig' || confirmando === 'x') void mandarDesdeLaPestana(confirmando)
          else if (confirmando) void guardar(confirmando)
        }}
        onCancelar={() => setConfirmando(null)}
      />
      <DialogoConfirmacion
        abierto={plantillaPorConfirmar !== null}
        titulo={`¿Usar la plantilla «${plantillaPorConfirmar?.plantilla.nombre ?? ''}»?`}
        mensaje={plantillaPorConfirmar ? LO_QUE_SE_SUSTITUYE[plantillaPorConfirmar.pestana] : ''}
        textoConfirmar="Usar la plantilla"
        onConfirmar={() => { if (plantillaPorConfirmar) usarPlantilla(plantillaPorConfirmar.plantilla, plantillaPorConfirmar.pestana) }}
        onCancelar={() => setPlantillaPorConfirmar(null)}
      />
      {conectando === 'ig' && cuentaIg && (
        <VentanaConectarInstagram
          cuenta={cuentaIg}
          onHecho={(estado) => { queryClient.setQueryData(CLAVE_INSTAGRAM, estado); setConectando(null) }}
          onCerrar={() => setConectando(null)}
        />
      )}
      {conectando === 'x' && cuentaX && (
        <VentanaConectarX
          cuenta={cuentaX}
          onHecho={(estado) => { queryClient.setQueryData(CLAVE_X, estado); setConectando(null) }}
          onCerrar={() => setConectando(null)}
        />
      )}
      <AvisoCambiosSinGuardar bloqueo={bloqueo} deQue="esta noticia" borrador={borrador} />
      <Box sx={{ height: 24 }} />
    </>
  )
}

const LO_QUE_SE_SUSTITUYE: Record<PestanaDePlantilla, string> = {
  web: 'El título, el extracto y el texto de la noticia se cambian por los de la plantilla, y se marcan las redes que lleva. Lo de Instagram y X no se toca.',
  ig: 'El texto y los hashtags de Instagram se cambian por los de la plantilla. Lo demás no se toca.',
  x: 'El texto y los hashtags de X se cambian por los de la plantilla. Lo demás no se toca.',
}

/** Debajo del editor, mientras quede algún hueco. */
function AvisoDeHuecos({ texto }: { texto: string }) {
  const { superficies } = useTemaCms()
  return (
    <Typography variant="body2" role="status" sx={{ mt: -1.5, color: superficies.avisoTexto, fontWeight: 600 }}>
      {texto} Sin rellenar, no se puede publicar.
    </Typography>
  )
}

function vacia(conectadas: Record<Red, boolean>): Formulario {
  return {
    titulo: '', contenido: '', extracto: '', imagenUrl: '', encuadreX: null, encuadreY: null, visible: false, fecha: hoy(), slug: '',
    ...borradoresNuevos(conectadas),
  }
}

/** Qué pregunta la ventana de confirmar, según lo que se vaya a hacer. */
function dialogoDe(que: Accion | Red | null, { redes, sucio, cuentaIg, cuentaX, otraVez }: {
  redes: Red[]; sucio: boolean; cuentaIg: EstadoInstagram | undefined; cuentaX: EstadoX | undefined; otraVez: (r: Red) => boolean
}) {
  if (que === 'ig' || que === 'x') {
    const nombre = NOMBRE_DE_LA_RED[que]
    const usuario = (que === 'ig' ? cuentaIg : cuentaX)?.usuario
    return {
      titulo: otraVez(que) ? `¿Mandarla otra vez a ${nombre}?` : `¿Publicar en ${nombre}?`,
      mensaje: [
        `Saldrá en @${usuario} al momento.`,
        otraVez(que) ? 'La de antes se queda: saldrá una publicación nueva.' : '',
        sucio ? 'Antes se guardan los cambios de la noticia, que ya se ven en la web.' : '',
      ].filter(Boolean).join(' '),
      confirmar: `Publicar en ${nombre}`,
    }
  }
  const nombres = redes.map((r) => NOMBRE_DE_LA_RED[r]).join(' y ')
  return {
    titulo: { publicar: '¿Publicar la noticia?', guardar: '¿Guardar los cambios?', despublicar: '¿Pasar la noticia a borrador?', borrador: '' }[que ?? 'borrador'],
    mensaje: {
      publicar: redes.length ? `Se verá en la web al momento y se mandará a ${nombres}.` : 'Se verá en la web al momento.',
      guardar: 'La noticia está publicada: los cambios se verán en la web al momento.',
      despublicar: 'Dejará de verse en la web y en la portada. Lo que ya está en las redes se queda: eso se borra allí.',
      borrador: '',
    }[que ?? 'borrador'],
    confirmar: { publicar: textoDePublicar(redes), guardar: 'Guardar cambios', despublicar: 'Pasar a borrador', borrador: '' }[que ?? 'borrador'],
  }
}

const PESTANAS: { clave: Pestana; nombre: string }[] = [
  { clave: 'web', nombre: 'Noticia (web)' },
  { clave: 'ig', nombre: 'Instagram' },
  { clave: 'x', nombre: 'X' },
]

/**
 * Las tres pestañas, cada una con su casilla al lado (no dentro: un control
 * dentro de otro no se puede pulsar con el teclado). La de la web va siempre
 * marcada. Una red desmarcada sale tachada.
 */
function BarraDePestanas({ pestana, onElegir, marcadas, onMarcar }: {
  pestana: Pestana
  onElegir: (p: Pestana) => void
  marcadas: Record<Red, boolean>
  onMarcar: (red: Red, valor: boolean) => void
}) {
  const botones = useRef<Record<string, HTMLButtonElement | null>>({})
  const moverCon = (e: KeyboardEvent, actual: number) => {
    const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!paso) return
    e.preventDefault()
    const siguiente = PESTANAS[(actual + paso + PESTANAS.length) % PESTANAS.length].clave
    onElegir(siguiente)
    botones.current[siguiente]?.focus()
  }

  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.5, px: 1.5, pt: 1, borderBottom: 1, borderColor: 'divider', flexWrap: 'wrap' }}>
      <Box role="tablist" aria-label="Dónde se publica la noticia" sx={{ display: 'contents' }}>
        {PESTANAS.map(({ clave, nombre }, i) => {
          const activa = pestana === clave
          const marcada = clave === 'web' || marcadas[clave]
          return (
            <Box key={clave} sx={{ display: 'flex', alignItems: 'center', gap: 0.25, pl: 0.5, pr: 1, mb: '-1px', borderBottom: 2, borderColor: activa ? 'secondary.main' : 'transparent' }}>
              <Checkbox
                size="small"
                checked={marcada}
                disabled={clave === 'web'}
                onChange={(e) => { if (clave !== 'web') onMarcar(clave, e.target.checked) }}
                slotProps={{ input: { 'aria-label': clave === 'web' ? 'La web va siempre' : `Publicar en ${nombre}` } }}
              />
              <Box
                component="button"
                type="button"
                role="tab"
                id={`pestana-${clave}`}
                aria-selected={activa}
                aria-controls={`panel-${clave}`}
                tabIndex={activa ? 0 : -1}
                ref={(el: HTMLButtonElement | null) => { botones.current[clave] = el }}
                onClick={() => onElegir(clave)}
                onKeyDown={(e: KeyboardEvent) => moverCon(e, i)}
                sx={{
                  font: 'inherit', fontSize: 15, fontWeight: 600, py: 1.5, px: 0.25, background: 'none', border: 0, cursor: 'pointer',
                  color: activa ? 'text.primary' : 'text.secondary', textDecoration: marcada ? 'none' : 'line-through',
                }}
              >
                {nombre}
              </Box>
            </Box>
          )
        })}
      </Box>
      <Typography variant="caption" sx={{ ml: 'auto', alignSelf: 'center', color: 'text.secondary', pb: 0.5 }}>Solo se manda lo marcado</Typography>
    </Box>
  )
}

function RedApagada({ red, onEncender }: { red: Red; onEncender: () => void }) {
  const nombre = NOMBRE_DE_LA_RED[red]
  return (
    <Box sx={{ minHeight: 300, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1.5, textAlign: 'center' }}>
      <Typography sx={{ fontSize: 18, fontWeight: 600 }}>No se publica en {nombre}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', maxWidth: 420 }}>
        Esta noticia solo sale donde esté marcado. Lo que hayas preparado aquí se guarda por si lo marcas luego.
      </Typography>
      <Button variant="outlined" onClick={onEncender}>Publicar también en {nombre}</Button>
    </Box>
  )
}

interface FilaDeDestino {
  red: Red
  cuenta: string | null
  marcada: boolean
  mandada: string | null
  enviando: boolean
  fallo: boolean
}

const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

/** La lista de arriba a la derecha: adónde va y, mientras se publica, por dónde va. */
function DondeSePublica({ publicada, filas }: { publicada: boolean; filas: FilaDeDestino[] }) {
  const { superficies } = useTemaCms()
  const estado = (f: FilaDeDestino): { texto: string; fuerte: boolean } => {
    if (f.enviando) return { texto: 'Mandando…', fuerte: true }
    if (f.fallo) return { texto: 'No ha llegado', fuerte: true }
    if (f.mandada) return { texto: `Mandada el ${fechaCorta(f.mandada)}`, fuerte: false }
    if (!f.marcada) return { texto: 'No', fuerte: false }
    return { texto: publicada ? 'Sin mandar' : 'Sí', fuerte: true }
  }
  return (
    <Stack spacing={1} sx={{ fontSize: 14 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
        <span>Web</span><Box component="span" sx={{ color: 'secondary.main', fontWeight: 600 }}>{publicada ? 'Publicada' : 'Sí'}</Box>
      </Box>
      {filas.map((f) => {
        const { texto, fuerte } = estado(f)
        return (
          <Box key={f.red} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
            <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {NOMBRE_DE_LA_RED[f.red]}{f.cuenta ? ` · @${f.cuenta}` : ''}
            </Box>
            <Box component="span" sx={{ whiteSpace: 'nowrap', fontWeight: fuerte ? 600 : undefined, color: f.fallo ? superficies.avisoTexto : fuerte ? 'secondary.main' : 'text.secondary' }}>
              {texto}
            </Box>
          </Box>
        )
      })}
    </Stack>
  )
}

function Panel({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Paper component="section" sx={{ p: 2.25 }}>
      <Typography component="h2" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'text.secondary', mb: 1.5 }}>{titulo}</Typography>
      {children}
    </Paper>
  )
}

function ContadorExtracto({ largo }: { largo: number }) {
  const { superficies } = useTemaCms()
  const cerca = largo > EXTRACTO_MAXIMO - 20
  return (
    <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
      <span>Lo que se lee en la portada y en el archivo.</span>
      <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: cerca ? superficies.avisoTexto : undefined, fontWeight: cerca ? 600 : undefined }}>
        {largo} / {EXTRACTO_MAXIMO}
      </Box>
    </Box>
  )
}

/**
 * La dirección pública de la noticia. En una nueva se puede escribir (o dejar
 * que salga del título); una vez guardada queda fija, porque cambiarla rompe
 * los enlaces que ya se hayan compartido.
 */
function Direccion({ nueva, slug, automatica, onCambio }: { nueva: boolean; slug: string; automatica: string; onCambio: (slug: string) => void }) {
  if (!nueva) {
    return (
      <>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', p: 1.25, borderRadius: 1, backgroundColor: 'action.hover', fontFamily: 'monospace', fontSize: 12.5, overflowWrap: 'anywhere', '& svg': { fontSize: 16, color: 'text.secondary', flexShrink: 0 } }}>
          <LockOutlinedIcon aria-hidden="true" />/noticias/{slug}
        </Box>
        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
          Fija: cambiarla rompería los enlaces que ya se hayan compartido.
        </Typography>
      </>
    )
  }
  return (
    <TextField
      label="Dirección (opcional)"
      size="small"
      value={slug}
      // Solo lo que admite el servidor: minúsculas, números y guiones.
      onChange={(e) => onCambio(e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''))}
      placeholder={automatica || 'se crea con el título'}
      helperText={`Vacía, se crea con el título${automatica ? `: /noticias/${automatica}` : ''}. Queda fija al guardar.`}
      slotProps={{ inputLabel: { shrink: true } }}
      fullWidth
    />
  )
}
