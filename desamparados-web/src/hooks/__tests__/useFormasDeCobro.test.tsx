import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../test/test-utils'
import { useFormasDeCobro } from '../useFormasDeCobro'

const TODAS = [
  { valor: 'EFECTIVO', etiqueta: 'Efectivo' },
  { valor: 'TARJETA', etiqueta: 'Tarjeta' },
  { valor: 'BIZUM', etiqueta: 'Bizum' },
  { valor: 'TRANSFERENCIA', etiqueta: 'Transferencia' },
]

function Formas() {
  const { filtrar, permitida } = useFormasDeCobro()
  return (
    <>
      <p>{filtrar(TODAS).map((m) => m.etiqueta).join(', ')}</p>
      <p>{permitida('DOMICILIACION') ? 'Se domicilia' : 'No se domicilia'}</p>
    </>
  )
}

describe('useFormasDeCobro', () => {
  it('con los módulos de cobro apagados queda solo el efectivo, y sin remesas no se domicilia', () => {
    renderWithProviders(<Formas />, { modulos: ['tienda'] })
    expect(screen.getByText('Efectivo')).toBeInTheDocument()
    expect(screen.getByText('No se domicilia')).toBeInTheDocument()
  })

  it('cada forma vuelve con su módulo', () => {
    renderWithProviders(<Formas />, { modulos: ['cobro-bizum', 'remesas'] })
    expect(screen.getByText('Efectivo, Bizum')).toBeInTheDocument()
    expect(screen.getByText('Se domicilia')).toBeInTheDocument()
  })
})
