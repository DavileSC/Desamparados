import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import SelectorDeFoco from '../SelectorDeFoco'

describe('SelectorDeFoco', () => {
  const foto = '/images/cabeceras/cera.webp'

  it('con el teclado, las flechas marcan el punto (desde el centro si no había) y Mayús salta de diez en diez', () => {
    const onCambio = vi.fn()
    renderWithProviders(<SelectorDeFoco foto={foto} foco={null} onCambio={onCambio} />)
    const marco = screen.getByRole('group', { name: 'Dónde está la cara' })
    fireEvent.keyDown(marco, { key: 'ArrowRight' })
    expect(onCambio).toHaveBeenLastCalledWith({ x: 51, y: 50 })
    fireEvent.keyDown(marco, { key: 'ArrowUp', shiftKey: true })
    expect(onCambio).toHaveBeenLastCalledWith({ x: 50, y: 40 })
  })

  it('dice dónde está el punto, pinta la franja de la barra y «Quitar el punto» lo borra', () => {
    const onCambio = vi.fn()
    renderWithProviders(<SelectorDeFoco foto={foto} foco={{ x: 62, y: 28 }} onCambio={onCambio} />)
    expect(screen.getByText('Marcado a 62 % del ancho y 28 % del alto.')).toBeInTheDocument()
    expect(screen.getAllByTestId('franja-de-la-barra')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar el punto' }))
    expect(onCambio).toHaveBeenCalledWith(null)
  })

  it('sin punto, el botón de quitar está desactivado', () => {
    renderWithProviders(<SelectorDeFoco foto={foto} foco={undefined} onCambio={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Quitar el punto' })).toBeDisabled()
  })
})
