import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import VentanaContacto from '../VentanaContacto'

afterEach(() => { vi.unstubAllGlobals() })

const respuesta = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

describe('VentanaContacto', () => {
  it('Enviar no se activa con un mensaje corto', async () => {
    const user = userEvent.setup()
    renderWithProviders(<VentanaContacto abierta onCerrar={() => {}} />)
    await user.type(await screen.findByLabelText('Asunto'), 'Cuota')
    await user.type(screen.getByLabelText('Mensaje'), 'Hola')
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
    await user.type(screen.getByLabelText('Mensaje'), ' y gracias por todo')
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled()
  })

  it('al enviar manda solo asunto y mensaje, y dice que Secretaría lo ha recibido', async () => {
    const user = userEvent.setup()
    const simulado = vi.fn().mockResolvedValue(respuesta({ message: 'Mensaje enviado.' }))
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<VentanaContacto abierta onCerrar={() => {}} />)
    await user.type(await screen.findByLabelText('Asunto'), '  Cuota ')
    await user.type(screen.getByLabelText('Mensaje'), 'Quería preguntar por la cuota.')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Mensaje enviado')).toBeInTheDocument()
    expect(screen.getByText('Secretaría lo ha recibido y te contestará a tu correo.')).toBeInTheDocument()
    const [url, opciones] = simulado.mock.calls.find(([u]) => String(u).includes('/hermanos/escribir-a-secretaria'))!
    expect(String(url)).toContain('/hermanos/escribir-a-secretaria')
    expect(JSON.parse(opciones.body as string)).toEqual({ asunto: 'Cuota', mensaje: 'Quería preguntar por la cuota.' })
  })

  it('si falla, enseña el mensaje del servidor y conserva lo escrito', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ message: 'Has enviado varios mensajes seguidos. Espera unos minutos e inténtalo de nuevo.' }, 429)))
    renderWithProviders(<VentanaContacto abierta onCerrar={() => {}} />)
    await user.type(await screen.findByLabelText('Asunto'), 'Cuota')
    await user.type(screen.getByLabelText('Mensaje'), 'Quería preguntar por la cuota.')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Has enviado varios mensajes seguidos')
    expect(screen.getByLabelText('Asunto')).toHaveValue('Cuota')
    expect(screen.getByLabelText('Mensaje')).toHaveValue('Quería preguntar por la cuota.')
  })
})
