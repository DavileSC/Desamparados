import type { ReactNode } from 'react'
import { useState } from 'react'
import { Alert, Box, ButtonBase, Link, Skeleton, Stack, Typography } from '@mui/material'
import { Helmet } from 'react-helmet-async'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import CabeceraSeccion from './CabeceraSeccion'
import { useAuthStore } from '../altas/auth/store'
import { site } from '../../config/site'
import { CLAVE_ESTADISTICAS, URL_DEL_INFORME, resumenDeVisitas, type PeriodoDeVisitas, type ResumenDeVisitas } from '../../lib/api/estadisticas'
import { GRAFICAS_CMS, SUPERFICIES_CMS } from '../../theme/cms'
import {
  cuandoEnPalabras, deCadaDiez, fraseDeApoyo, fraseDeOrigenes, fraseGrande, miles, nombreDelMes,
} from './estadisticasDeVisitasTextos'

const PERIODOS: { clave: PeriodoDeVisitas; etiqueta: string }[] = [
  { clave: 'semana', etiqueta: 'Esta semana' },
  { clave: 'mes', etiqueta: 'Este mes' },
  { clave: 'anio', etiqueta: 'Este año' },
]

const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

const cuando = (iso: string) => {
  const fecha = new Date(iso)
  const hoy = new Date()
  const hora = fecha.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  return fecha.toDateString() === hoy.toDateString()
    ? `hoy a las ${hora}`
    : `el ${fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })} a las ${hora}`
}

const dia = (fecha: string) => new Date(`${fecha}T00:00:00Z`).getUTCDay()

/** Una tarjeta de la pantalla: el papel del CMS, igual en claro y en oscuro. */
function Tarjeta({ children, sx, ...resto }: { children: ReactNode; sx?: object; component?: 'section'; 'aria-labelledby'?: string }) {
  return (
    <Box
      {...resto}
      sx={{ bgcolor: SUPERFICIES_CMS.card, border: `1px solid ${SUPERFICIES_CMS.hairline}`, borderRadius: 3, p: { xs: 2.5, md: 3.5 }, display: 'flex', flexDirection: 'column', gap: 2, ...sx }}
    >
      {children}
    </Box>
  )
}

/** Una barra con su cifra: la lista de «Lo más visto» y la de «De dónde llegan». */
function BarraConNombre({ nombre, cifra, parte, color }: { nombre: string; cifra: string; parte: number; color: string }) {
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1.5, fontSize: 16 }}>
        <span>{nombre}</span>
        <Box component="span" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{cifra}</Box>
      </Stack>
      <Box aria-hidden="true" sx={{ mt: 0.5, height: 8, borderRadius: 99, bgcolor: SUPERFICIES_CMS.filete, overflow: 'hidden' }}>
        <Box sx={{ width: `${Math.max(parte * 100, 1.5)}%`, height: '100%', bgcolor: color }} />
      </Box>
    </Box>
  )
}

/** Una columna de una gráfica: su altura es la parte del máximo sobre `techo` píxeles; sin gente, una raya. */
function Columna({ alto, resaltada, maximo, techo, ancho }: { alto: number; resaltada: boolean; maximo: number; techo: number; ancho?: number }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: '100%', maxWidth: ancho, height: Math.max(Math.round((alto / maximo) * techo), 2), borderRadius: '6px 6px 0 0',
        bgcolor: GRAFICAS_CMS.acento, opacity: resaltada ? 1 : 0.4,
      }}
    />
  )
}

function PersonasCadaDia({ r }: { r: ResumenDeVisitas }) {
  const maximo = Math.max(...r.dias.map((d) => d.personas), 1)
  const fuerte = r.diaConMas?.fecha
  const esSemana = r.periodo === 'semana'
  const resumen = r.dias.map((d) => `${esSemana ? DIAS_LARGOS[dia(d.fecha)] : Number(d.fecha.slice(8))} ${d.personas}`).join(', ')
  return (
    <Tarjeta component="section" aria-labelledby="visitas-dias">
      <Typography id="visitas-dias" variant="h3" component="h2" sx={{ fontSize: 19, fontWeight: 600 }}>Personas cada día</Typography>
      <Box
        role="img"
        aria-label={`Personas cada día ${esSemana ? 'de la semana' : 'del mes'}: ${resumen}`}
        sx={{ display: 'grid', gridTemplateColumns: `repeat(${r.dias.length}, minmax(0, 1fr))`, gap: { xs: 0.75, md: esSemana ? 2 : 0.75 }, alignItems: 'end', height: 220 }}
      >
        {r.dias.map((d) => {
          const esFuerte = d.fecha === fuerte
          return (
            <Box key={d.fecha} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 0.75, height: '100%', minWidth: 0 }}>
              {/* En un mes entero solo se rotula el día fuerte: 31 cifras no caben. */}
              <Box component="span" sx={{ fontSize: 15, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: esFuerte ? GRAFICAS_CMS.acento : SUPERFICIES_CMS.texto2, visibility: esSemana || esFuerte ? 'visible' : 'hidden' }}>
                {d.personas}
              </Box>
              <Box sx={{ width: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                <Columna alto={d.personas} maximo={maximo} techo={150} resaltada={esFuerte} ancho={72} />
              </Box>
              <Box component="span" aria-hidden="true" sx={{ fontSize: esSemana ? 14 : 12, color: SUPERFICIES_CMS.texto2 }}>
                {esSemana ? DIAS_CORTOS[dia(d.fecha)] : Number(d.fecha.slice(8))}
              </Box>
            </Box>
          )
        })}
      </Box>
    </Tarjeta>
  )
}

/** Este año: doce meses con el nombre del acto de la Agenda encima de los que tuvieron más gente que la media. */
function PersonasCadaMes({ r }: { r: ResumenDeVisitas }) {
  const maximo = Math.max(...r.meses.map((m) => m.personas), 1)
  return (
    <Tarjeta component="section" aria-labelledby="visitas-meses">
      <Typography id="visitas-meses" variant="h3" component="h2" sx={{ fontSize: 19, fontWeight: 600 }}>Personas cada mes</Typography>
      {/* En el móvil la gráfica conserva su anchura y se desliza: doce rótulos no caben en 390 px. */}
      <Box sx={{ overflowX: 'auto', pb: 0.5 }}>
        <Box sx={{ minWidth: 640 }}>
          <Box
            role="img"
            aria-label={`Personas cada mes de ${r.anio}: ${r.meses.map((m) => `${nombreDelMes(m.mes)} ${m.personas}${m.hito ? ` (${m.hito})` : ''}`).join(', ')}`}
            sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.25, alignItems: 'end', height: 300, borderBottom: `1px solid ${SUPERFICIES_CMS.hairline}` }}
          >
            {r.meses.map((m) => (
              <Box key={m.mes} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 0.75, height: '100%', minWidth: 0 }}>
                {m.hito && <Box component="span" sx={{ fontSize: 13, fontWeight: 600, color: GRAFICAS_CMS.acento, textAlign: 'center', lineHeight: 1.2 }}>{m.hito}</Box>}
                <Box component="span" sx={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: SUPERFICIES_CMS.texto2 }}>{miles(m.personas)}</Box>
                <Box sx={{ width: '100%', height: 200, display: 'flex', alignItems: 'flex-end' }}>
                  <Columna alto={m.personas} maximo={maximo} techo={200} resaltada={m.hito !== null} />
                </Box>
              </Box>
            ))}
          </Box>
          <Box aria-hidden="true" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.25, mt: 0.75 }}>
            {MESES_CORTOS.map((mes) => <Box key={mes} component="span" sx={{ fontSize: 14, color: SUPERFICIES_CMS.texto2, textAlign: 'center' }}>{mes}</Box>)}
          </Box>
        </Box>
      </Box>
      <Typography variant="body2" sx={{ color: SUPERFICIES_CMS.tenue }}>
        Los nombres en granate son de la agenda de la web: así se ve qué trajo a la gente cada mes.
      </Typography>
    </Tarjeta>
  )
}

function Ficha({ titulo, grande, pie, barra }: { titulo: string; grande: string; pie: string; barra?: number }) {
  return (
    <Tarjeta sx={{ p: { xs: 2.5, md: '20px 24px' }, gap: 1 }}>
      <Typography sx={{ fontSize: 15, color: SUPERFICIES_CMS.tenue }}>{titulo}</Typography>
      <Typography component="p" sx={{ fontSize: 34, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{grande}</Typography>
      {barra !== undefined && (
        <Box aria-hidden="true" sx={{ height: 10, borderRadius: 99, bgcolor: SUPERFICIES_CMS.filete, overflow: 'hidden' }}>
          <Box sx={{ width: `${Math.round(barra * 100)}%`, height: '100%', bgcolor: GRAFICAS_CMS.acento }} />
        </Box>
      )}
      <Typography sx={{ fontSize: 14, color: SUPERFICIES_CMS.tenue, fontVariantNumeric: 'tabular-nums' }}>{pie}</Typography>
    </Tarjeta>
  )
}

function Frase({ r }: { r: ResumenDeVisitas }) {
  const g = fraseGrande(r)
  const apoyo = fraseDeApoyo(r)
  const colorDeLaComparacion = g.comparacion?.sentido === 'mas' ? GRAFICAS_CMS.estados.ok : SUPERFICIES_CMS.texto2
  return (
    <Tarjeta component="section" sx={{ gap: 1.25 }}>
      <Typography component="p" sx={{ fontSize: { xs: 24, md: 30 }, lineHeight: 1.3, fontWeight: 500, maxWidth: 900, fontVariantNumeric: 'tabular-nums' }}>
        {g.antes}
        {g.fuerte && <Box component="strong" sx={{ fontWeight: 700 }}>{g.fuerte}</Box>}
        {g.comparacion && <>, <Box component="span" sx={{ fontWeight: 600, color: colorDeLaComparacion }}>{g.comparacion.texto}</Box></>}
        {g.despues}
      </Typography>
      {apoyo && <Typography component="p" sx={{ fontSize: 17, color: SUPERFICIES_CMS.texto2, fontVariantNumeric: 'tabular-nums' }}>{apoyo}</Typography>}
    </Tarjeta>
  )
}

function Esqueleto() {
  return (
    <Stack spacing={3} role="status" aria-label="Cargando las estadísticas">
      <Skeleton variant="rounded" sx={{ height: 150 }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 2 }}>
        {[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" sx={{ height: 150 }} />)}
      </Box>
      <Skeleton variant="rounded" sx={{ height: 300 }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))', gap: 2 }}>
        <Skeleton variant="rounded" sx={{ height: 320 }} />
        <Skeleton variant="rounded" sx={{ height: 320 }} />
      </Box>
    </Stack>
  )
}

function Pildora({ activa, children, onClick }: { activa: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <ButtonBase
      onClick={onClick}
      aria-pressed={activa}
      sx={{
        minHeight: 40, px: 1.75, borderRadius: 99, fontFamily: 'inherit', fontSize: 15, fontWeight: 500,
        border: `1px solid ${activa ? SUPERFICIES_CMS.inverso : SUPERFICIES_CMS.boton2Borde}`,
        bgcolor: activa ? SUPERFICIES_CMS.inverso : SUPERFICIES_CMS.boton2,
        color: activa ? SUPERFICIES_CMS.inversoTexto : SUPERFICIES_CMS.texto2,
        '&.Mui-focusVisible': { outline: `2px solid ${SUPERFICIES_CMS.enlace}`, outlineOffset: 2 },
      }}
    >
      {children}
    </ButtonBase>
  )
}

/**
 * Web → «Estadísticas de visitas»: lo que la Junta quiere saber de la web
 * pública, dicho con frases y no con tablas (docs/estadisticas-para-la-junta.md).
 * La API hace el resumen al leer el registro de nginx; el informe técnico de
 * GoAccess queda para Administración, en una pestaña aparte.
 */
export default function EstadisticasDeVisitasPage() {
  const [periodo, setPeriodo] = useState<PeriodoDeVisitas>('semana')
  const [anio, setAnio] = useState<number | undefined>(undefined)
  const esAdministracion = useAuthStore((state) => state.cms?.role === 'ADMIN')
  // Al cambiar de periodo se sigue viendo lo anterior hasta que llega lo nuevo: sin parpadeo de esqueleto.
  const { data: r, isPending, isError } = useQuery({
    queryKey: [...CLAVE_ESTADISTICAS, periodo, anio ?? null],
    queryFn: () => resumenDeVisitas(periodo, anio),
    placeholderData: keepPreviousData,
  })

  const sinDatos = r !== undefined && r.actualizado === null
  const totalOrigenes = r?.origenes.reduce((s, o) => s + o.personas, 0) ?? 0

  return (
    <>
      <Helmet><title>{`Estadísticas de visitas | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <CabeceraSeccion
        titulo="Estadísticas de visitas"
        subtitulo={r?.actualizado ? `Puesto al día ${cuando(r.actualizado)} · se rehace cada hora` : 'Las visitas de la web pública, sin cookies'}
      >
        {!sinDatos && (
          <Stack direction="row" role="group" aria-label="Qué periodo" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
            {PERIODOS.map((p) => (
              <Pildora key={p.clave} activa={periodo === p.clave} onClick={() => setPeriodo(p.clave)}>{p.etiqueta}</Pildora>
            ))}
          </Stack>
        )}
      </CabeceraSeccion>

      {isPending ? (
        <Esqueleto />
      ) : isError || !r ? (
        <Alert severity="error">No se han podido cargar las estadísticas. Vuelve a probar en un momento.</Alert>
      ) : sinDatos ? (
        <Alert severity="info" sx={{ maxWidth: 760 }}>
          <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Aún no hay visitas apuntadas.</Typography>
          La web las apunta según se van viendo páginas y esta pantalla se pone al día cada hora: si acabas de
          encender el módulo, vuelve dentro de un rato. Si sigue vacía, falta ponerlo en marcha en el servidor
          (docs/servidor.md, «Estadísticas de visitas»).
        </Alert>
      ) : (
        <Stack spacing={3}>
          {periodo === 'anio' && r.aniosConDatos.length > 1 && (
            <Stack direction="row" role="group" aria-label="Qué año" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
              {r.aniosConDatos.map((a) => (
                <Pildora key={a} activa={r.anio === a} onClick={() => setAnio(a)}>{String(a)}</Pildora>
              ))}
            </Stack>
          )}

          <Frase r={r} />

          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 2 }}>
            <Ficha
              titulo="Desde el móvil"
              grande={deCadaDiez(r.movil, 1)}
              barra={r.movil}
              pie="El resto, desde un ordenador o una tableta."
            />
            <Ficha
              titulo="Llegan sobre todo desde"
              grande={r.origenes[0]?.nombre ?? '—'}
              pie={fraseDeOrigenes(r.origenes)}
            />
            <Ficha
              titulo="Lo más visto"
              grande={r.loMasVisto[0]?.nombre ?? '—'}
              pie={r.loMasVisto[0] ? `La ${r.loMasVisto[0].personas === 1 ? 'abrió 1 persona' : `abrieron ${miles(r.loMasVisto[0].personas)} personas`}.` : ''}
            />
          </Box>

          {periodo === 'anio' ? <PersonasCadaMes r={r} /> : <PersonasCadaDia r={r} />}

          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))', gap: 2 }}>
            <Tarjeta component="section" aria-labelledby="visitas-visto">
              <Typography id="visitas-visto" variant="h3" component="h2" sx={{ fontSize: 19, fontWeight: 600 }}>Lo más visto</Typography>
              {r.loMasVisto.map((p) => (
                <BarraConNombre key={p.ruta} nombre={p.nombre} cifra={miles(p.personas)} parte={p.personas / (r.loMasVisto[0]?.personas || 1)} color={GRAFICAS_CMS.acento} />
              ))}
              <Typography variant="body2" sx={{ color: SUPERFICIES_CMS.tenue }}>Personas que abrieron cada página {cuandoEnPalabras(r)}.</Typography>
            </Tarjeta>
            <Tarjeta component="section" aria-labelledby="visitas-donde">
              <Typography id="visitas-donde" variant="h3" component="h2" sx={{ fontSize: 19, fontWeight: 600 }}>De dónde llegan</Typography>
              {r.origenes.map((o) => (
                <BarraConNombre key={o.nombre} nombre={o.nombre} cifra={`${Math.round((o.personas / (totalOrigenes || 1)) * 100)} %`} parte={o.personas / (r.origenes[0]?.personas || 1)} color={SUPERFICIES_CMS.texto2} />
              ))}
              <Typography variant="body2" sx={{ color: SUPERFICIES_CMS.tenue }}>«Directamente» es quien escribe la dirección o la tiene guardada.</Typography>
            </Tarjeta>
          </Box>
        </Stack>
      )}

      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px 24px', mt: 3, fontSize: 14, color: SUPERFICIES_CMS.tenue }}>
        <Typography variant="body2" sx={{ maxWidth: 760, color: 'inherit' }}>
          Las personas son una cuenta aproximada: la web no usa cookies, así que quien entra desde el móvil y luego
          desde el ordenador, o quien vuelve otro día, cuenta dos veces. Las de una semana, un mes o un año son la
          suma de las de cada día. No se cuenta a quien ha pedido en su navegador no ser seguido.
        </Typography>
        {esAdministracion && (
          <Link href={URL_DEL_INFORME} target="_blank" rel="noopener" sx={{ fontWeight: 600, fontSize: 14, color: SUPERFICIES_CMS.enlace }}>
            Ver el informe técnico
          </Link>
        )}
      </Stack>
    </>
  )
}
