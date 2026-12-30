import { useState } from 'react'
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import { importarCenso, previaImportacionCenso, type PreviaImportacionCenso } from '../../../lib/api/hermanos'
import VentanaFormulario from '../VentanaFormulario'

const mensaje = (err: unknown, porDefecto: string) => (err instanceof Error ? err.message : porDefecto)
const plural = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`)

const PORQUE_TITULAR = {
  marcado: 'marcado en la hoja',
  correo: 'sale en el correo',
  mayor: 'el mayor',
  primero: 'el primero',
} as const

/** Las listas de un censo entero tienen cientos de filas: con alto máximo para que la ventana no crezca sin fin. */
const LISTA_LARGA = { m: 0, mt: 0.5, pl: 2.5, maxHeight: 220, overflowY: 'auto' } as const

interface Props {
  abierta: boolean
  /** Se importó algo: el censo tiene que recargarse. */
  onImportado: (mensaje: string) => void
  onCerrar: () => void
}

/**
 * Traer el censo de otra parte (el Excel de siempre de una corporación que
 * empieza con el programa). Enseña antes qué filas entran y por qué no entran
 * las otras.
 */
export default function HojaCenso({ abierta, onImportado, onCerrar }: Props) {
  const [fichero, setFichero] = useState<File | null>(null)
  const [previa, setPrevia] = useState<PreviaImportacionCenso | null>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [importando, setImportando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const elegir = async (elegido: File | null) => {
    setFichero(elegido); setPrevia(null); setError(null)
    if (!elegido) return
    setLeyendo(true)
    try { setPrevia(await previaImportacionCenso(elegido)) }
    catch (err: unknown) { setError(mensaje(err, 'No se ha podido leer el fichero.')) }
    finally { setLeyendo(false) }
  }

  const importar = async () => {
    if (!fichero) return
    setImportando(true); setError(null)
    try { const r = await importarCenso(fichero); onCerrar(); onImportado(r.message) }
    catch (err: unknown) { setError(mensaje(err, 'No se ha podido importar el censo.')) }
    finally { setImportando(false) }
  }

  const ignoradas = previa?.columnas.filter((c) => c.clave === null && c.titulo) ?? []

  return <>
    <VentanaFormulario
      abierto={abierta}
      titulo="Importar el censo"
      textoGuardar={previa?.importables ? `Importar ${plural(previa.importables, 'ficha', 'fichas')}` : 'Importar'}
      sucio={false}
      guardando={importando}
      puedeGuardar={Boolean(previa?.importables) && !leyendo}
      error={error}
      ancho="md"
      onGuardar={importar}
      onCerrar={onCerrar}
    >
      <Typography variant="body2" color="text.secondary">
        Un Excel (.xlsx) o un CSV con una fila de títulos: Nombre, Apellidos (o Primer y Segundo apellido), DNI, Fecha de
        nacimiento, Correo, Teléfono, Dirección, Población, Código postal, Fecha de alta, Fecha de baja, Número, IBAN, Puesto,
        Túnica, Capirote o faraona, Titular… Sirve el que sale al exportar. Quien ya está en la web no se vuelve a crear.
      </Typography>
      <Box>
        <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}>
          {fichero ? 'Elegir otro fichero' : 'Elegir fichero'}
          <input type="file" hidden accept=".xlsx,.csv,text/csv" aria-label="Fichero del censo" onChange={(e) => void elegir(e.target.files?.[0] ?? null)} />
        </Button>
        {fichero && <Typography variant="body2" sx={{ mt: 1 }}>{fichero.name}</Typography>}
      </Box>

      {leyendo && <CircularProgress size={24} aria-label="Leyendo el fichero" />}
      {previa && <>
        <Alert severity={previa.importables > 0 ? 'info' : 'warning'}>
          {previa.importables > 0
            ? `De ${plural(previa.filas, 'fila', 'filas')}, ${previa.importables === 1 ? 'entra 1' : `entran ${previa.importables}`}.`
            : `Ninguna de las ${previa.filas} filas se puede importar.`}
        </Alert>
        {previa.importables > 0 && (
          <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
            {previa.conCuenta > 0 && (
              <Typography component="li" variant="body2">
                {plural(previa.conCuenta, 'recibe', 'reciben')} su propia cuenta ({previa.conCuenta === 1 ? 'lleva' : 'llevan'} el correo): {previa.conCuenta === 1 ? 'entra' : 'entran'} por la web con «He olvidado mi contraseña», con ese correo.
              </Typography>
            )}
            {previa.aCargo > 0 && (
              <Typography component="li" variant="body2">
                {plural(previa.aCargo, 'trae', 'traen')} el correo de otro hermano: {previa.aCargo === 1 ? 'queda' : 'quedan'} en su cuenta, y él {previa.aCargo === 1 ? 'la ve' : 'las ve'} al entrar por la web.
              </Typography>
            )}
            {previa.importables - previa.conCuenta - previa.aCargo > 0 && (
              <Typography component="li" variant="body2">
                {plural(previa.importables - previa.conCuenta - previa.aCargo, 'queda', 'quedan')} sin cuenta: {previa.importables - previa.conCuenta - previa.aCargo === 1 ? 'se le da' : 'se les da'} con «Darle cuenta propia» desde su ficha cuando la {previa.importables - previa.conCuenta - previa.aCargo === 1 ? 'pida' : 'pidan'}.
              </Typography>
            )}
            {previa.sinNumero > 0 && (
              <Typography component="li" variant="body2">
                {previa.numeracion === 'no'
                  ? `Sin número: lo pondrá Secretaría (${plural(previa.sinNumero, 'activo no lo trae', 'activos no lo traen')}).`
                  : `${plural(previa.sinNumero, 'activo no trae', 'activos no traen')} número: lo reciben a continuación del último, por antigüedad.`}
              </Typography>
            )}
            {previa.sinDni > 0 && (
              <Typography component="li" variant="body2">
                {plural(previa.sinDni, 'entra sin DNI', 'entran sin DNI')}: {previa.sinDni === 1 ? 'lo pone' : 'lo ponen'} en su ficha.
              </Typography>
            )}
            {previa.conPuesto > 0 && (
              <Typography component="li" variant="body2">
                {plural(previa.conPuesto, 'trae puesto', 'traen puesto')}
                {previa.puestoFueraDeCatalogo > 0 && ` (${previa.puestoFueraDeCatalogo} no ${previa.puestoFueraDeCatalogo === 1 ? 'está' : 'están'} en el catálogo)`}.
              </Typography>
            )}
            {previa.deBaja > 0 && <Typography component="li" variant="body2">{plural(previa.deBaja, 'entra de baja', 'entran de baja')}.</Typography>}
            {previa.domiciliadas > 0 && <Typography component="li" variant="body2">{plural(previa.domiciliadas, 'trae', 'traen')} cuenta bancaria: {previa.domiciliadas === 1 ? 'queda domiciliado' : 'quedan domiciliados'}.</Typography>}
          </Stack>
        )}
        {ignoradas.length > 0 && (
          <Typography variant="body2" color="text.secondary">
            Columnas que no se usan: {ignoradas.map((c) => `«${c.titulo}»`).join(', ')}.
          </Typography>
        )}
        {previa.errores.length > 0 && (
          <Alert severity="warning">
            {plural(previa.errores.length, 'fila se queda', 'filas se quedan')} fuera. Corrígelas en el fichero y vuelve a importarlo: lo ya importado no se repite.
            <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, maxHeight: 220, overflowY: 'auto' }}>
              {previa.errores.map((x) => <li key={x.fila}>Fila {x.fila}: {x.errores.join(' ')}</li>)}
            </Box>
          </Alert>
        )}
        {previa.yaEnLaBase.length > 0 && (
          <Alert severity="info" icon={false}>
            <strong>Ya están en la web (no entran)</strong>
            <Box component="ul" sx={LISTA_LARGA}>
              {previa.yaEnLaBase.map((x) => <li key={x.fila}>Fila {x.fila} · {x.nombre} — {x.motivo}</li>)}
            </Box>
          </Alert>
        )}
        {previa.grupos.length > 0 && (
          <Alert severity="info" icon={false}>
            <strong>Correos compartidos</strong>
            <Box component="ul" sx={LISTA_LARGA}>
              {previa.grupos.map((g) => (
                <li key={g.correo}>
                  {g.correo}: <strong>{g.titular.nombre}</strong> ({PORQUE_TITULAR[g.titular.porque]})
                  {g.aCargo.length > 0 && ` · a cargo: ${g.aCargo.map((x) => x.nombre).join(', ')}`}
                </li>
              ))}
            </Box>
          </Alert>
        )}
        {previa.avisos.length > 0 && (
          <Alert severity="info" icon={false}>
            <strong>Avisos</strong> (la fila entra)
            <Box component="ul" sx={LISTA_LARGA}>
              {previa.avisos.map((x) => <li key={x.fila}>Fila {x.fila}: {x.avisos.join(' ')}</li>)}
            </Box>
          </Alert>
        )}
      </>}
    </VentanaFormulario>
  </>
}
