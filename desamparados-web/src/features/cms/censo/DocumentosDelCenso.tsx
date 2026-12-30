import { useEffect, useRef, useState } from 'react'
import { Box, Button, ButtonBase, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined'
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined'
import { subirDocumentoDelCenso, type AdminBrother, type DocumentoGuardado } from '../../../lib/api/hermanos'
import { urlDocumentoPrivado } from '../../../lib/api/cliente'
import type { DocumentoDeFicha } from '../../../lib/api/perfil'
import { SUPERFICIES_CMS } from '../../../theme/cms'
import { DOCUMENTOS_ALTA } from '../../altas/public/schema'
import { prepararDocumento } from '../../altas/public/prepararDocumento'
import { BOTON_DE_FICHA } from './estilos'

/**
 * La foto y la partida de bautismo de un hermano, a la vista de Secretaría: si
 * están, se ven; si faltan, se dice y se suben. Las usan la ficha del censo y
 * la pantalla de edición.
 */

interface Props {
  ficha: Pick<AdminBrother, 'id' | 'nombre' | 'apellidos' | 'foto' | 'certificadoBautismo'>
  /** Quien solo mira ve lo que hay y lo que falta, sin botones de subir. */
  puedeSubir: boolean
  onGuardado: (cambio: DocumentoGuardado, mensaje: string) => void
  onError: (mensaje: string) => void
}

const CAMPO = { foto: 'foto', 'certificado-bautismo': 'certificadoBautismo' } as const
const HECHO = { foto: 'Foto guardada.', 'certificado-bautismo': 'Partida de bautismo guardada.' } as const

function useSubida(documento: DocumentoDeFicha, { ficha, onGuardado, onError }: Props) {
  const entrada = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  // Guarda síncrona, como en el resto del censo. El botón no se deshabilita mientras sube: perdería el foco.
  const enMarcha = useRef(false)
  const campo = CAMPO[documento]

  const subir = async (original: File | undefined) => {
    if (!original || enMarcha.current) return
    enMarcha.current = true
    setSubiendo(true)
    try {
      const listo = await prepararDocumento(campo, original)
      if ('aviso' in listo) onError(`${documento === 'foto' ? 'La foto' : 'La partida'}: ${listo.aviso.charAt(0).toLowerCase()}${listo.aviso.slice(1)}`)
      else onGuardado(await subirDocumentoDelCenso(ficha.id, documento, listo.fichero), HECHO[documento])
    } catch (e: unknown) {
      onError(e instanceof Error && e.message ? e.message : 'No se ha podido subir el documento.')
    } finally {
      enMarcha.current = false
      setSubiendo(false)
    }
  }

  return {
    subiendo,
    abrir: () => { if (!enMarcha.current) entrada.current?.click() },
    entrada: (
      <input
        ref={entrada} type="file" hidden tabIndex={-1}
        accept={DOCUMENTOS_ALTA[campo].extensiones.join(',')}
        aria-label={`Fichero: ${documento === 'foto' ? 'foto' : 'partida de bautismo'} de ${ficha.nombre} ${ficha.apellidos}`}
        onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = '' }}
      />
    ),
  }
}

/** La foto, que se amplía al pulsarla; sin ella, el hueco, que la sube. */
export function FotoDelHermano(props: Props) {
  const { ficha, puedeSubir } = props
  const { subiendo, abrir, entrada } = useSubida('foto', props)
  const [ampliada, setAmpliada] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)
  const nombre = `${ficha.nombre} ${ficha.apellidos}`
  const url = ficha.foto ? urlDocumentoPrivado(ficha.foto) : null
  // El nombre está en la ficha pero el fichero no llega: el hueco, no el icono de imagen rota.
  const noCarga = url !== null && fallo === url
  const seVe = url !== null && !noCarga
  const falta = noCarga ? 'La foto no se puede abrir' : 'Sin foto'

  const hueco = (
    <>
      {subiendo ? <CircularProgress size={26} color="inherit" aria-hidden="true" /> : <PersonOutlinedIcon aria-hidden="true" sx={{ fontSize: 30 }} />}
      <span>{subiendo ? 'Subiendo…' : falta}</span>
      {puedeSubir && !subiendo && <Box component="span" sx={{ textDecoration: 'underline' }}>Subir</Box>}
    </>
  )
  const caja = {
    flexShrink: 0, width: 84, height: 104, borderRadius: 1, overflow: 'hidden', p: 0.5, gap: 0.25,
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    fontSize: 12, lineHeight: 1.25, textAlign: 'center', fontFamily: 'inherit',
    color: SUPERFICIES_CMS.avisoTexto, border: '1px dashed', borderColor: SUPERFICIES_CMS.avisoTexto,
  } as const

  return (
    <>
      {entrada}
      {/* El mismo botón con foto y sin ella: al subirla, el foco se queda aquí. */}
      {seVe || puedeSubir ? (
        <ButtonBase
          onClick={() => (seVe ? setAmpliada(true) : abrir())}
          aria-label={subiendo ? `Subiendo la foto de ${nombre}` : seVe ? `Ver en grande la foto de ${nombre}` : `${falta}. Subir la foto de ${nombre}`}
          sx={{
            ...caja, ...(seVe && { border: 0, p: 0, backgroundColor: 'action.selected' }),
            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: 2 },
          }}
        >
          {seVe && !subiendo
            ? <Box component="img" src={url} alt="" onError={() => setFallo(url)} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : hueco}
        </ButtonBase>
      ) : <Box sx={caja}>{hueco}</Box>}

      <Dialog open={ampliada && seVe} onClose={() => setAmpliada(false)} aria-labelledby="foto-del-hermano" maxWidth="md">
        <DialogTitle id="foto-del-hermano">{nombre}</DialogTitle>
        <DialogContent sx={{ display: 'grid', placeItems: 'center' }}>
          {seVe && <Box component="img" src={url} alt={`Foto de ${nombre}`} onError={() => setFallo(url)} sx={{ maxWidth: '100%', maxHeight: '65vh', borderRadius: 1 }} />}
        </DialogContent>
        <DialogActions>
          {puedeSubir && <Button onClick={() => { setAmpliada(false); abrir() }}>Cambiar foto</Button>}
          <Button onClick={() => setAmpliada(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

/** «Partida de bautismo subida · Ver», o «Falta la partida de bautismo · Subir». `conCambiar`, en la pantalla de edición. */
export function PartidaDeBautismo({ conCambiar = false, ...props }: Props & { conCambiar?: boolean }) {
  const { ficha, puedeSubir } = props
  const { subiendo, abrir, entrada } = useSubida('certificado-bautismo', props)
  const nombre = `${ficha.nombre} ${ficha.apellidos}`
  const tiene = Boolean(ficha.certificadoBautismo)
  // «Subir» desaparece al terminar: el foco pasa a «Ver», que ocupa su sitio.
  const ver = useRef<HTMLAnchorElement>(null)
  const pedida = useRef(false)
  useEffect(() => {
    if (tiene && pedida.current) ver.current?.focus()
    pedida.current = false
  }, [tiene])

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', fontSize: 14 }}>
      {entrada}
      {tiene ? (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, fontWeight: 600 }}>
          <CheckCircleOutlinedIcon aria-hidden="true" sx={{ fontSize: 19, color: 'success.main' }} />
          Partida de bautismo subida
        </Box>
      ) : (
        <Box component="span" sx={{ px: 1, py: 0.5, borderRadius: 1, fontWeight: 600, color: SUPERFICIES_CMS.avisoTexto, backgroundColor: SUPERFICIES_CMS.pillPendiente }}>
          Falta la partida de bautismo
        </Box>
      )}
      {tiene && (
        <Button
          ref={ver} component="a" href={urlDocumentoPrivado(ficha.certificadoBautismo!)} target="_blank" rel="noopener"
          aria-label={`Ver la partida de bautismo de ${nombre}`} sx={BOTON_DE_FICHA}
        >
          Ver
        </Button>
      )}
      {puedeSubir && (!tiene || conCambiar) && (
        <Button
          variant="outlined" onClick={() => { pedida.current = !tiene; abrir() }} sx={BOTON_DE_FICHA}
          aria-label={`${subiendo ? 'Subiendo' : tiene ? 'Cambiar' : 'Subir'} la partida de bautismo de ${nombre}`}
        >
          {subiendo ? 'Subiendo…' : tiene ? 'Cambiar' : 'Subir'}
        </Button>
      )}
    </Box>
  )
}

/** Los dos documentos arriba de «Editar ficha». Se guardan al subirlos, sin pasar por «Guardar». */
export function DocumentosAlEditar(props: Omit<Props, 'onGuardado' | 'onError'> & { onGuardado: (cambio: DocumentoGuardado) => void }) {
  const [aviso, setAviso] = useState<{ error: boolean; texto: string } | null>(null)
  const piezas: Props = {
    ...props,
    onGuardado: (cambio, texto) => { props.onGuardado(cambio); setAviso({ error: false, texto }) },
    onError: (texto) => setAviso({ error: true, texto }),
  }
  return (
    <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
      <FotoDelHermano {...piezas} />
      <Box sx={{ display: 'grid', gap: 1, minWidth: 0 }}>
        <PartidaDeBautismo {...piezas} conCambiar />
        <Typography variant="body2" color="text.secondary">
          La foto y la partida se guardan al subirlas, sin pulsar «Guardar». Para cambiar la foto, ábrela.
        </Typography>
        <Typography role={aviso?.error ? 'alert' : 'status'} variant="body2" sx={{ fontWeight: 600, color: aviso?.error ? 'error.main' : 'text.primary' }}>
          {aviso?.texto}
        </Typography>
      </Box>
    </Box>
  )
}
