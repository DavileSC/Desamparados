import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import AltaEnMesa from '../AltaEnMesa'

type Llamada = { url: string; cuerpo: Record<string, unknown> }

/** Apunta lo que se manda y responde como el servidor a un alta. */
function servidor() {
  const llamadas: Llamada[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    llamadas.push({ url: String(url), cuerpo: init.body ? JSON.parse(init.body as string) : {} })
    return new Response(JSON.stringify({ id: 7, numeroHermano: 412, nombre: 'Lucía', apellidos: 'Vega' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  return llamadas
}

const montar = () => renderWithProviders(<AltaEnMesa onHecha={vi.fn()} onCancelar={vi.fn()} salida="semana-santa" />)

async function rellenarPersona(user: ReturnType<typeof userEvent.setup>, nacimiento: string) {
  await user.type(screen.getByRole('textbox', { name: /^Nombre/ }), 'Lucía')
  await user.type(screen.getByRole('textbox', { name: /^Primer apellido/ }), 'Vega')
  fireEvent.change(screen.getByLabelText(/^Nacimiento/), { target: { value: nacimiento } })
}

async function elegirDocumento(user: ReturnType<typeof userEvent.setup>, dentro: HTMLElement, tipo: string) {
  await user.click(within(dentro).getByRole('combobox', { name: 'Documento' }))
  await user.click(screen.getByRole('option', { name: tipo }))
}

describe('AltaEnMesa', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('da de alta a un adulto con NIE: el número viaja con su tipo', async () => {
    const user = userEvent.setup()
    const llamadas = servidor()
    const { container } = montar()
    await rellenarPersona(user, '1990-03-01')
    await elegirDocumento(user, container, 'NIE')
    await user.type(screen.getByRole('textbox', { name: /^Número/ }), 'x1234567l')
    await user.type(screen.getByRole('textbox', { name: /^Teléfono/ }), '600111222')
    await user.type(screen.getByRole('textbox', { name: /^Correo/ }), 'lucia@ejemplo.invalido')
    await user.click(screen.getByRole('button', { name: 'Dar de alta' }))

    const alta = await vi.waitFor(() => {
      expect(llamadas).toHaveLength(1)
      return llamadas[0]
    })
    expect(alta.url).toContain('/procesion/admin/mesa/personas')
    expect(alta.cuerpo).toMatchObject({ tipoDocumento: 'NIE', dni: 'X1234567L' })
  })

  it('un número que no vale para su tipo se marca y no deja dar de alta', async () => {
    // Un pasaporte escrito con «DNI» puesto: antes llegaba al servidor y
    // volvía con un error que en la mesa nadie entendía.
    const user = userEvent.setup()
    servidor()
    montar()
    await rellenarPersona(user, '1990-03-01')
    await user.type(screen.getByRole('textbox', { name: /^Número/ }), 'AB123456')
    await user.type(screen.getByRole('textbox', { name: /^Teléfono/ }), '600111222')
    await user.type(screen.getByRole('textbox', { name: /^Correo/ }), 'lucia@ejemplo.invalido')

    expect(screen.getByText(/revisa el dni/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dar de alta' })).toBeDisabled()
  })

  it('un menor sin documento con un tutor nuevo con pasaporte', async () => {
    const user = userEvent.setup()
    const llamadas = servidor()
    montar()
    await user.click(screen.getByRole('button', { name: 'Menor de edad' }))
    await rellenarPersona(user, '2016-06-10')
    await user.click(screen.getByRole('button', { name: 'El tutor no está en el censo' }))

    // La rejilla del tutor: la caja que envuelve su nombre está dentro de ella.
    const tutor = screen.getByRole('textbox', { name: /^Nombre del tutor/ }).closest('.MuiBox-root')!.parentElement!
    await user.type(within(tutor).getByRole('textbox', { name: /^Nombre del tutor/ }), 'Ana')
    await user.type(within(tutor).getByRole('textbox', { name: /^Primer apellido/ }), 'Vega')
    await elegirDocumento(user, tutor, 'Pasaporte')
    await user.type(within(tutor).getByRole('textbox', { name: /^Número/ }), 'p 1234567')
    await user.type(within(tutor).getByRole('textbox', { name: /^Teléfono/ }), '600333444')
    await user.type(within(tutor).getByRole('textbox', { name: /^Correo/ }), 'ana@ejemplo.invalido')
    await user.click(screen.getByRole('button', { name: 'Dar de alta' }))

    const { cuerpo } = await vi.waitFor(() => {
      expect(llamadas).toHaveLength(1)
      return llamadas[0]
    })
    // El menor no tiene documento: ni número ni un tipo suelto.
    expect(cuerpo).not.toHaveProperty('dni')
    expect(cuerpo).not.toHaveProperty('tipoDocumento')
    expect(cuerpo.tutorNuevo).toMatchObject({ tipoDocumento: 'PASAPORTE', dni: 'P1234567' })
  })
})
