import { useRef } from 'react'
import { Box, Button, Checkbox, FormControlLabel, TextField, Typography } from '@mui/material'
import type { BorradoresDeRedes } from '../../../lib/api/noticias'
import { HASHTAGS_RECOMENDADOS_X } from '../../../../../shared/redes.mjs'
import { LARGO_DE_UN_ENLACE, LARGO_MAXIMO_X, largoEnX, problemaDelTextoX } from '../../../../../shared/x.mjs'
import FichasDeHashtags from './FichasDeHashtags'
import SelectorDeEmojis from './SelectorDeEmojis'
import { deInstagramAX, imagenParaRedes, postDeLaFicha, textoDeInstagram, textoDeLaPestanaX, type FichaParaRedes } from './borradores'
import { meterEnElCursor } from './cursor'
import { useTemaCms } from '../../../app/useTemaCms'

interface Props {
  ficha: FichaParaRedes
  slug: string | undefined
  cambiar: <K extends keyof BorradoresDeRedes>(clave: K, valor: BorradoresDeRedes[K]) => void
  hashtagsOfrecidos: readonly string[]
  emojisFrecuentes: readonly string[]
}

/**
 * Lo que va a X: el texto, los hashtags (dos como mucho, aconsejado) y el
 * enlace a la noticia, que X cuenta como 23 sea cual sea su largo. El anillo
 * se pone rojo al pasar de 280.
 */
export default function PestanaX({ ficha, slug, cambiar, hashtagsOfrecidos, emojisFrecuentes }: Props) {
  const { superficies } = useTemaCms()
  const campo = useRef<HTMLTextAreaElement>(null)
  const texto = textoDeLaPestanaX(ficha)
  const post = postDeLaFicha(ficha, slug)
  const largo = largoEnX(post)
  const pasado = largo > LARGO_MAXIMO_X
  const problema = problemaDelTextoX(post)
  const hayImagen = Boolean(imagenParaRedes(ficha))
  const muchos = ficha.xHashtags.length > HASHTAGS_RECOMENDADOS_X

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2.5 }}>
        <Box role="toolbar" aria-label="Herramientas del post de X" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.75, borderBottom: 1, borderColor: 'divider', flexWrap: 'wrap' }}>
          <SelectorDeEmojis frecuentes={emojisFrecuentes} etiqueta="Poner un emoji en el post de X" onElegir={(e) => meterEnElCursor(campo.current, texto, e, (nuevo) => cambiar('xTexto', nuevo))} />
          <Button size="small" color="inherit" onClick={() => cambiar('xTexto', deInstagramAX(textoDeInstagram(ficha)))}>Copiar de Instagram</Button>
          {ficha.xTexto !== null && (
            <Button size="small" color="inherit" onClick={() => cambiar('xTexto', null)} sx={{ ml: 'auto', color: 'text.secondary' }}>Volver al título</Button>
          )}
        </Box>
        <TextField
          inputRef={campo}
          value={texto}
          onChange={(e) => cambiar('xTexto', e.target.value)}
          multiline
          minRows={4}
          fullWidth
          variant="standard"
          slotProps={{
            htmlInput: { 'aria-label': 'Texto del post de X', spellCheck: true, lang: 'es' },
            input: { disableUnderline: true, sx: { px: 2, py: 1.5, fontSize: 14.5, lineHeight: 1.6 } },
          }}
        />
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Typography component="span" variant="body2" sx={{ display: 'inline-flex', gap: 1, px: 1.25, py: 0.5, borderRadius: 1.5, backgroundColor: 'action.hover', color: 'text.secondary' }}>
            <span aria-hidden="true">🔗</span> Enlace a la noticia · cuenta {LARGO_DE_UN_ENLACE}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', px: 1.5, py: 0.5, borderTop: 1, borderColor: 'divider' }}>
          <FormControlLabel
            control={<Checkbox size="small" checked={ficha.xConImagen} onChange={(e) => cambiar('xConImagen', e.target.checked)} />}
            label={hayImagen ? 'Con la imagen' : 'Con la imagen (la noticia aún no tiene)'}
            slotProps={{ typography: { variant: 'body2' } }}
          />
          <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center' }}>
            {problema && !pasado && <Typography variant="caption" sx={{ color: superficies.avisoTexto, fontWeight: 600 }}>{problema}</Typography>}
            <Anillo largo={largo} />
            <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums', color: pasado ? 'error.main' : 'text.secondary', fontWeight: pasado ? 600 : undefined }}>
              {largo} / {LARGO_MAXIMO_X}
            </Typography>
          </Box>
        </Box>
      </Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', mt: -1 }}>
        {ficha.xConImagen ? 'Con imagen, X no enseña la tarjeta del enlace.' : 'Sin imagen, X enseña la tarjeta del enlace con la foto de la noticia.'}
      </Typography>

      <FichasDeHashtags
        etiqueta="Hashtags en X"
        ofrecidos={hashtagsOfrecidos}
        puestos={ficha.xHashtags}
        onCambio={(lista) => cambiar('xHashtags', lista)}
        aviso={muchos ? `Lleva ${ficha.xHashtags.length}: en X, con más de ${HASHTAGS_RECOMENDADOS_X}, se lee peor.` : null}
      />
    </Box>
  )
}

/** El anillo de X: se llena hasta 280 y se pone rojo al pasarse. */
function Anillo({ largo }: { largo: number }) {
  const vuelta = 2 * Math.PI * 10
  const lleno = Math.min(1, largo / LARGO_MAXIMO_X) * vuelta
  const pasado = largo > LARGO_MAXIMO_X
  return (
    <Box component="svg" width={24} height={24} viewBox="0 0 24 24" aria-hidden="true" sx={{ color: pasado ? 'error.main' : 'secondary.main' }}>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth="2.5" />
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${lleno} ${vuelta}`} transform="rotate(-90 12 12)" />
    </Box>
  )
}
