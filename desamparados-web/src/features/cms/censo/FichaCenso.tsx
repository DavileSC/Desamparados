import { useEffect, useId, useState, type ReactNode } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, CircularProgress, Paper, Tab, Tabs, Typography } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { Link } from 'react-router-dom'
import { MOTIVOS_BAJA, MOTIVOS_REBOTE, fichaDeHermano, quitarRebote, type DocumentoGuardado, type FichaDeLaCuenta, type FichaDelCenso } from '../../../lib/api/hermanos'
import { PARENTESCOS } from '../../../lib/api/auth'
import { useModulos } from '../../../hooks/useModulos'
import { ESTADO_RECIBO } from '../../areaHermano/recibos/etiquetas'
import { ETIQUETA_TIPO } from '../ropero'
import Pildora from '../listados/Pildora'
import { SITUACION, iniciales, situacionDe } from './situacion'
import { ESTADO_CIVIL, SEXO } from '../../areaHermano/perfil/etiquetas'
import BajaYReactivacion from './BajaYReactivacion'
import { FotoDelHermano, PartidaDeBautismo } from './DocumentosDelCenso'
import { APARTADOS, type Apartado } from './apartados'
import { BOTON_DE_FICHA, PESTANAS } from './estilos'

interface Props {
  id: number
  puedeGestionar: boolean
  /** La consulta del listado: «Editar ficha» la lleva para volver aquí mismo. */
  volver: string
  enlace: (id: number) => string
  /** En el móvil la ficha tapa la lista: esto la cierra. */
  onCerrar: () => void
  /** Con la lista al lado: pestañas y scroll dentro. Sin ella (móvil), desplegables. */
  escritorio: boolean
  /** El alto que hay para la ficha, o `null` si manda el scroll de la página. */
  alto: number | null
  /** El apartado abierto lo guarda la pantalla: al pasar a otro hermano se sigue en el mismo. `null`, todos plegados (móvil). */
  apartado: Apartado | null
  onApartado: (apartado: Apartado | null) => void
  /** Se dio de baja o se reactivó: la lista del censo (y los contadores del menú) tienen que recargarse. */
  onCambioDeEstado?: () => Promise<void> | void
}

/** Día de Madrid, como lo razona el servidor: un alta a las 00:30 no sale el día anterior. */
const dia = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })

const edad = (nacimiento: string) => {
  const hoy = new Date()
  const n = new Date(nacimiento)
  let anios = hoy.getFullYear() - n.getFullYear()
  if (hoy.getMonth() < n.getMonth() || (hoy.getMonth() === n.getMonth() && hoy.getDate() < n.getDate())) anios -= 1
  return anios
}

const PARENTESCO = Object.fromEntries(PARENTESCOS.map((p) => [p.value, p.label])) as Record<string, string>

/** Qué es la otra ficha para esta cuenta: «Titular de la cuenta», «Sobrino o sobrina»... Nunca «hijo» por defecto. */
const papelEnLaCuenta = (f: FichaDeLaCuenta) =>
  f.esTitular ? 'Titular de la cuenta' : f.parentesco ? PARENTESCO[f.parentesco] : 'En la misma cuenta'

/**
 * La ficha de un hermano, de solo lectura, al lado de la lista del censo: la
 * cabecera (foto, partida, baja y editar) siempre a la vista, y los datos en
 * cuatro apartados.
 * Para cambiar datos, «Editar ficha» lleva a la pantalla de edición. La baja y
 * la reactivación (piden fecha y confirmación) están aquí, a la vista.
 */
export default function FichaCenso({ id, puedeGestionar, volver, enlace, onCerrar, escritorio, alto, apartado, onApartado, onCambioDeEstado }: Props) {
  const [ficha, setFicha] = useState<FichaDelCenso | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [quitando, setQuitando] = useState(false)
  const [errorRebote, setErrorRebote] = useState<string | null>(null)
  const [avisoDeEstado, setAvisoDeEstado] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null)
  const { activo } = useModulos()
  const base = useId()

  useEffect(() => {
    // Pasar rápido por la lista lanza varias cargas: solo escribe la última.
    // La pantalla la monta con `key={id}`: cada ficha empieza vacía, sin arrastrar la anterior.
    let vigente = true
    fichaDeHermano(id)
      .then((f) => { if (vigente) setFicha(f) })
      .catch(() => { if (vigente) setError('No se ha podido cargar la ficha del hermano.') })
    return () => { vigente = false }
  }, [id])

  const cerrar = (
    <Button size="small" startIcon={<ArrowBackIcon />} onClick={onCerrar} sx={{ ...BOTON_DE_FICHA, display: escritorio ? 'none' : 'inline-flex', mb: 1.5 }}>
      Volver a la lista
    </Button>
  )

  if (error) return <Paper sx={{ p: 3 }}>{cerrar}<Alert severity="error">{error}</Alert></Paper>
  if (!ficha) return <Paper sx={{ p: 3, display: 'grid', placeItems: 'center', minHeight: 240 }}><CircularProgress aria-label="Cargando la ficha" /></Paper>

  const volverAEscribirle = async () => {
    setQuitando(true)
    setErrorRebote(null)
    try {
      await quitarRebote(ficha.id)
      setFicha((actual) => (actual ? { ...actual, correoRebota: null } : actual))
    } catch (e) {
      setErrorRebote(e instanceof Error ? e.message : 'No se ha podido quitar la marca.')
    } finally {
      setQuitando(false)
    }
  }

  /** Tras la baja o la reactivación se vuelve a leer la ficha y se recarga el censo; el mensaje es el del servidor. */
  const alCambiarDeEstado = async (mensaje: string) => {
    setFicha(await fichaDeHermano(ficha.id))
    await onCambioDeEstado?.()
    setAvisoDeEstado({ tipo: 'success', texto: mensaje })
  }

  const situacion = situacionDe(ficha)
  const correo = ficha.email ?? ficha.user?.email ?? null
  const telefono = ficha.telefono ?? ficha.user?.telefono ?? null
  const poblacion = [ficha.codigoPostal, ficha.poblacion].filter(Boolean).join(' ')
  const provincia = [ficha.provincia, ficha.comunidadAutonoma, ficha.pais].filter(Boolean).join(' · ')
  const bautismo = [ficha.fechaBautismo ? dia(ficha.fechaBautismo) : null, ficha.lugarBautismo].filter(Boolean).join(' · ')
  const personal = [ficha.sexo ? SEXO[ficha.sexo] : null, ficha.estadoCivil ? ESTADO_CIVIL[ficha.estadoCivil] : null].filter(Boolean).join(' · ')
  const familia = ficha.user?.hermanos ?? []
  const recibo = ficha.recibos?.[0]
  const papeleta = ficha.papeletas?.[0]
  const prendas = ficha.prendas ?? []

  const nombre = `${ficha.nombre} ${ficha.apellidos}`

  const contenidos: Record<Apartado, ReactNode> = {
    personales: (
      <Datos escritorio={escritorio} campos={[
        ['DNI', ficha.dni],
        ['Fecha de nacimiento', `${dia(ficha.fechaNacimiento)} · ${edad(ficha.fechaNacimiento)} años`],
        ['Sexo y estado civil', personal],
        ['Bautismo', bautismo],
        ['Parroquia de bautismo', ficha.parroquiaBautismo],
        ['Publicar sus fotos', ficha.autorizaImagen ? 'Autorizado' : 'No autorizado'],
      ]} />
    ),
    contacto: (
      <Datos escritorio={escritorio} campos={[
        ['Teléfono', [telefono, ficha.telefonoFijo].filter(Boolean).join(' · ')],
        ['Correo', correo],
        ['Dirección', ficha.direccion],
        ['Población', poblacion],
        ['Provincia, comunidad y país', provincia],
        ['Boletín de noticias', ficha.boletin ? 'Sí' : 'No'],
      ]} />
    ),
    familia: familia.length > 0 ? (
      <>
        <Typography component="h3" sx={{ ...ETIQUETA, mb: 1.25 }}>{ficha.esTitular ? 'A su cargo' : 'En la misma cuenta'}</Typography>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          {familia.map((f) => (
            <Box
              key={f.id}
              component={Link}
              to={{ search: enlace(f.id) }}
              preventScrollReset
              sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, minHeight: 48, py: 1, pl: 1.25, pr: 1.75, borderRadius: 1, backgroundColor: 'action.hover', color: 'inherit', textDecoration: 'none', '&:hover': { backgroundColor: 'action.selected' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: 2 } }}
            >
              <Box aria-hidden="true" sx={{ display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: '50%', backgroundColor: 'action.selected', fontSize: 12, fontWeight: 600 }}>
                {iniciales(f.apellidos, f.nombre)}
              </Box>
              <span>
                <Box component="span" sx={{ display: 'block', fontSize: 14 }}>{f.apellidos}, {f.nombre}</Box>
                <Box component="span" sx={{ display: 'block', fontSize: 12.5, color: 'text.secondary' }}>
                  {[papelEnLaCuenta(f), `${edad(f.fechaNacimiento)} años`, f.numeroHermano ? `n.º ${f.numeroHermano}` : SITUACION[situacionDe(f)].texto.toLowerCase()].join(' · ')}
                </Box>
              </span>
            </Box>
          ))}
        </Box>
      </>
    ) : (
      <Typography sx={{ fontSize: 14.5, color: 'text.secondary' }}>
        {ficha.enCensoImportado ? 'Está en el censo importado, sin cuenta: aún no se sabe de qué familia es.' : 'No hay nadie más en su cuenta.'}
      </Typography>
    ),
    procesion: (
      <Datos escritorio={escritorio} campos={[
        ['Túnica', ficha.tieneTunicaPropia ? 'Propia' : ficha.numeroTunica ?? null],
        ['Altura al hombro', ficha.alturaHombro ? `${ficha.alturaHombro} cm` : null],
        ['Puesto habitual', ficha.puesto],
        ...(activo('procesion') ? [
          ['Papeleta de sitio', papeleta ? [papeleta.year, papeleta.puesto, papeleta.tramo].filter(Boolean).join(' · ') : 'Ninguna'],
          ['Del ropero', prendas.length > 0
            ? prendas.map((p) => `${ETIQUETA_TIPO[p.tipo] ?? p.tipo} ${p.numero}${p.talla ? ` (${p.talla})` : ''}`).join(', ')
            : 'Nada prestado'],
        ] as Campo[] : []),
        ['Último recibo', recibo ? `${recibo.concepto} · ${ESTADO_RECIBO[recibo.estado]?.texto ?? recibo.estado}` : 'Ninguno'],
      ]} />
    ),
  }

  // Arriba de los datos y fuera de las pestañas: hay que verlo se mire el apartado que se mire.
  const rebote = ficha.correoRebota && (
    <Alert
      severity="warning"
      sx={{ mb: 2.5 }}
      action={puedeGestionar && (
        <Button color="inherit" size="small" disabled={quitando} onClick={() => void volverAEscribirle()}>
          {quitando ? 'Quitando…' : 'Volver a escribirle'}
        </Button>
      )}
    >
      A {correo} no le llegan nuestros correos desde el {dia(ficha.correoRebota.desde)}: {MOTIVOS_REBOTE[ficha.correoRebota.motivo]}.
      {ficha.correoRebota.motivo !== 'SPAM' && ' Pide al hermano uno que funcione y corrígelo en la ficha.'}
      {errorRebote && <Box component="span" sx={{ display: 'block', mt: 0.5, fontWeight: 600 }}>{errorRebote}</Box>}
    </Alert>
  )

  const documentos = {
    ficha,
    puedeSubir: puedeGestionar,
    // Sobre la ficha de ahora: mientras subía pudo cambiar otra cosa.
    onGuardado: (cambio: DocumentoGuardado, texto: string) => {
      setFicha((actual) => (actual ? { ...actual, ...cambio } : actual))
      setAvisoDeEstado({ tipo: 'success', texto })
    },
    onError: (texto: string) => setAvisoDeEstado({ tipo: 'error', texto }),
  }

  const elegido = apartado ?? 'personales'

  return (
    <Paper
      component="section"
      aria-labelledby="ficha-censo-titulo"
      sx={{
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        // En una ventana baja la ficha se queda pegada arriba: sin tope, su final no se vería hasta acabar la lista.
        ...(escritorio && (alto === null ? { maxHeight: 'max(360px, calc(100vh - 32px))' } : { height: alto })),
      }}
    >
      <Box sx={{ p: { xs: 2, md: 2.5 }, pb: { md: 1.5 }, flexShrink: 0 }}>
        {cerrar}
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
          <FotoDelHermano {...documentos} />
          <Box sx={{ flex: '1 1 0', minWidth: 180, display: 'grid', gap: 0.75 }}>
            <Typography id="ficha-censo-titulo" component="h2" sx={{ fontSize: 21, fontWeight: 600, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
              {ficha.apellidos}, {ficha.nombre}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 1.25, rowGap: 0.5, flexWrap: 'wrap', fontSize: 13.5, color: 'text.secondary' }}>
              <Pildora {...SITUACION[situacion]} />
              <span>
                {ficha.numeroHermano
                  ? <>Hermano n.º <Box component="strong" sx={{ color: 'text.primary', fontVariantNumeric: 'tabular-nums' }}>{ficha.numeroHermano}</Box></>
                  : 'Sin número'}
              </span>
              <span>{situacion === 'baja' && ficha.fechaBaja ? `De baja desde el ${dia(ficha.fechaBaja)}${ficha.motivoBaja ? ` · ${MOTIVOS_BAJA[ficha.motivoBaja]}` : ''}` : situacion === 'pendiente' ? `Pidió el alta el ${dia(ficha.fechaAlta)}` : `Alta el ${dia(ficha.fechaAlta)}`}</span>
            </Box>
            {escritorio && <PartidaDeBautismo {...documentos} />}
          </Box>
          {!escritorio && <Box sx={{ flexBasis: '100%' }}><PartidaDeBautismo {...documentos} /></Box>}
          {puedeGestionar && (
            // En el móvil, a todo el ancho; al lado de la lista, apilados: en fila dejaban el nombre sin sitio.
            <Box sx={{ display: 'flex', flexDirection: { xs: 'row', md: 'column-reverse' }, gap: 1, flexBasis: { xs: '100%', sm: 'auto' }, flexShrink: 0, '& .MuiButton-root': { ...BOTON_DE_FICHA, flex: { xs: '1 1 0', md: '0 0 auto' } } }}>
              <BajaYReactivacion
                ficha={ficha}
                onHecho={alCambiarDeEstado}
                onError={(texto) => setAvisoDeEstado({ tipo: 'error', texto })}
              />
              <Button
                variant="contained"
                startIcon={<EditOutlinedIcon />}
                component={Link}
                to={`/cms/hermanos/${ficha.id}/editar`}
                state={{ volver }}
                aria-label={`Editar ${nombre}`}
              >
                Editar ficha
              </Button>
            </Box>
          )}
        </Box>
        {avisoDeEstado && <Alert severity={avisoDeEstado.tipo} sx={{ mt: 1.5 }} onClose={() => setAvisoDeEstado(null)}>{avisoDeEstado.texto}</Alert>}
      </Box>

      {escritorio ? (
        <>
          <Tabs value={elegido} onChange={(_, valor: Apartado) => onApartado(valor)} selectionFollowsFocus aria-label="Apartados de la ficha" sx={{ ...PESTANAS, flexShrink: 0, px: 1, borderBottom: 1, borderColor: 'divider' }}>
            {APARTADOS.map((a) => <Tab key={a.clave} value={a.clave} label={a.titulo} id={`${base}-${a.clave}`} aria-controls={`${base}-panel`} />)}
          </Tabs>
          {/* `key`: cada apartado empieza por arriba, no donde se dejó el anterior. */}
          <Box
            key={elegido} role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${elegido}`} tabIndex={0}
            sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', p: 2.5, '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: -2 } }}
          >
            {rebote}
            {contenidos[elegido]}
          </Box>
        </>
      ) : (
        <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
          {rebote && <Box sx={{ p: 2, pb: 0 }}>{rebote}</Box>}
          {APARTADOS.map((a) => (
            <Accordion
              key={a.clave} expanded={apartado === a.clave} onChange={(_, abierto) => onApartado(abierto ? a.clave : null)}
              disableGutters elevation={0} square sx={{ border: 0, borderBottom: 1, borderColor: 'divider', '&::before': { display: 'none' } }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />} id={`${base}-${a.clave}`} aria-controls={`${base}-${a.clave}-panel`} sx={{ minHeight: 52, px: 2, fontSize: 16, fontWeight: 600 }}>
                {a.titulo}
              </AccordionSummary>
              <AccordionDetails sx={{ px: 2, pb: 2.5 }}>{contenidos[a.clave]}</AccordionDetails>
            </Accordion>
          ))}
        </Box>
      )}
    </Paper>
  )
}

type Campo = [etiqueta: string, valor: string | null]

const ETIQUETA = { m: 0, fontSize: 13, color: 'text.secondary' } as const

/** Los datos de un apartado. Lo que falta se dice, para que se vea qué queda por completar. */
function Datos({ campos, escritorio }: { campos: Campo[]; escritorio: boolean }) {
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: escritorio ? 'repeat(auto-fill, minmax(170px, 1fr))' : 'repeat(2, minmax(0, 1fr))', gap: '16px 20px' }}>
      {campos.map(([etiqueta, valor]) => (
        <Box key={etiqueta} sx={{ minWidth: 0 }}>
          <Box component="dt" sx={ETIQUETA}>{etiqueta}</Box>
          <Box component="dd" sx={{ m: 0, mt: 0.25, fontSize: 15, overflowWrap: 'anywhere', color: valor ? 'text.primary' : 'text.secondary' }}>{valor || 'Sin indicar'}</Box>
        </Box>
      ))}
    </Box>
  )
}
