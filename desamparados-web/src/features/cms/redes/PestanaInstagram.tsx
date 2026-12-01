import { useRef, useState, type ChangeEvent } from 'react'
import { Box, Button, CircularProgress, Link as EnlaceMui, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import type { BorradoresDeRedes } from '../../../lib/api/noticias'
import { subirImagenPublica } from '../../../lib/api/subida'
import { ETIQUETAS_MAXIMAS, LARGO_MAXIMO_PIE, PROPORCION_DEL_RECORTE, problemaDelPie, type RecorteInstagram } from '../../../../../shared/instagram.mjs'
import FichasDeHashtags from './FichasDeHashtags'
import SelectorDeEmojis from './SelectorDeEmojis'
import { hashtagsEnTexto, imagenParaRedes, pieDeLaFicha, textoDeInstagram, type FichaParaRedes } from './borradores'
import { meterEnElCursor } from './cursor'
import { useTemaCms } from '../../../app/useTemaCms'

const RECORTES: { valor: RecorteInstagram; texto: string; nombre: string }[] = [
  { valor: 'vertical', texto: '4:5', nombre: 'Vertical, 4:5' },
  { valor: 'cuadrada', texto: '1:1', nombre: 'Cuadrada, 1:1' },
  { valor: 'apaisada', texto: '1,91:1', nombre: 'Apaisada, 1,91:1' },
]

interface Props {
  ficha: FichaParaRedes
  cambiar: <K extends keyof BorradoresDeRedes>(clave: K, valor: BorradoresDeRedes[K]) => void
  /** El encuadre de la foto de la noticia: el recorte lo respeta. El cartel va al centro. */
  encuadre: { x: number; y: number }
  hashtagsOfrecidos: readonly string[]
  emojisFrecuentes: readonly string[]
  onGuardarHashtag: (hashtag: string) => void
}

/**
 * Lo que va a Instagram: la imagen con su recorte (o un cartel aparte), el
 * texto, con la etiqueta en la primera línea, y los hashtags en fichas, que al
 * mandarlo van debajo, uno por línea.
 */
export default function PestanaInstagram({ ficha, cambiar, encuadre, hashtagsOfrecidos, emojisFrecuentes, onGuardarHashtag }: Props) {
  const { superficies } = useTemaCms()
  const campo = useRef<HTMLTextAreaElement>(null)
  const texto = textoDeInstagram(ficha)
  const pie = pieDeLaFicha(ficha)
  const problema = problemaDelPie(pie)
  const imagen = imagenParaRedes(ficha)
  const proporcion = PROPORCION_DEL_RECORTE[ficha.igRecorte]
  const conCartel = Boolean(ficha.igImagenUrl)

  return (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '150px minmax(0, 1fr)' }, alignItems: 'start' }}>
      <Box>
        {imagen ? (
          <Box
            component="img"
            src={imagen}
            alt={conCartel ? 'El cartel, con el recorte de Instagram' : 'La foto de la noticia, con el recorte de Instagram'}
            sx={{
              width: { xs: 150, sm: '100%' }, aspectRatio: String(proporcion), objectFit: 'cover', display: 'block', borderRadius: 1,
              objectPosition: conCartel ? '50% 50%' : `${encuadre.x}% ${encuadre.y}%`,
            }}
          />
        ) : (
          <Box sx={{ width: { xs: 150, sm: '100%' }, aspectRatio: String(proporcion), borderRadius: 1, border: 1, borderStyle: 'dashed', borderColor: 'divider', display: 'grid', placeItems: 'center', p: 1, textAlign: 'center' }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>Sin foto: sube un cartel o pon la foto en la pestaña Noticia</Typography>
          </Box>
        )}
        <ToggleButtonGroup
          exclusive
          size="small"
          value={ficha.igRecorte}
          onChange={(_e, valor: RecorteInstagram | null) => { if (valor) cambiar('igRecorte', valor) }}
          aria-label="Recorte de la imagen"
          sx={{ mt: 1, '& .MuiToggleButton-root': { px: 0.9, py: 0.25, fontSize: 12, textTransform: 'none' } }}
        >
          {RECORTES.map((r) => <ToggleButton key={r.valor} value={r.valor} aria-label={r.nombre}>{r.texto}</ToggleButton>)}
        </ToggleButtonGroup>
        <Cartel valor={ficha.igImagenUrl} onCambio={(ruta) => cambiar('igImagenUrl', ruta)} />
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2.5 }}>
          <Box role="toolbar" aria-label="Herramientas del texto de Instagram" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.75, borderBottom: 1, borderColor: 'divider', flexWrap: 'wrap' }}>
            <SelectorDeEmojis frecuentes={emojisFrecuentes} etiqueta="Poner un emoji en el texto de Instagram" onElegir={(e) => meterEnElCursor(campo.current, texto, e, (nuevo) => cambiar('igTexto', nuevo))} />
            {ficha.igTexto !== null && (
              <Button size="small" color="inherit" onClick={() => cambiar('igTexto', null)} sx={{ ml: 'auto', color: 'text.secondary' }}>
                Volver al propuesto
              </Button>
            )}
          </Box>
          <TextField
            inputRef={campo}
            value={texto}
            onChange={(e) => cambiar('igTexto', e.target.value)}
            multiline
            minRows={10}
            fullWidth
            variant="standard"
            slotProps={{
              htmlInput: { 'aria-label': 'Texto de la publicación de Instagram', spellCheck: true, lang: 'es' },
              input: { disableUnderline: true, sx: { px: 2, py: 1.5, fontSize: 14.5, lineHeight: 1.6 } },
            }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap', px: 1.5, py: 1, borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="caption" sx={{ color: problema ? superficies.avisoTexto : 'text.secondary', fontWeight: problema ? 600 : undefined }}>
              {problema ?? 'En Instagram los enlaces no se pulsan: por eso remite al perfil.'}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {pie.length} / {LARGO_MAXIMO_PIE} · {hashtagsEnTexto(pie)} / {ETIQUETAS_MAXIMAS} hashtags
            </Typography>
          </Box>
        </Box>

        <FichasDeHashtags
          etiqueta="Hashtags"
          ofrecidos={hashtagsOfrecidos}
          puestos={ficha.igHashtags}
          onCambio={(lista) => cambiar('igHashtags', lista)}
          onGuardarParaOtrasVeces={onGuardarHashtag}
        />
      </Box>
    </Box>
  )
}

/**
 * Un cartel para las redes en vez de la foto de la noticia: lo habitual en
 * cultos y avisos, que llevan el texto en la imagen.
 */
function Cartel({ valor, onCambio }: { valor: string; onCambio: (ruta: string) => void }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const subir = async (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    if (archivo.size > 5 * 1024 * 1024) {
      setError('El cartel pesa más de 5 MB. Redúcelo antes de subirlo.')
      return
    }
    setSubiendo(true)
    setError(null)
    try {
      onCambio(await subirImagenPublica(archivo))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido subir el cartel.')
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <Box sx={{ mt: 0.75 }}>
      <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void subir(e)} aria-label="Elegir el cartel" />
      {subiendo ? (
        <CircularProgress size={18} aria-label="Subiendo el cartel" />
      ) : valor ? (
        <EnlaceMui component="button" type="button" variant="caption" onClick={() => onCambio('')}>Quitar el cartel</EnlaceMui>
      ) : (
        <EnlaceMui component="button" type="button" variant="caption" onClick={() => entrada.current?.click()}>Subir un cartel</EnlaceMui>
      )}
      {error && <Typography variant="caption" role="alert" sx={{ display: 'block', color: 'error.main', mt: 0.5 }}>{error}</Typography>}
    </Box>
  )
}
