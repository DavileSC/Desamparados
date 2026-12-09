import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FondoDelMenuMovil from '../FondoDelMenuMovil'

const FOTO = '/storage/public/0123456789abcdef0123456789abcdef.webp'
const CABECERA = '/storage/public/fedcba9876543210fedcba9876543210.webp'

describe('FondoDelMenuMovil', () => {
  it('sin foto, ofrece subirla, no pide encuadre y la vista usa la de la cabecera', () => {
    const { container } = render(
      <FondoDelMenuMovil menu={{ opacidad: 97, foto: '' }} onCambio={() => {}} fotoDeCabecera={CABECERA} />,
    )
    expect(screen.getByRole('button', { name: /Subir foto/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Quitar foto' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('marco-encuadre')).not.toBeInTheDocument()
    expect(container.querySelector('img')).toHaveAttribute('src', CABECERA)
  })

  it('con foto, la vista usa la del menú con su encuadre, y se puede quitar', async () => {
    const onCambio = vi.fn()
    const { container } = render(
      <FondoDelMenuMovil menu={{ opacidad: 97, foto: FOTO, encuadre: { x: 20, y: 80 } }} onCambio={onCambio} fotoDeCabecera={CABECERA} />,
    )
    // La primera imagen es la miniatura del selector; la vista previa lleva el encuadre.
    const vista = [...container.querySelectorAll('img')].find((i) => i.style.objectPosition === '20% 80%' || getComputedStyle(i).objectPosition === '20% 80%')
    expect(vista).toBeDefined()
    expect(vista).toHaveAttribute('src', FOTO)
    expect(screen.getByTestId('marco-encuadre')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Quitar foto' }))
    expect(onCambio).toHaveBeenCalledWith({ foto: '' })
  })

  it('mover el encuadre avisa solo del encuadre', async () => {
    const onCambio = vi.fn()
    render(<FondoDelMenuMovil menu={{ opacidad: 97, foto: FOTO, encuadre: { x: 50, y: 50 } }} onCambio={onCambio} />)
    const horizontal = screen.getByRole('slider', { name: 'Horizontal' })
    horizontal.focus()
    await userEvent.setup().keyboard('{ArrowRight}')
    expect(onCambio).toHaveBeenCalledWith({ encuadre: { x: 51, y: 50 } })
  })
})
