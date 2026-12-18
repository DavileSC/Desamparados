import { useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link as RouterLink } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Box, Button, Link, Snackbar } from '@mui/material'
import RemoveIcon from '@mui/icons-material/Remove'
import AddIcon from '@mui/icons-material/Add'
import DialogoConfirmacion from '../../../components/DialogoConfirmacion'
import CabeceraSeccion from '../CabeceraSeccion'
import { site } from '../../../config/site'
import { useAhora } from '../../../hooks/useAhora'
import { dia } from '../contabilidad/filtros'
import {
  apuntarDesdeCuentas, crearTraspaso, deshacerApunte, deshacerTraspaso, resumenDeCuentas,
  type MovimientoDeCuentas, type SentidoTraspaso,
} from '../../../lib/api/cuentas'
import type { TipoApunte } from '../../../lib/api/contabilidad'
import VentanaApunte, { type DatosDeApunte } from './VentanaApunte'
import VentanaTraspaso, { type DatosDeTraspaso } from './VentanaTraspaso'
import { Botonera, EnLoQueVaDeAnio, ErrorDeCuentas, EsqueletoDeCuentas, QuienDebe, TarjetasDeDinero, UltimosMovimientos } from './Paneles'
import { avisoDeApunte, avisoDeTraspaso, conceptoDeApunte, textoDeDeshacer } from './frases'

const CLAVE = ['cuentas', 'resumen'] as const
const mensaje = (e: unknown, porDefecto: string) => (e instanceof Error && e.message ? e.message : porDefecto)

type Ventana = { apunte: TipoApunte } | { traspaso: SentidoTraspaso } | null
interface Aviso { texto: string; deshacer?: () => void }

/**
 * Las cuentas de la tesorera: cuánto dinero hay (caja y banco), apuntar un
 * gasto o un ingreso, llevar efectivo al banco, y deshacer el mismo día lo que
 * se apuntó. La partida doble y el Modelo 182 siguen en «Para el asesor».
 */
export default function CuentasPage() {
  const queryClient = useQueryClient()
  const hoy = dia(useAhora())
  const resumen = useQuery({ queryKey: CLAVE, queryFn: resumenDeCuentas })
  const [ventana, setVentana] = useState<Ventana>(null)
  const [errorVentana, setErrorVentana] = useState<string | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [porDeshacer, setPorDeshacer] = useState<MovimientoDeCuentas | null>(null)
  const [errorDeshacer, setErrorDeshacer] = useState<string | null>(null)

  // Lo que se apunta o se deshace aquí cambia también el libro de Para el
  // asesor y las cifras de Tesorería: se vuelven a pedir las tres.
  const refrescar = () => Promise.all(['cuentas', 'contabilidad', 'tesoreria'].map((clave) => queryClient.invalidateQueries({ queryKey: [clave] })))

  const apuntar = useMutation({
    mutationFn: (d: DatosDeApunte) => apuntarDesdeCuentas({
      tipo: d.tipo, categoriaId: d.categoria.id, concepto: conceptoDeApunte(d.tipo, d.categoria.nombre, d.nota), importe: d.importe,
      fecha: d.fecha, metodoPago: d.sitio === 'caja' ? 'EFECTIVO' : 'TRANSFERENCIA',
    }),
    onSuccess: async ({ id }, d) => {
      setVentana(null)
      setAviso({ texto: avisoDeApunte(d.tipo, d.categoria.nombre, d.importe, d.sitio), deshacer: () => void quitar.mutate({ clase: 'apunte', id }) })
      await refrescar()
    },
    onError: (e) => setErrorVentana(mensaje(e, 'No se ha podido apuntar.')),
  })
  const traspasar = useMutation({
    mutationFn: (d: DatosDeTraspaso) => crearTraspaso({ sentido: d.sentido, importe: d.importe, fecha: d.fecha, nota: d.nota.trim() || undefined }),
    onSuccess: async ({ id }, d) => {
      setVentana(null)
      setAviso({ texto: avisoDeTraspaso(d.sentido, d.importe), deshacer: () => void quitar.mutate({ clase: 'traspaso', id }) })
      await refrescar()
    },
    onError: (e) => setErrorVentana(mensaje(e, 'No se ha podido apuntar.')),
  })
  const quitar = useMutation({
    mutationFn: ({ clase, id }: { clase: 'apunte' | 'traspaso'; id: number }) => (clase === 'traspaso' ? deshacerTraspaso(id) : deshacerApunte(id)),
    onSuccess: async () => {
      setPorDeshacer(null)
      setAviso({ texto: 'Deshecho.' })
      await refrescar()
    },
    onError: (e) => {
      setErrorDeshacer(mensaje(e, 'No se ha podido deshacer.'))
      // Si ya no se podía (otro día, otra persona), la fila tiene que dejar de ofrecerlo.
      void refrescar()
    },
  })

  const abrir = (siguiente: Ventana) => { setErrorVentana(null); setVentana(siguiente) }
  const caja = Number(resumen.data?.saldos.caja ?? 0)
  const banco = Number(resumen.data?.saldos.banco ?? 0)
  const anio = resumen.data?.anio ?? Number(hoy.slice(0, 4))
  const textos = porDeshacer ? textoDeDeshacer(porDeshacer) : null

  return (
    <>
      <Helmet><title>{`Cuentas | CMS ${site.nombreCorto}`}</title><meta name="robots" content="noindex" /></Helmet>
      <CabeceraSeccion titulo={`Cuentas de ${anio}`}>
        <Link component={RouterLink} to="/cms/contabilidad" sx={{ fontWeight: 600, alignSelf: 'center' }}>Para el asesor: partida doble, Modelo 182</Link>
      </CabeceraSeccion>

      {resumen.isPending && <EsqueletoDeCuentas />}
      {resumen.isError && <ErrorDeCuentas mensaje={mensaje(resumen.error, '')} onReintentar={() => void resumen.refetch()} />}
      {resumen.data && <>
        <TarjetasDeDinero saldos={resumen.data.saldos} />
        <Botonera>
          <Button variant="contained" size="large" startIcon={<RemoveIcon />} onClick={() => abrir({ apunte: 'GASTO' })} sx={{ minHeight: 48 }}>Apuntar un gasto</Button>
          <Button variant="contained" size="large" startIcon={<AddIcon />} onClick={() => abrir({ apunte: 'INGRESO' })} sx={{ minHeight: 48 }}>Apuntar un ingreso</Button>
          <Button variant="outlined" size="large" onClick={() => abrir({ traspaso: 'A_BANCO' })} sx={{ minHeight: 48 }}>Llevar efectivo al banco</Button>
          <Button variant="outlined" size="large" onClick={() => abrir({ traspaso: 'A_CAJA' })} sx={{ minHeight: 48 }}>Sacar del banco</Button>
        </Botonera>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.6fr) minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
          <UltimosMovimientos movimientos={resumen.data.movimientos} hoy={hoy} onDeshacer={(m) => { setErrorDeshacer(null); setPorDeshacer(m) }} />
          <Box sx={{ display: 'grid', gap: 2 }}>
            <QuienDebe deben={resumen.data.deben} />
            <EnLoQueVaDeAnio delAnio={resumen.data.delAnio} />
          </Box>
        </Box>
      </>}

      {ventana && 'apunte' in ventana && (
        <VentanaApunte tipo={ventana.apunte} caja={caja} banco={banco} guardando={apuntar.isPending} error={errorVentana}
          onGuardar={(d) => { setErrorVentana(null); apuntar.mutate(d) }} onCerrar={() => setVentana(null)} />
      )}
      {ventana && 'traspaso' in ventana && (
        <VentanaTraspaso sentido={ventana.traspaso} disponible={ventana.traspaso === 'A_BANCO' ? caja : banco} guardando={traspasar.isPending} error={errorVentana}
          onGuardar={(d) => { setErrorVentana(null); traspasar.mutate(d) }} onCerrar={() => setVentana(null)} />
      )}

      <DialogoConfirmacion
        abierto={porDeshacer !== null}
        titulo={textos?.titulo ?? ''}
        mensaje={`${textos?.mensaje ?? ''}${errorDeshacer ? ` ${errorDeshacer}` : ''}`}
        textoConfirmar={textos?.confirmar ?? 'Deshacer'}
        textoCancelar="Dejarlo"
        peligro
        onConfirmar={() => { if (porDeshacer) { setErrorDeshacer(null); quitar.mutate({ clase: porDeshacer.deshacer === 'traspaso' ? 'traspaso' : 'apunte', id: porDeshacer.id }) } }}
        onCancelar={() => setPorDeshacer(null)}
      />

      <Snackbar
        open={aviso !== null}
        autoHideDuration={9000}
        onClose={(_, motivo) => { if (motivo !== 'clickaway') setAviso(null) }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setAviso(null)}
          action={aviso?.deshacer && <Button color="inherit" size="small" onClick={() => { aviso.deshacer?.(); setAviso(null) }}>Deshacer</Button>}
        >
          {aviso?.texto}
        </Alert>
      </Snackbar>
    </>
  )
}
