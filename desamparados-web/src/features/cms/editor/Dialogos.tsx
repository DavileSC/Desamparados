import { useState, type ChangeEvent } from 'react'
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { subirImagenPublica, MAX_BYTES_FOTO, MEGAS_FOTO } from '../../../lib/api/subida'
import { normalizarVideo } from '../../../../../shared/video.mjs'
import CampoVideo from '../CampoVideo'

const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp']

const inputOculto = {
  position: 'absolute', width: '1px', height: '1px', overflow: 'hidden',
  clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap',
} as const

/** El botón que sube una foto nuestra y la enseña. Lo comparten la foto con pie y la portada del vídeo. */
function SubirFoto({ ruta, alSubir, rotulo }: { ruta: string; alSubir: (ruta: string) => void; rotulo: string }) {
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const elegir = async (evento: ChangeEvent<HTMLInputElement>) => {
    const archivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!archivo) return
    setError(null)
    if (!TIPOS_IMAGEN.includes(archivo.type)) return setError('La foto tiene que ser JPG, PNG o WebP.')
    if (archivo.size > MAX_BYTES_FOTO) return setError(`La foto no puede pasar de ${MEGAS_FOTO} MB.`)
    setSubiendo(true)
    try {
      alSubir(await subirImagenPublica(archivo))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No se ha podido subir la foto.')
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        {ruta ? (
          <Box component="img" src={ruta} alt="" sx={{ width: 200, aspectRatio: '16 / 10', objectFit: 'cover', borderRadius: 1 }} />
        ) : (
          <Box sx={{ width: 200, aspectRatio: '16 / 10', display: 'grid', placeItems: 'center', borderRadius: 1, border: '1px dashed', borderColor: 'divider', color: 'text.secondary', fontSize: 13 }}>
            Sin foto
          </Box>
        )}
        <Button component="label" variant="outlined" disabled={subiendo} startIcon={subiendo ? <CircularProgress size={16} /> : undefined}>
          {subiendo ? 'Subiendo…' : ruta ? 'Cambiar' : rotulo}
          <Box component="input" type="file" accept={TIPOS_IMAGEN.join(',')} onChange={(e: ChangeEvent<HTMLInputElement>) => void elegir(e)} sx={inputOculto} />
        </Button>
      </Stack>
      {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
    </Box>
  )
}

export function DialogoFoto({ abierto, alCerrar, alPoner }: {
  abierto: boolean
  alCerrar: () => void
  alPoner: (datos: { src: string; alt: string; pie: string }) => void
}) {
  const [src, setSrc] = useState('')
  const [alt, setAlt] = useState('')
  const [pie, setPie] = useState('')
  const cerrar = () => { setSrc(''); setAlt(''); setPie(''); alCerrar() }

  return (
    <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="sm">
      <DialogTitle>Foto con pie</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          <SubirFoto ruta={src} alSubir={setSrc} rotulo="Elegir foto" />
          <TextField label="Pie" value={pie} onChange={(e) => setPie(e.target.value)} fullWidth
            helperText="Sale debajo de la foto. Opcional: qué se ve, de quién es la foto…" />
          <TextField label="Descripción para quien no ve la foto" value={alt} onChange={(e) => setAlt(e.target.value)} fullWidth
            helperText="No sale en la web: la leen los lectores de pantalla y los buscadores." />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={cerrar}>Cancelar</Button>
        <Button variant="contained" disabled={!src} onClick={() => { alPoner({ src, alt: alt.trim(), pie: pie.trim() }); cerrar() }}>Poner la foto</Button>
      </DialogActions>
    </Dialog>
  )
}

type Origen = 'enlace' | 'subido'

export function DialogoVideo({ abierto, alCerrar, alPoner }: {
  abierto: boolean
  alCerrar: () => void
  alPoner: (datos: { url: string; portada: string; alt: string; pie: string }) => void
}) {
  const [origen, setOrigen] = useState<Origen>('enlace')
  const [enlace, setEnlace] = useState('')
  const [clip, setClip] = useState('')
  const [portada, setPortada] = useState('')
  const [alt, setAlt] = useState('')
  const [pie, setPie] = useState('')

  const cerrar = () => {
    setOrigen('enlace'); setEnlace(''); setClip(''); setPortada(''); setAlt(''); setPie('')
    alCerrar()
  }

  // Se normaliza ya aquí: así el editor guarda la forma sin cookies y avisa en
  // el momento de un enlace que no vale. El servidor lo vuelve a mirar.
  const incrustado = enlace.trim() ? normalizarVideo(enlace) : null
  const enlaceMalo = enlace.trim() !== '' && incrustado === null
  const url = origen === 'enlace' ? incrustado : clip || null
  const listo = url !== null && portada !== ''

  return (
    <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="sm">
      <DialogTitle>Vídeo</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          <ToggleButtonGroup exclusive size="small" value={origen} onChange={(_, v: Origen | null) => v && setOrigen(v)} aria-label="De dónde es el vídeo">
            <ToggleButton value="enlace">Enlace de YouTube o Vimeo</ToggleButton>
            <ToggleButton value="subido">Subir un clip corto</ToggleButton>
          </ToggleButtonGroup>

          {origen === 'enlace' ? (
            <TextField
              label="Dirección del vídeo"
              value={enlace}
              onChange={(e) => setEnlace(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              fullWidth
              autoFocus
              error={enlaceMalo}
              helperText={enlaceMalo ? 'Ese enlace no es de un vídeo de YouTube ni de Vimeo.' : 'La de la barra del navegador, o la de «Compartir».'}
            />
          ) : (
            <CampoVideo valor={clip} uso="galeria" etiqueta="Clip" conPortada
              onCambio={(ruta, foto) => { setClip(ruta); if (foto) setPortada(foto) }} />
          )}

          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Portada</Typography>
            <SubirFoto ruta={portada} alSubir={setPortada} rotulo="Subir portada" />
            <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
              Una foto nuestra, que es lo que se ve hasta que alguien pulsa el play: así no se carga nada de YouTube ni de Vimeo sin pedirlo.
            </Typography>
          </Box>

          <TextField label="Pie" value={pie} onChange={(e) => setPie(e.target.value)} fullWidth helperText="Sale debajo del vídeo. Opcional." />
          <TextField label="Qué se ve en el vídeo" value={alt} onChange={(e) => setAlt(e.target.value)} fullWidth
            helperText="No sale en la web: es el nombre del botón para los lectores de pantalla. Si lo dejas en blanco, se usa el pie." />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={cerrar}>Cancelar</Button>
        <Button variant="contained" disabled={!listo} onClick={() => { if (url) alPoner({ url, portada, alt: alt.trim(), pie: pie.trim() }); cerrar() }}>Poner el vídeo</Button>
      </DialogActions>
    </Dialog>
  )
}
