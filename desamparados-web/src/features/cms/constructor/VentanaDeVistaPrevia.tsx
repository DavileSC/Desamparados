import { useCallback, useEffect, useState } from 'react'
import { Box, CircularProgress, Stack, Typography } from '@mui/material'
import { Helmet } from 'react-helmet-async'
import { useParams } from 'react-router-dom'
import VistaEnVivo from './VistaEnVivo'
import { esMensaje, type Mensaje } from './mensajes'
import type { PaginaDeBloques } from '../../../lib/api/contenido'

/**
 * La ventana de vista previa del constructor: la página a tamaño de verdad,
 * aparte, para que el editor tenga la pantalla entera.
 *
 * Hace de intermediaria: recibe del constructor (la ventana que la abrió) el
 * documento que se está escribiendo y se lo pasa a la vista de dentro, y le
 * devuelve al constructor el bloque que se pulsa aquí.
 */
export default function VentanaDeVistaPrevia() {
  const { slug = '' } = useParams()
  const [borrador, setBorrador] = useState<{ documento: PaginaDeBloques; seleccionado: number | null } | null>(null)
  const [sinEditor, setSinEditor] = useState(false)

  useEffect(() => {
    const editor = window.opener as Window | null
    // Abierta a mano, o recargada con el editor ya cerrado: no hay de dónde sacar la página.
    if (!editor || editor.closed) { setSinEditor(true); return }
    const oir = (evento: MessageEvent) => {
      if (evento.origin !== window.location.origin || evento.source !== editor || !esMensaje(evento.data)) return
      if (evento.data.tipo === 'desamparados:borrador') setBorrador({ documento: evento.data.documento, seleccionado: evento.data.seleccionado })
    }
    window.addEventListener('message', oir)
    const lista: Mensaje = { tipo: 'desamparados:lista' }
    editor.postMessage(lista, window.location.origin)
    return () => window.removeEventListener('message', oir)
  }, [])

  const alSeleccionar = useCallback((indice: number) => {
    const editor = window.opener as Window | null
    if (!editor || editor.closed) return
    const pulsado: Mensaje = { tipo: 'desamparados:pulsado', indice }
    editor.postMessage(pulsado, window.location.origin)
    // Que se vea el editor con el bloque abierto. El navegador puede no dejarlo, y no pasa nada.
    editor.focus()
  }, [])

  const titulo = borrador?.documento.cabecera.titulo || 'Página'

  return (
    <Box sx={{ height: '100vh', backgroundColor: '#121113', color: '#e8e0e4', overflow: 'hidden' }}>
      <Helmet><title>{`Vista previa · ${titulo}`}</title><meta name="robots" content="noindex" /></Helmet>
      {borrador ? (
        <VistaEnVivo slug={slug} documento={borrador.documento} seleccionado={borrador.seleccionado}
          onSeleccionar={alSeleccionar} alto="calc(100vh - 44px)" enVentana={{ titulo }} />
      ) : (
        <Stack role="status" spacing={1.5} sx={{ height: '100%', alignItems: 'center', justifyContent: 'center', px: 3, textAlign: 'center' }}>
          {sinEditor ? (
            <Typography>Esta ventana se abre desde el editor de la página, con el botón «Vista previa».</Typography>
          ) : (
            <>
              <CircularProgress size={28} color="inherit" aria-hidden />
              <Typography variant="body2">Esperando al editor…</Typography>
            </>
          )}
        </Stack>
      )}
    </Box>
  )
}
