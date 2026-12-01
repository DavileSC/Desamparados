import { useState } from 'react'
import { Box, Button, Link as EnlaceMui, TextField, Typography } from '@mui/material'
import VentanaFormulario from '../VentanaFormulario'
import { ErrorDeApi } from '../../../lib/api/cliente'
import { conectarInstagram, desconectarInstagram, type EstadoInstagram } from '../../../lib/api/instagram'
import { conectarX, desconectarX, type ClavesX, type EstadoX } from '../../../lib/api/x'

const mensajeDeError = (e: unknown, siNo: string) => (e instanceof ErrorDeApi || e instanceof Error ? e.message : siNo)

/**
 * Pegar el token de la cuenta. Los pasos para sacarlo están en
 * docs/despliegue.md; aquí, los justos para no perderse.
 *
 * El número de la cuenta solo se pide con un token que no sea `IG…`: el de
 * usuario del sistema, que es el que da Meta ahora, no dice de qué cuenta es.
 */
export function VentanaConectarInstagram({ cuenta, onHecho, onCerrar }: { cuenta: EstadoInstagram; onHecho: (estado: EstadoInstagram) => void; onCerrar: () => void }) {
  const [token, setToken] = useState('')
  const [cuentaId, setCuentaId] = useState('')
  const limpio = token.trim()
  const pideNumero = limpio !== '' && !limpio.startsWith('IG')
  const numero = cuentaId.replace(/\s/g, '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hacer = async (accion: () => Promise<EstadoInstagram>, siFalla: string) => {
    setGuardando(true)
    setError(null)
    try {
      onHecho(await accion())
    } catch (e) {
      setError(mensajeDeError(e, siFalla))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <VentanaFormulario
      abierto
      titulo={cuenta.conectada ? 'Cuenta de Instagram' : 'Conectar Instagram'}
      sucio={token !== '' || cuentaId !== ''}
      guardando={guardando}
      puedeGuardar={limpio !== '' && (!pideNumero || /^\d{5,30}$/.test(numero))}
      textoGuardar="Conectar"
      error={error}
      onGuardar={() => hacer(() => conectarInstagram(limpio, pideNumero ? numero : undefined), 'No se ha podido conectar la cuenta.')}
      onCerrar={onCerrar}
    >
      {cuenta.conectada && (
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Typography variant="body2">Conectada: @{cuenta.usuario}.</Typography>
          <Button size="small" color="error" disabled={guardando} onClick={() => void hacer(desconectarInstagram, 'No se ha podido desconectar la cuenta.')}>
            Desconectar
          </Button>
        </Box>
      )}
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        En <EnlaceMui href="https://developers.facebook.com/apps/" target="_blank" rel="noopener">Meta for Developers</EnlaceMui>, abre vuestra
        app → Casos de uso → Instagram → «API setup with Unified login» y genera el token de la cuenta. Copia el token entero
        y pégalo aquí. Ese token (empieza por EA) no caduca.
      </Typography>
      <TextField
        label="Token de Instagram"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        multiline
        minRows={3}
        fullWidth
        slotProps={{ htmlInput: { sx: { fontFamily: 'monospace', fontSize: 13, wordBreak: 'break-all' } } }}
      />
      {pideNumero && (
        <TextField
          label="Número de la cuenta de Instagram"
          value={cuentaId}
          onChange={(e) => setCuentaId(e.target.value)}
          helperText="En business.facebook.com/settings → Cuentas → Cuentas de Instagram: el identificador, que empieza por 1784."
          autoComplete="off"
          spellCheck={false}
          fullWidth
          slotProps={{ htmlInput: { inputMode: 'numeric', sx: { fontFamily: 'monospace', fontSize: 13 } } }}
        />
      )}
    </VentanaFormulario>
  )
}

const CAMPOS_X: { clave: keyof ClavesX; etiqueta: string }[] = [
  { clave: 'apiKey', etiqueta: 'API Key' },
  { clave: 'apiSecret', etiqueta: 'API Key Secret' },
  { clave: 'accessToken', etiqueta: 'Access Token' },
  { clave: 'accessSecret', etiqueta: 'Access Token Secret' },
]
const SIN_CLAVES: ClavesX = { apiKey: '', apiSecret: '', accessToken: '', accessSecret: '' }

/**
 * Pegar las cuatro claves de la app de X. Los pasos están en
 * docs/despliegue.md; aquí, los justos, y sobre todo el orden: un Access
 * Token sacado antes de dar permiso de escritura no publica.
 */
export function VentanaConectarX({ cuenta, onHecho, onCerrar }: { cuenta: EstadoX; onHecho: (estado: EstadoX) => void; onCerrar: () => void }) {
  const [claves, setClaves] = useState<ClavesX>(SIN_CLAVES)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const limpias: ClavesX = {
    apiKey: claves.apiKey.trim(), apiSecret: claves.apiSecret.trim(),
    accessToken: claves.accessToken.trim(), accessSecret: claves.accessSecret.trim(),
  }

  const hacer = async (accion: () => Promise<EstadoX>, siFalla: string) => {
    setGuardando(true)
    setError(null)
    try {
      onHecho(await accion())
    } catch (e) {
      setError(mensajeDeError(e, siFalla))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <VentanaFormulario
      abierto
      titulo={cuenta.conectada ? 'Cuenta de X' : 'Conectar X'}
      sucio={Object.values(claves).some((v) => v !== '')}
      guardando={guardando}
      puedeGuardar={Object.values(limpias).every((v) => v !== '')}
      textoGuardar="Conectar"
      error={error}
      onGuardar={() => hacer(() => conectarX(limpias), 'No se ha podido conectar la cuenta.')}
      onCerrar={onCerrar}
    >
      {cuenta.conectada && (
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Typography variant="body2">Conectada: @{cuenta.usuario}.</Typography>
          <Button size="small" color="error" disabled={guardando} onClick={() => void hacer(desconectarX, 'No se ha podido desconectar la cuenta.')}>
            Desconectar
          </Button>
        </Box>
      )}
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        En <EnlaceMui href="https://console.x.com/" target="_blank" rel="noopener">console.x.com</EnlaceMui>, abre vuestra app: con los
        permisos en «Read and write», ve a «Keys and tokens» y genera el Access Token y su Secret. Si los sacaste antes de dar
        ese permiso, vuelve a generarlos: los de antes no publican. Pega cada clave en su sitio.
      </Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        {CAMPOS_X.map(({ clave, etiqueta }) => (
          <TextField
            key={clave}
            label={etiqueta}
            value={claves[clave]}
            onChange={(e) => setClaves((c) => ({ ...c, [clave]: e.target.value }))}
            autoComplete="off"
            spellCheck={false}
            fullWidth
            slotProps={{ htmlInput: { sx: { fontFamily: 'monospace', fontSize: 13 } } }}
          />
        ))}
      </Box>
    </VentanaFormulario>
  )
}
