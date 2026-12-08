import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../test/test-utils'
import BloqueTarjetas from '../BloqueTarjetas'

const tarjetas = (n: number) => Array.from({ length: n }, (_, i) => ({ titulo: `Tarjeta ${i + 1}`, descripcion: 'Texto.', enlace: '' }))
/** La celda de la rejilla que envuelve cada tarjeta, con las clases de columnas de MUI. */
const celdas = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.closest('.MuiGrid-root')!.className)

describe('BloqueTarjetas', () => {
  it('dos tarjetas se reparten la fila a medias, sin dejar un tercio vacío', () => {
    renderWithProviders(<BloqueTarjetas bloque={{ tipo: 'tarjetas', titulo: '', tarjetas: tarjetas(2) }} />)
    for (const clases of celdas()) {
      expect(clases).toContain('grid-md-6')
      expect(clases).not.toContain('grid-lg-4')
    }
  })

  it('tres o más van de tres en tres, y una sola ocupa la fila', () => {
    const { unmount } = renderWithProviders(<BloqueTarjetas bloque={{ tipo: 'tarjetas', titulo: '', tarjetas: tarjetas(5) }} />)
    for (const clases of celdas()) expect(clases).toContain('grid-lg-4')
    unmount()

    renderWithProviders(<BloqueTarjetas bloque={{ tipo: 'tarjetas', titulo: '', tarjetas: tarjetas(1) }} />)
    expect(celdas()[0]).toContain('grid-xs-12')
    expect(celdas()[0]).not.toContain('grid-md-6')
  })
})

describe('BloqueTarjetas con la foto al pulsar', () => {
  const santos = [
    { titulo: 'San Gabriel', descripcion: 'Texto de Gabriel.', enlace: '', etiqueta: '1838-1862', foto: '/uploads/a.webp', fotoAlt: 'Retrato de san Gabriel' },
    { titulo: 'Santa Gema', descripcion: 'Texto de Gema.', enlace: '', etiqueta: '1878-1903', foto: '/uploads/b.webp', fotoAlt: 'Retrato de santa Gema' },
    { titulo: 'Sin foto', descripcion: 'Texto sin foto.', enlace: '' },
  ]
  const bloque = (foto: 'alPulsar' | 'arriba') => ({ tipo: 'tarjetas' as const, titulo: '', tarjetas: santos, presentacion: { estilo: 'papel', foto } })

  it('pulsar la tarjeta abre la foto con la X, y la X la cierra y devuelve el foco', async () => {
    const usuario = userEvent.setup()
    renderWithProviders(<BloqueTarjetas bloque={bloque('alPulsar')} />)
    // Cerrada, la capa de la foto no se ve ni se alcanza.
    expect(screen.queryByRole('button', { name: 'Cerrar la foto' })).toBeNull()

    const abrir = screen.getByRole('button', { name: 'Ver la foto de San Gabriel' })
    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    await usuario.click(abrir)
    expect(abrir).toHaveAttribute('aria-expanded', 'true')
    const cerrar = screen.getByRole('button', { name: 'Cerrar la foto' })
    expect(cerrar).toHaveFocus()

    await usuario.click(cerrar)
    expect(screen.queryByRole('button', { name: 'Cerrar la foto' })).toBeNull()
    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    expect(abrir).toHaveFocus()
  })

  it('solo hay una abierta: abrir otra cierra la primera', async () => {
    const usuario = userEvent.setup()
    renderWithProviders(<BloqueTarjetas bloque={bloque('alPulsar')} />)
    const gabriel = screen.getByRole('button', { name: 'Ver la foto de San Gabriel' })
    const gema = screen.getByRole('button', { name: 'Ver la foto de Santa Gema' })
    await usuario.click(gabriel)
    await usuario.click(gema)
    expect(gabriel).toHaveAttribute('aria-expanded', 'false')
    expect(gema).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('button', { name: 'Cerrar la foto' })).toHaveLength(1)
  })

  it('Escape cierra la foto abierta', async () => {
    const usuario = userEvent.setup()
    renderWithProviders(<BloqueTarjetas bloque={bloque('alPulsar')} />)
    const abrir = screen.getByRole('button', { name: 'Ver la foto de San Gabriel' })
    await usuario.click(abrir)
    await usuario.keyboard('{Escape}')
    expect(abrir).toHaveAttribute('aria-expanded', 'false')
    expect(abrir).toHaveFocus()
  })

  it('una tarjeta sin foto no tiene botón y se queda como siempre', () => {
    renderWithProviders(<BloqueTarjetas bloque={bloque('alPulsar')} />)
    expect(screen.getAllByRole('button', { name: /^Ver la foto de/ })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Ver la foto de Sin foto' })).toBeNull()
    expect(screen.getByText('Texto sin foto.')).toBeInTheDocument()
  })

  it('con la foto arriba (lo de siempre) la foto se ve y no hay botones', () => {
    renderWithProviders(<BloqueTarjetas bloque={bloque('arriba')} />)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByAltText('Retrato de san Gabriel')).toBeInTheDocument()
  })

  it('si la tarjeta tiene enlace, el título sigue siendo un enlace dentro del texto', () => {
    const conEnlace = { tipo: 'tarjetas' as const, titulo: '', presentacion: { foto: 'alPulsar' }, tarjetas: [{ ...santos[0], enlace: '/' }] }
    renderWithProviders(<BloqueTarjetas bloque={conEnlace} />)
    expect(screen.getByRole('link', { name: 'San Gabriel' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('button', { name: 'Ver la foto de San Gabriel' })).toBeInTheDocument()
  })
})
