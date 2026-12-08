import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import BloqueCronologia from '../BloqueCronologia'
import type { BloqueCronologia as Datos, HitoHistoria } from '../../../lib/api/contenido'

const hito = (periodo: string, titulo: string): HitoHistoria => ({
  periodo, etiqueta: '', titulo, relato: `Relato de ${titulo}.\n\nSegundo párrafo.`, foto: { url: '', alt: '', pie: '' }, tono: 'ninguno',
})
const bloque: Datos = {
  tipo: 'cronologia', titulo: 'Nuestra historia', presentacion: { disposicion: 'unaAUna' },
  hitos: [hito('1972', 'Los orígenes'), hito('1981', 'El nuevo templo'), hito('Hoy', 'Nuestro carisma')],
}

describe('Cronología de una en una', () => {
  it('enseña un hito entero y, al lado, solo el siguiente al empezar', () => {
    renderWithProviders(<BloqueCronologia bloque={bloque} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Los orígenes' })).toBeInTheDocument()
    expect(screen.getByText('Segundo párrafo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Siguiente: 1981, El nuevo templo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Anterior:/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hito anterior' })).toBeDisabled()
    expect(screen.getByText('01')).toBeInTheDocument()
  })

  it('pasa con las flechas, con el raíl y con el teclado', async () => {
    renderWithProviders(<BloqueCronologia bloque={bloque} />)
    fireEvent.click(screen.getByRole('button', { name: 'Hito siguiente' }))
    expect(await screen.findByRole('heading', { level: 3, name: 'El nuevo templo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior: 1972, Los orígenes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1981: El nuevo templo' })).toHaveAttribute('aria-current', 'step')

    fireEvent.click(screen.getByRole('button', { name: 'Hoy: Nuestro carisma' }))
    expect(await screen.findByRole('heading', { level: 3, name: 'Nuestro carisma' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hito siguiente' })).toBeDisabled()

    fireEvent.keyDown(screen.getByRole('button', { name: 'Hito anterior' }), { key: 'ArrowLeft' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 3, name: 'El nuevo templo' })).toBeInTheDocument())
  })
})
