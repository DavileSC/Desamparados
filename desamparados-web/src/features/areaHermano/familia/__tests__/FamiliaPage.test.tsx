import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import FamiliaPage from '../FamiliaPage'

const usuario = () => userEvent.setup({ delay: null })

const hoy = new Date()
const haceAnios = (anios: number) =>
  new Date(hoy.getFullYear() - anios, hoy.getMonth(), hoy.getDate()).toISOString()

const ficha = (id: number, nombre: string, extra: Record<string, unknown> = {}) => ({
  id, nombre, apellidos: 'Ruiz Montes', primerApellido: 'Ruiz', segundoApellido: 'Montes', email: 'javier@ejemplo.test', telefono: '661223344',
  direccion: 'Calle Alameda 84', poblacion: 'Málaga', codigoPostal: '29013',
  fechaAlta: haceAnios(1), fechaNacimiento: haceAnios(40), numeroHermano: 308, activo: true,
  esTitular: false, parentesco: 'HIJO', ...extra,
})

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const listado = (fichas: unknown[]) =>
  json({ data: fichas, meta: { total: fichas.length, page: 1, limit: 50, totalPages: 1 } })

function responder(fichas: unknown[]) {
  const simulado = vi.fn().mockImplementation((_url: string, init?: RequestInit) =>
    Promise.resolve(init?.method === 'POST' ? json(fichas[0]) : listado(fichas)))
  vi.stubGlobal('fetch', simulado)
  return simulado
}

afterEach(() => { vi.unstubAllGlobals() })

describe('FamiliaPage', () => {
  it('separa tu ficha de las de quienes tienes a tu cargo, con su parentesco', async () => {
    responder([
      ficha(1, 'Javier', { esTitular: true, parentesco: null }),
      ficha(2, 'Lucía', { fechaNacimiento: haceAnios(9), numeroHermano: null, activo: false }),
      ficha(3, 'Hugo', { parentesco: 'SOBRINO', fechaNacimiento: haceAnios(10) }),
    ])
    renderWithProviders(<FamiliaPage />)

    expect(await screen.findByText('Javier Ruiz Montes')).toBeInTheDocument()
    expect(screen.getByText('Tu ficha')).toBeInTheDocument()
    expect(screen.getByText('Hijo o hija')).toBeInTheDocument()
    expect(screen.getByText('Sobrino o sobrina')).toBeInTheDocument()
    // Lo que de verdad importa de una ficha nueva: si ya está en el censo.
    expect(screen.getByText('Pendiente de Secretaría')).toBeInTheDocument()
  })

  it('sin ficha propia ofrece hacerse hermano, en su propia página', async () => {
    responder([ficha(2, 'Lucía', { fechaNacimiento: haceAnios(9) })])
    renderWithProviders(<FamiliaPage />)

    // Es un alta entera (bautismo, cuota, consentimiento): ya no cabe en un diálogo.
    const enlace = await screen.findByRole('link', { name: /hacerme hermano/i })
    expect(enlace).toHaveAttribute('href', '/area-hermano/familia/hacerme-hermano')
  })

  it('apuntar a un familiar lleva a la solicitud, no a un diálogo', async () => {
    responder([ficha(1, 'Javier', { esTitular: true, parentesco: null })])
    renderWithProviders(<FamiliaPage />)

    // El alta va por el mismo camino que cualquier otra, para que Secretaría la vea en Solicitudes.
    const enlace = await screen.findByRole('link', { name: /apuntar a un familiar/i })
    expect(enlace).toHaveAttribute('href', '/area-hermano/familia/apuntar')
  })

  it('solo ofrece cuenta propia a quien ya cumplió los 18', async () => {
    responder([
      ficha(1, 'Javier', { esTitular: true, parentesco: null }),
      ficha(2, 'Lucía', { fechaNacimiento: haceAnios(9) }),
    ])
    renderWithProviders(<FamiliaPage />)

    await screen.findByText('Lucía Ruiz Montes')
    expect(screen.queryByRole('button', { name: /darle cuenta propia/i })).not.toBeInTheDocument()
  })

  it('a quien los cumple, sí: avisa y abre el diálogo', async () => {
    responder([
      ficha(1, 'Javier', { esTitular: true, parentesco: null }),
      ficha(2, 'Marta', { fechaNacimiento: haceAnios(18) }),
    ])
    renderWithProviders(<FamiliaPage />)
    const u = usuario()

    await u.click(await screen.findByRole('button', { name: /darle cuenta propia/i }))
    expect(await screen.findByRole('dialog', { name: /cuenta propia a Marta/i })).toBeInTheDocument()
  })
})
