import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import VentanaDeVistaPrevia from '../VentanaDeVistaPrevia'

const documento = { cabecera: { titulo: 'Parroquia', subtitulo: '', foto: '', fotoAlt: '' }, bloques: [] }

function montar() {
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/cms/vista-previa/parroquia/ventana']}>
        <Routes><Route path="/cms/vista-previa/:slug/ventana" element={<VentanaDeVistaPrevia />} /></Routes>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

afterEach(() => { vi.unstubAllGlobals() })

describe('la ventana de vista previa', () => {
  it('abierta sin el editor, dice desde dónde se abre', () => {
    vi.stubGlobal('opener', null)
    montar()
    expect(screen.getByText(/se abre desde el editor de la página/i)).toBeInTheDocument()
  })

  it('avisa al editor de que está lista y pinta lo que este le manda', async () => {
    // El editor es la ventana de un iframe: un MessageEvent solo admite ventanas de verdad como origen.
    const marco = document.body.appendChild(document.createElement('iframe'))
    const editor = marco.contentWindow!
    const recibir = vi.spyOn(editor, 'postMessage')
    vi.stubGlobal('opener', editor)
    montar()
    expect(recibir).toHaveBeenCalledWith({ tipo: 'desamparados:lista' }, window.location.origin)

    // Un mensaje de otra ventana no cuenta.
    fireEvent(window, new MessageEvent('message', { data: { tipo: 'desamparados:borrador', documento, seleccionado: null }, origin: window.location.origin, source: window }))
    expect(screen.getByText(/esperando al editor/i)).toBeInTheDocument()

    fireEvent(window, new MessageEvent('message', { data: { tipo: 'desamparados:borrador', documento, seleccionado: null }, origin: window.location.origin, source: editor }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Vista previa · Parroquia' })).toBeInTheDocument())
    expect(screen.getByTitle('Vista en vivo de la página')).toHaveAttribute('src', '/cms/vista-previa/parroquia')
    marco.remove()
  })
})
