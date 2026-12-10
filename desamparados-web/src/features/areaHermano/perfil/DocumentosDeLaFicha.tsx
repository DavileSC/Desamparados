import { useEffect, useId, useRef, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import AddAPhotoOutlinedIcon from '@mui/icons-material/AddAPhotoOutlined'
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined'
import { subirDocumentoDeFicha, urlDocumentoDeFicha, type ApiProfile, type DocumentoDeFicha } from '../../../lib/api/perfil'
import { reducirFoto } from '../../../lib/reducirFoto'
import { DOCUMENTOS_ALTA } from '../../altas/public/schema'
import Apartado from './Apartado'
import { CLAVE_FICHAS } from './fichasDeLaCuenta'

/**
 * La foto y el certificado de bautismo de una ficha, que se piden en «Hazte
 * hermano» y que hasta ahora el hermano no podía ver ni cambiar. Mismas reglas
 * que el alta (`DOCUMENTOS_ALTA`): el servidor las vuelve a comprobar.
 */

const CAMPO = { foto: 'foto', 'certificado-bautismo': 'certificadoBautismo' } as const

/** Sube el fichero y vuelve a pedir las fichas: la lista trae el nombre nuevo, que es lo que cambia la dirección del documento. */
function useSubirDocumento(ficha: ApiProfile, documento: DocumentoDeFicha) {
  const queryClient = useQueryClient()
  const reglas = DOCUMENTOS_ALTA[CAMPO[documento]]
  const [aviso, setAviso] = useState<string | null>(null)
  const mutacion = useMutation({
    mutationFn: (fichero: File) => subirDocumentoDeFicha(ficha.id, documento, fichero),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_FICHAS }),
    onError: (e: unknown) => setAviso(e instanceof Error ? e.message : 'No se ha podido subir el documento.'),
  })

  /** Comprueba lo mismo que el servidor antes de mandar nada, y reduce las fotos grandes. */
  const elegir = async (original: File | undefined) => {
    if (!original) return
    setAviso(null)
    const nombre = original.name.toLowerCase()
    if (!(reglas.extensiones as readonly string[]).some((ext) => nombre.endsWith(ext))) {
      setAviso(`Tiene que ser ${reglas.tipos}.`)
      return
    }
    const fichero = await reducirFoto(original)
    if (fichero.size > reglas.megas * 1024 * 1024) {
      setAviso(`Pesa más de ${reglas.megas} MB.`)
      return
    }
    mutacion.mutate(fichero)
  }
  return { subiendo: mutacion.isPending, hecho: mutacion.isSuccess && !mutacion.isPending, aviso, elegir, reglas }
}

/** El `<input type=file>` escondido y el botón que lo abre; el foco vuelve al botón al terminar. */
function BotonDeSubida({ texto, etiqueta, aceptar, subiendo, onFichero }: {
  texto: string; etiqueta: string; aceptar: string; subiendo: boolean; onFichero: (f: File | undefined) => void
}) {
  const entrada = useRef<HTMLInputElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const id = useId()
  // Deshabilitado mientras sube, el botón pierde el foco: al terminar vuelve a él.
  const eraSubiendo = useRef(false)
  useEffect(() => {
    if (eraSubiendo.current && !subiendo) boton.current?.focus()
    eraSubiendo.current = subiendo
  }, [subiendo])
  return (
    <>
      <input
        ref={entrada} id={id} type="file" accept={aceptar} hidden tabIndex={-1} aria-label={`Fichero: ${etiqueta}`}
        onChange={(e) => { onFichero(e.target.files?.[0]); e.target.value = '' }}
      />
      <Button
        ref={boton} variant="outlined" size="small" disabled={subiendo} aria-label={etiqueta}
        startIcon={subiendo ? <CircularProgress size={16} color="inherit" aria-hidden="true" /> : <AddAPhotoOutlinedIcon />}
        onClick={() => entrada.current?.click()}
        sx={{ color: 'text.primary', borderColor: 'rgba(204, 196, 201, 0.32)', textTransform: 'none', letterSpacing: 0, fontWeight: 600, minHeight: 40 }}
      >
        {subiendo ? 'Subiendo…' : texto}
      </Button>
    </>
  )
}

/** Apartado «Foto» de los datos personales: la miniatura, o un hueco, y el botón. */
export function ApartadoFoto({ ficha }: { ficha: ApiProfile }) {
  const { subiendo, hecho, aviso, elegir, reglas } = useSubirDocumento(ficha, 'foto')
  const [fallo, setFallo] = useState<string | null>(null)
  const url = urlDocumentoDeFicha(ficha.id, 'foto', ficha.foto)
  // Si la imagen no llega (borrada del disco), se enseña el hueco en vez del icono de imagen rota.
  const hayFoto = Boolean(ficha.foto) && fallo !== url
  const nombre = `${ficha.nombre} ${ficha.primerApellido ?? ''}`.trim()

  return (
    <Apartado
      titulo="Foto"
      editando={false}
      candado={undefined}
      vista={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5, flexWrap: 'wrap' }}>
          <Box sx={{
            width: 96, height: 120, flexShrink: 0, borderRadius: 1, overflow: 'hidden',
            display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,255,255,0.06)', border: '1px solid rgba(204, 196, 201, 0.2)',
          }}>
            {hayFoto
              ? <Box component="img" src={url} alt={`Foto de ${nombre}`} onError={() => setFallo(url)} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <PersonOutlinedIcon aria-hidden="true" sx={{ fontSize: 44, color: 'text.disabled' }} />}
          </Box>
          <Box sx={{ display: 'grid', gap: 1, justifyItems: 'start' }}>
            <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
              {hayFoto ? 'Es la foto de tu ficha.' : 'Esta ficha aún no tiene foto.'} {reglas.ayuda} Hasta {reglas.megas} MB.
            </Typography>
            <BotonDeSubida
              texto={hayFoto ? 'Cambiar foto' : 'Poner foto'}
              etiqueta={`${hayFoto ? 'Cambiar foto' : 'Poner foto'} de ${nombre}`}
              aceptar={reglas.extensiones.join(',')} subiendo={subiendo} onFichero={(f) => void elegir(f)}
            />
            {aviso && <Alert severity="error" sx={{ width: '100%' }}>{aviso}</Alert>}
            {hecho && !aviso && <Typography role="status" sx={{ fontSize: 13.5, color: 'success.light' }}>Foto guardada.</Typography>}
          </Box>
        </Box>
      }
    />
  )
}

/** «Certificado subido · Ver · Cambiar», o «Subir certificado»: va en el apartado del bautismo. */
export function CertificadoDeBautismo({ ficha }: { ficha: ApiProfile }) {
  const { subiendo, hecho, aviso, elegir, reglas } = useSubirDocumento(ficha, 'certificado-bautismo')
  const tiene = Boolean(ficha.certificadoBautismo)
  const nombre = `${ficha.nombre} ${ficha.primerApellido ?? ''}`.trim()

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
      {tiene && <Typography component="span" sx={{ fontSize: 15 }}>Certificado subido</Typography>}
      {tiene && (
        <Button
          component="a" size="small" target="_blank" rel="noopener noreferrer"
          href={urlDocumentoDeFicha(ficha.id, 'certificado-bautismo', ficha.certificadoBautismo)}
          aria-label={`Ver el certificado de bautismo de ${nombre}`}
          sx={{ textTransform: 'none', letterSpacing: 0, fontWeight: 600, minHeight: 40 }}
        >
          Ver
        </Button>
      )}
      <BotonDeSubida
        texto={tiene ? 'Cambiar' : 'Subir certificado'}
        etiqueta={`${tiene ? 'Cambiar el certificado' : 'Subir certificado'} de bautismo de ${nombre}`}
        aceptar={reglas.extensiones.join(',')} subiendo={subiendo} onFichero={(f) => void elegir(f)}
      />
      {aviso && <Alert severity="error" sx={{ width: '100%' }}>{aviso}</Alert>}
      {hecho && !aviso && <Typography role="status" sx={{ width: '100%', fontSize: 13.5, color: 'success.light' }}>Certificado guardado.</Typography>}
    </Box>
  )
}
