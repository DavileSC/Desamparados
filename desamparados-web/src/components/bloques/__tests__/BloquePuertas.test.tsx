import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import BloquePuertas from '../BloquePuertas'
import type { BloquePuertas as Datos, Puerta } from '../../../lib/api/contenido'

// El teléfono de Secretaría: el del ejemplo es null, y aquí hace falta un móvil y un fijo.
const contacto = vi.hoisted(() => ({ telefono: null as string | null }))
vi.mock('../../../hooks/useContacto', async (original) => ({
  ...await original<typeof import('../../../hooks/useContacto')>(),
  useContacto: () => ({ secretaria: { telefono: contacto.telefono, email: null, horario: null } }),
}))

const PUERTA: Puerta = {
  ceja: 'Si lo necesitas', titulo: 'Necesito ayuda', texto: 'Acude a Cáritas.',
  datos: [{ etiqueta: 'Despacho', valor: 'Martes y viernes', nota: '18:00 – 20:00', copiable: false }],
  boton: 'Cómo llegar', enlace: '/contacto',
}
const bloque = (segunda: Partial<Puerta>): Datos => ({ tipo: 'puertas', titulo: '', puertas: [PUERTA, { ...PUERTA, titulo: 'Quiero ayudar', ...segunda }] })

describe('BloquePuertas', () => {
  it('pinta las dos puertas con sus datos y su botón', () => {
    renderWithProviders(<BloquePuertas bloque={bloque({})} />)
    expect(screen.getByRole('heading', { name: 'Necesito ayuda' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Quiero ayudar' })).toBeInTheDocument()
    expect(screen.getAllByText('Martes y viernes')).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: /Cómo llegar/ })[0]).toHaveAttribute('href', '/contacto')
  })

  it('un dato sin valor no sale: el donativo espera sin dejar hueco', () => {
    renderWithProviders(<BloquePuertas bloque={bloque({ datos: [{ etiqueta: 'Donativo', valor: '', nota: '', copiable: true }] })} />)
    expect(screen.queryByText('Donativo')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Copiar/ })).not.toBeInTheDocument()
  })

  it('un dato copiable lleva su botón, que copia el valor', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderWithProviders(<BloquePuertas bloque={bloque({ datos: [{ etiqueta: 'Donativo', valor: 'ES00 1234', nota: '', copiable: true }] })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copiar donativo' }))
    expect(writeText).toHaveBeenCalledWith('ES00 1234')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Donativo: copiado' })).toBeInTheDocument())
  })

  it('un botón sin destino válido no se pinta', () => {
    renderWithProviders(<BloquePuertas bloque={bloque({ boton: 'Escríbenos', enlace: '/no-existe' })} />)
    expect(screen.queryByRole('link', { name: /Escríbenos/ })).not.toBeInTheDocument()
  })

  it('con WhatsApp, un segundo botón al móvil de Secretaría; con un fijo, no sale', () => {
    contacto.telefono = '644 900 167'
    const { unmount } = renderWithProviders(<BloquePuertas bloque={bloque({ whatsapp: true })} />)
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/34644900167')
    unmount()
    contacto.telefono = '952 123 456'
    renderWithProviders(<BloquePuertas bloque={bloque({ whatsapp: true })} />)
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument()
  })
})
