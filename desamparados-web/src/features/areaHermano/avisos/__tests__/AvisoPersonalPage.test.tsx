import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { esListaDeSalidas, salidasDePrueba } from '../../../../test/salidas'
import { ThemeProvider } from '@mui/material/styles'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import tema from '../../../../theme'
import AvisoPersonalPage from '../AvisoPersonalPage'

const carta = '<!doctype html><html><head><title>Carta</title></head><body><p>Le recordamos que mañana tiene cita.</p><a href="https://ejemplo.test/area-hermano/procesion">Ir al área de hermanos</a></body></html>'

afterEach(() => { vi.unstubAllGlobals() })

const turno = { id: 1, salidaId: 1, fecha: '2027-03-08T00:00:00.000Z', horaInicio: '2027-03-08T17:00:00.000Z', horaFin: '2027-03-08T20:00:00.000Z' }
const dia2 = { id: 3, salida: 'sabado-de-pasion', fecha: '2027-03-10T00:00:00.000Z', horaInicio: '2027-03-10T17:00:00.000Z', horaFin: '2027-03-10T20:00:00.000Z', genteApuntada: 5, capacidad: 100 }
const procesion = (pagada: boolean) => ({
  salidas: [{ salida: 'sabado-de-pasion', salidaId: 1, nombre: 'Sábado de Pasión', conRopa: true, cobro: 'CUOTA', cuotaSalida: 0, indicaciones: null, abierto: true, year: 2027, evento: {}, dias: [dia2], qrFamilia: null }],
  pagoEnLinea: false, pago: null,
  fichas: [{
    id: 1, nombre: 'Antonio', apellidos: 'Benítez', esTitular: true, parentesco: null, activo: true, tieneTunicaPropia: true, numeroHermano: 1, cuotasPendientes: [], cuotasEnElBanco: 0,
    porSalida: { 'sabado-de-pasion': { solicitud: { id: 4, puesto: 'Nazareno', donativo: null, pendiente: 0, concepto: 'Papeleta 2027', pagada, cita: { id: 77, estado: 'RESERVADA', turno } }, papeleta: null, ultima: null, cuotaDelAnio: null, puestoQueSigue: null } },
  }],
})

function montar(estado = 200, uso = 'cita_manana', pagada = false) {
  const fetch = vi.fn().mockImplementation((url: string) => Promise.resolve(
    esListaDeSalidas(String(url))
      ? new Response(JSON.stringify(salidasDePrueba), { status: 200, headers: { 'Content-Type': 'application/json' } })
      : String(url).includes('/procesion/mi-estado')
      ? new Response(JSON.stringify(procesion(pagada)), { status: 200, headers: { 'Content-Type': 'application/json' } })
      : estado === 200
      ? new Response(JSON.stringify({ id: 7, asunto: 'Mañana, recogida de la papeleta', uso, enviadoEl: '2026-10-15T08:00:00.000Z', html: carta }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      : new Response(JSON.stringify({ error: 'Ese aviso no está entre los tuyos.' }), { status: 404, headers: { 'Content-Type': 'application/json' } }),
  ))
  vi.stubGlobal('fetch', fetch)
  const router = createMemoryRouter(
    [
      { path: '/area-hermano/avisos', element: <h1>Avisos</h1> },
      { path: '/area-hermano/avisos/personal/:id', element: <AvisoPersonalPage /> },
    ],
    { initialEntries: ['/area-hermano/avisos/personal/7'] },
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={tema}><RouterProvider router={router} /></ThemeProvider>
      </QueryClientProvider>
    </HelmetProvider>,
  )
  return fetch
}

describe('AvisoPersonalPage', () => {
  it('enseña la carta del aviso, la misma del correo, en un marco sin scripts', async () => {
    const fetch = montar()

    expect(await screen.findByRole('heading', { name: 'Mañana, recogida de la papeleta' })).toBeInTheDocument()
    expect(screen.getByText('15 de octubre de 2026')).toBeInTheDocument()
    expect(String(fetch.mock.calls[0][0])).toMatch(/\/hermanos\/mis-avisos\/personales\/7$/)

    const marco = screen.getByTitle('Mañana, recogida de la papeleta')
    expect(marco.getAttribute('sandbox')).not.toMatch(/allow-scripts/)
    // Los enlaces de la carta abren en la página, no dentro del marco.
    expect(marco.getAttribute('srcdoc')).toMatch(/<head><base target="_top"><title>Carta<\/title>/)
    expect(screen.getByRole('link', { name: /Avisos/ })).toHaveAttribute('href', '/area-hermano/avisos')
  })

  it('si no es suyo o no existe, lo dice', async () => {
    montar(404)
    expect(await screen.findByText('No se ha podido cargar el aviso.')).toBeInTheDocument()
  })

  it('el aviso de la cita lleva debajo «Tu cita» con cambiar de día y cancelar, según el estado de ahora', async () => {
    const user = userEvent.setup()
    montar(200, 'cita_manana')
    const tarjeta = await screen.findByRole('region', { name: 'Tu cita' })
    expect(within(tarjeta).getByRole('button', { name: 'Cambiar de día' })).toBeInTheDocument()
    expect(within(tarjeta).getByRole('button', { name: /cancelar la solicitud de antonio/i })).toBeInTheDocument()
    await user.click(within(tarjeta).getByRole('button', { name: 'Cambiar de día' }))
    expect(within(tarjeta).getByRole('combobox', { name: 'Otro día' })).toBeInTheDocument()
  })

  it('con la solicitud pagada, «Tu cita» manda a Tesorería y no deja cancelar', async () => {
    montar(200, 'papeleta_sin_recoger', true)
    const tarjeta = await screen.findByRole('region', { name: 'Tu cita' })
    expect(within(tarjeta).queryByRole('button', { name: /cancelar/i })).not.toBeInTheDocument()
    expect(within(tarjeta).getByText(/escribe a Tesorería/)).toBeInTheDocument()
  })

  it('un aviso de otra cosa no lleva la tarjeta', async () => {
    montar(200, 'justificante_pago')
    await screen.findByRole('heading', { name: 'Mañana, recogida de la papeleta' })
    expect(screen.queryByRole('region', { name: 'Tu cita' })).not.toBeInTheDocument()
  })
})
