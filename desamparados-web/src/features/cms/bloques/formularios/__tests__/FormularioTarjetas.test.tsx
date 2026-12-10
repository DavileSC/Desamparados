import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { renderWithProviders } from '../../../../../test/test-utils'
import { FormularioTarjetas } from '../listas'
import type { BloqueTarjetas } from '../../../../../lib/api/contenido'

const CON_FOTO: BloqueTarjetas = {
  tipo: 'tarjetas', titulo: '',
  tarjetas: [{ titulo: 'Retiro', descripcion: '', enlace: '', foto: '/images/cabeceras/retiro.webp', fotoAlt: 'El retiro' }],
}

/** Con el bloque en estado, como en el constructor, y a la vista lo que se guardaría. */
function Envoltorio({ inicial = CON_FOTO }: { inicial?: BloqueTarjetas }) {
  const [bloque, setBloque] = useState(inicial)
  return (
    <>
      <FormularioTarjetas bloque={bloque} onCambio={(cambios) => setBloque((b) => ({ ...b, ...cambios }))} />
      <output data-testid="guardado">{JSON.stringify(bloque.tarjetas[0].encuadre ?? null)}</output>
    </>
  )
}

describe('el encuadre de la foto de una tarjeta', () => {
  it('sin tocarlo no se guarda nada; al acercar queda el entero y mover el punto no lo borra', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Envoltorio />)
    expect(screen.getByTestId('guardado')).toHaveTextContent('null')
    await user.click(screen.getByRole('button', { name: 'Encuadrar la foto' }))
    const acercar = screen.getByRole('slider', { name: 'Acercar' })
    acercar.focus()
    await user.keyboard('{ArrowRight>4/}')
    expect(JSON.parse(screen.getByTestId('guardado').textContent ?? '')).toEqual({ x: 50, y: 50, acercar: 140 })
    screen.getByRole('slider', { name: 'Horizontal' }).focus()
    await user.keyboard('{Home}')
    expect(JSON.parse(screen.getByTestId('guardado').textContent ?? '')).toEqual({ x: 0, y: 50, acercar: 140 })
  })

  it('una tarjeta sin foto no ofrece encuadrar', () => {
    renderWithProviders(<Envoltorio inicial={{ ...CON_FOTO, tarjetas: [{ titulo: 'Retiro', descripcion: '', enlace: '' }] }} />)
    expect(screen.queryByRole('button', { name: 'Encuadrar la foto' })).toBeNull()
  })
})
