import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { renderWithProviders } from '../../../../../test/test-utils'
import { FormularioDetalles } from '../nuevos'
import type { BloqueDetalles } from '../../../../../lib/api/contenido'

const INICIAL: BloqueDetalles = {
  tipo: 'detalles', titulo: '',
  detalles: [{ titulo: 'El rostro', texto: '', foto: { url: '/images/cabeceras/rostro.webp', alt: 'El rostro' } }],
}

/** Con el bloque en estado, como en el constructor, y a la vista lo que se guardaría. */
function Envoltorio({ inicial = INICIAL }: { inicial?: BloqueDetalles }) {
  const [bloque, setBloque] = useState(inicial)
  return (
    <>
      <FormularioDetalles bloque={bloque} onCambio={(cambios) => setBloque((b) => ({ ...b, ...cambios }))} />
      <output data-testid="guardado">{JSON.stringify(bloque.detalles[0].encuadre ?? null)}</output>
    </>
  )
}

describe('el encuadre de la foto de un detalle', () => {
  it('sin tocarlo no se guarda nada, y al elegir un punto queda en el detalle', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Envoltorio />)
    expect(screen.getByTestId('guardado')).toHaveTextContent('null')
    await user.click(screen.getByRole('button', { name: 'Encuadrar la foto' }))
    screen.getByRole('slider', { name: 'Horizontal' }).focus()
    await user.keyboard('{Home}')
    expect(JSON.parse(screen.getByTestId('guardado').textContent ?? '')).toEqual({ x: 0, y: 50 })
  })

  it('«Acercar» solo aparece en «una a una» y guarda el entero: 1,4× es 140', async () => {
    const user = userEvent.setup()
    const { unmount } = renderWithProviders(<Envoltorio />)
    await user.click(screen.getByRole('button', { name: 'Encuadrar la foto' }))
    expect(screen.queryByRole('slider', { name: 'Acercar' })).toBeNull()
    unmount()

    renderWithProviders(<Envoltorio inicial={{ ...INICIAL, presentacion: { tamano: 'unaAUna' } }} />)
    await user.click(screen.getByRole('button', { name: 'Encuadrar la foto' }))
    const acercar = screen.getByRole('slider', { name: 'Acercar' })
    expect(acercar).toHaveAttribute('aria-valuemin', '1')
    expect(acercar).toHaveAttribute('aria-valuemax', '3')
    acercar.focus()
    await user.keyboard('{ArrowRight>4/}')
    expect(JSON.parse(screen.getByTestId('guardado').textContent ?? '')).toMatchObject({ acercar: 140 })
    expect(screen.getByText('1,4×')).toBeInTheDocument()
    // Mover el punto no borra el zoom.
    screen.getByRole('slider', { name: 'Horizontal' }).focus()
    await user.keyboard('{Home}')
    expect(JSON.parse(screen.getByTestId('guardado').textContent ?? '')).toEqual({ x: 0, y: 50, acercar: 140 })
  })
})
