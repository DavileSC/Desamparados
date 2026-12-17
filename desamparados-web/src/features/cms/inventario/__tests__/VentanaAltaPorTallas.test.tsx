import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import VentanaAltaPorTallas from '../VentanaAltaPorTallas'

const json = (cuerpo: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } }))

const ULTIMAS = [{ talla: 'M', ultimo: 40, total: 40 }, { talla: 'S', ultimo: 12, total: 11 }]

function montar(extra?: (url: string, init?: RequestInit) => Promise<Response> | undefined) {
  const onCreado = vi.fn()
  const fetchSimulado = vi.fn((url: string, init?: RequestInit) => extra?.(String(url), init) ?? json(ULTIMAS))
  vi.stubGlobal('fetch', fetchSimulado)
  renderWithProviders(<VentanaAltaPorTallas abierto onCerrar={() => undefined} onCreado={onCreado} />)
  return { onCreado, fetchSimulado }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('VentanaAltaPorTallas', () => {
  it('abre con una sola línea, el botón apagado y dice qué numeración se crea', async () => {
    const user = userEvent.setup()
    montar()
    expect(await screen.findByLabelText('Cuántas')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Cuántas')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Añadir' })).toBeDisabled()

    await user.type(screen.getByLabelText('Cuántas'), '30')
    expect(await screen.findByText(/Hasta el 40 · se crean M-41 a M-70/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Añadir 30 túnicas' })).toBeEnabled()
  })

  it('«+ Añadir otra talla» suma una línea con otra talla, que se quita con la ×', async () => {
    const user = userEvent.setup()
    montar()
    await screen.findByLabelText('Cuántas')
    await user.click(screen.getByRole('button', { name: '+ Añadir otra talla' }))
    expect(screen.getAllByLabelText('Cuántas')).toHaveLength(2)
    // La primera línea no se quita; la segunda sí.
    expect(screen.getAllByRole('button', { name: /quitar la talla/i })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /quitar la talla/i }))
    expect(screen.getAllByLabelText('Cuántas')).toHaveLength(1)
  })

  it('una talla ya elegida no sale en las demás líneas', async () => {
    const user = userEvent.setup()
    montar()
    await screen.findByLabelText('Cuántas')
    await user.click(screen.getByRole('button', { name: '+ Añadir otra talla' }))
    const desplegables = screen.getAllByRole('combobox')
    await user.click(desplegables[1])
    const opciones = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(opciones).not.toContain('M')
    expect(opciones).toContain('Otra…')
  })

  it('con varias tallas suma el total y avisa de lo creado', async () => {
    const user = userEvent.setup()
    const { onCreado, fetchSimulado } = montar((_url, init) =>
      init?.method === 'POST' ? json([{ talla: 'M', desde: 41, hasta: 70 }, { talla: 'XS', desde: 1, hasta: 5 }], 201) : undefined)
    await screen.findByLabelText('Cuántas')
    await user.type(screen.getAllByLabelText('Cuántas')[0], '30')
    await user.click(screen.getByRole('button', { name: '+ Añadir otra talla' }))
    await user.type(screen.getAllByLabelText('Cuántas')[1], '5')
    await user.click(screen.getByRole('button', { name: 'Añadir 35 túnicas' }))

    await waitFor(() => expect(onCreado).toHaveBeenCalledWith('Añadidas 35 túnicas: M-41 a M-70, XS-1 a XS-5.'))
    const post = fetchSimulado.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toContain('/ropero/prendas/lote')
    expect(JSON.parse(String(post[1]?.body))).toEqual({ tipo: 'TUNICA', tallas: [{ talla: 'M', cantidad: 30 }, { talla: 'XS', cantidad: 5 }] })
  })

  it('si el servidor responde 409 enseña el motivo y no cierra', async () => {
    const user = userEvent.setup()
    const { onCreado } = montar((_url, init) =>
      init?.method === 'POST' ? json({ message: 'Alguien ha añadido prendas a la vez: vuelve a abrir la ventana.' }, 409) : undefined)
    await screen.findByLabelText('Cuántas')
    await user.type(screen.getByLabelText('Cuántas'), '3')
    await user.click(screen.getByRole('button', { name: 'Añadir 3 túnicas' }))
    expect(await screen.findByText(/Alguien ha añadido prendas a la vez/)).toBeInTheDocument()
    expect(onCreado).not.toHaveBeenCalled()
  })
})
