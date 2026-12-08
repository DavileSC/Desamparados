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
function Envoltorio() {
  const [bloque, setBloque] = useState(INICIAL)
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
})
