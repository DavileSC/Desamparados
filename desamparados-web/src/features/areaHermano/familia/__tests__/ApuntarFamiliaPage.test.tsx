import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import { useAuthStore } from '../../../altas/auth/store'
import ApuntarFamiliaPage from '../ApuntarFamiliaPage'

const usuario = () => userEvent.setup({ delay: null })

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const propia = {
  id: 1, nombre: 'Antonio', apellidos: 'Ruiz Gómez', primerApellido: 'Ruiz', segundoApellido: 'Gómez', dni: '12345678Z',
  email: 'antonio@ejemplo.es', fechaNacimiento: '1979-07-05T00:00:00.000Z', numeroHermano: 412, activo: true, esTitular: true, parentesco: null,
}

function servidor() {
  const llamadas: { url: string; metodo: string; cuerpo?: string }[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    const metodo = init.method ?? 'GET'
    llamadas.push({ url: String(url), metodo, cuerpo: init.body ? String(init.body) : undefined })
    if (metodo === 'POST') return json({ message: 'Solicitud enviada.', menores: 1, adultos: 0 }, 201)
    return json({ data: [propia], meta: { total: 1, page: 1, limit: 50, totalPages: 1 } })
  }))
  return llamadas
}

beforeEach(() => {
  useAuthStore.setState({ status: 'listo', cms: null, hermano: { id: 1, email: 'antonio@ejemplo.es', role: 'USER', perfiles: [], origen: 'hermanos' } })
})
afterEach(() => { vi.unstubAllGlobals() })

describe('ApuntarFamiliaPage', () => {
  it('apunta a un menor desde la cuenta, con la cuota, en una sola solicitud', async () => {
    const llamadas = servidor()
    renderWithProviders(<ApuntarFamiliaPage />, { ruta: '/area-hermano/familia/apuntar', routerDeDatos: true })
    const u = usuario()

    expect(await screen.findByText(/Entras como Antonio Ruiz Gómez/)).toBeInTheDocument()
    expect(screen.getByText('Ya en tu cuenta')).toBeInTheDocument()

    // Cada familiar en sus dos pantallas: sus datos, y su bautismo con los documentos.
    await u.click(screen.getByRole('button', { name: 'Añadir un menor' }))
    await u.type(screen.getByLabelText('Nombre'), 'Carmen')
    // Hijo o hija: se propone el apellido de quien la apunta.
    await u.click(screen.getByRole('combobox', { name: 'Es tu…' }))
    await u.click(await screen.findByRole('option', { name: 'Sobrino o sobrina' }))
    await u.click(screen.getByRole('combobox', { name: 'Es tu…' }))
    await u.click(await screen.findByRole('option', { name: 'Hijo o hija' }))
    await u.type(screen.getByLabelText('Fecha de nacimiento'), '2020-11-18')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText(/bautismo y documentos/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Añadir a la solicitud' }))
    expect(await screen.findByRole('button', { name: 'Editar a Carmen Ruiz' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    await u.click(await screen.findByRole('combobox', { name: 'Forma de pago' }))
    await u.click(await screen.findByRole('option', { name: 'En Secretaría' }))
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Carmen Ruiz')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'POST')).toBe(true))
    const envio = llamadas.find((l) => l.metodo === 'POST')!
    expect(envio.url).toContain('/hermanos/mi-familia/alta')
    const cuerpo = JSON.parse(envio.cuerpo!)
    expect(cuerpo.menores).toEqual([expect.objectContaining({ nombre: 'Carmen', primerApellido: 'Ruiz', parentesco: 'HIJO', fechaNacimiento: '2020-11-18' })])
    expect(cuerpo.adultos).toBeUndefined()
    expect(cuerpo.pago).toEqual({ forma: 'EFECTIVO' })
  }, 30_000)

  it('sin remesas, de la familia a revisar: la cuota va en Secretaría', async () => {
    const llamadas = servidor()
    renderWithProviders(<ApuntarFamiliaPage />, { ruta: '/area-hermano/familia/apuntar', routerDeDatos: true, modulos: ['area-hermanos'] })
    const u = usuario()

    expect(await screen.findByText(/solo faltan los familiares y enviar/)).toBeInTheDocument()
    expect(screen.getByText('Paso 1 de 2')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Añadir un menor' }))
    await u.type(screen.getByLabelText('Nombre'), 'Carmen')
    await u.type(screen.getByLabelText('Primer apellido'), 'Ruiz')
    await u.type(screen.getByLabelText('Fecha de nacimiento'), '2020-11-18')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    await u.click(await screen.findByRole('button', { name: 'Añadir a la solicitud' }))
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Carmen Ruiz')).toBeInTheDocument()
    expect(screen.getByText(/Cuota: en Secretaría/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'POST')).toBe(true))
    expect(JSON.parse(llamadas.find((l) => l.metodo === 'POST')!.cuerpo!).pago).toEqual({ forma: 'EFECTIVO' })
  }, 30_000)

  it('sin nadie apuntado no pasa del primer paso', async () => {
    servidor()
    renderWithProviders(<ApuntarFamiliaPage />, { ruta: '/area-hermano/familia/apuntar', routerDeDatos: true })
    const u = usuario()

    await screen.findByText(/Entras como/)
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText('Añade al menos a un familiar')).toBeInTheDocument()
  })

  it('el correo de un adulto no puede ser el de la cuenta', async () => {
    servidor()
    renderWithProviders(<ApuntarFamiliaPage />, { ruta: '/area-hermano/familia/apuntar', routerDeDatos: true })
    const u = usuario()

    await screen.findByText(/Entras como/)
    await u.click(screen.getByRole('button', { name: 'Añadir un adulto' }))
    // Desde la cuenta, el correo va con sus datos: le llega una invitación.
    await u.type(screen.getByLabelText('Su correo'), 'antonio@ejemplo.es')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText(/Es tu correo/)).toBeInTheDocument()
  })
})
