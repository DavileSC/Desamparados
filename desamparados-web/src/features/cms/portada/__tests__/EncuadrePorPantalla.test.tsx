import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import EncuadrePorPantalla from '../EncuadrePorPantalla'

const foto = '/images/hero-1920.webp'

describe('el encuadre de una foto de la cabecera en cada pantalla', () => {
  it('empieza en el PC, centrada como siempre, y las flechas la ajustan sin tocar las otras pantallas', () => {
    const onCambio = vi.fn()
    render(<EncuadrePorPantalla url={foto} valor={{ movil: { x: 60, y: 50 } }} onCambio={onCambio} />)
    const marco = screen.getByRole('slider', { name: 'Encuadre en el PC' })
    expect(marco).toHaveAttribute('aria-valuetext', '50 % desde la izquierda, 50 % desde arriba')
    expect(screen.getByText('Sin ajustar: centrada, como siempre.')).toBeInTheDocument()
    fireEvent.keyDown(marco, { key: 'ArrowUp' })
    expect(onCambio).toHaveBeenCalledWith({ movil: { x: 60, y: 50 }, pc: { x: 50, y: 48 } })
  })

  it('cada pestaña enseña lo suyo, y una pantalla ajustada puede volver a como siempre', () => {
    const onCambio = vi.fn()
    render(<EncuadrePorPantalla url={foto} valor={{ pc: { x: 50, y: 20 }, movil: { x: 60, y: 50 } }} onCambio={onCambio} />)
    // La pestaña ajustada lo dice también al lector de pantalla.
    fireEvent.click(screen.getByRole('button', { name: 'Móvil, ajustada' }))
    expect(screen.getByRole('slider', { name: 'Encuadre en el móvil' })).toHaveAttribute('aria-valuenow', '60')
    expect(screen.getByTestId('vista-pantalla')).toHaveStyle({ objectPosition: '60% 50%' })
    fireEvent.click(screen.getByRole('button', { name: 'Dejarla como siempre' }))
    expect(onCambio).toHaveBeenCalledWith({ pc: { x: 50, y: 20 } })
  })

  it('la tableta sin ajustar está donde estaba la del móvil de siempre (35 %)', () => {
    render(<EncuadrePorPantalla url={foto} onCambio={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tableta' }))
    expect(screen.getByRole('slider', { name: 'Encuadre en la tableta' })).toHaveAttribute('aria-valuenow', '35')
    expect(screen.getByText('Sin ajustar: como siempre.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Dejarla como siempre' })).not.toBeInTheDocument()
  })
})
