import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../test/test-utils'
import { CanalCmsProvider } from '../../../app/canalCms'
import { EventSourceFalso, instalarEventSourceFalso } from '../../../test/eventSourceFalso'
import { useAuthStore } from '../../altas/auth/store'
import { TemaCmsProvider } from '../../../app/temaCms'
import HermanosAdminPage from '../HermanosAdminPage'
import InventarioAdminPage from '../InventarioAdminPage'
import NoticiasAdminPage from '../NoticiasAdminPage'

/**
 * Hermanos, Inventario y Noticias cargan con useState + cargar(): cuando otro
 * puesto cambia algo llega un aviso por el canal común y recargan sin
 * spinner, sin perder lo que el usuario tiene abierto.
 */

const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
const pagina = (data: unknown[]) => ({ data, meta: { total: data.length, page: 1, limit: 20, totalPages: 1 } })
const emitir = (tema: string) => act(() => EventSourceFalso.abiertos()[0].emitir({ tema }))

beforeEach(() => {
  instalarEventSourceFalso()
  useAuthStore.setState({ status: 'listo', cms: { id: 1, email: 'secre@ejemplo.es', role: 'ADMIN', perfiles: [], origen: 'cms' }, hermano: null })
  window.history.replaceState({}, '', '/cms/hermanos')
})
afterEach(() => { vi.unstubAllGlobals() })

describe('recarga en vivo · Hermanos', () => {
  it('trae al hermano nuevo y la solicitud nueva sin spinner y sin cambiar de pestaña', async () => {
    const user = userEvent.setup()
    let censo = [{ id: 5, nombre: 'Rocío', apellidos: 'Gómez Marín', numeroHermano: 118, email: null, activo: true }]
    let solicitudes: unknown[] = []
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => Promise.resolve(json(String(url).includes('solicitudes') ? { ...pagina(solicitudes), porAtender: solicitudes.length, enSecretaria: 0 } : pagina(censo)))))
    renderWithProviders(<CanalCmsProvider><HermanosAdminPage /></CanalCmsProvider>)
    await user.click(await screen.findByRole('tab', { name: /solicitudes/i }))
    expect(screen.getByText(/no hay solicitudes por atender/i)).toBeInTheDocument()

    // Entra una solicitud desde fuera (registro público) y el servidor avisa.
    solicitudes = [{ id: 1, email: 'nueva@ejemplo.invalido', nombre: 'Lucía', apellidos: 'Ramos Gil', createdAt: '2026-08-20T10:00:00.000Z', hermanos: [{ id: 9 }] }]
    emitir('hermanos')
    expect(await screen.findByRole('tab', { name: /solicitudes \(1\)/i })).toBeInTheDocument()
    // Sigue en la pestaña de solicitudes y sin spinner de carga.
    expect(screen.getByRole('tab', { name: /solicitudes/i })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('un fallo al recargar no enseña error ni borra la lista', async () => {
    const censo = [{ id: 5, nombre: 'Rocío', apellidos: 'Gómez Marín', numeroHermano: 118, email: null, activo: true }]
    let caido = false
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => (caido
      ? Promise.reject(new TypeError('Failed to fetch'))
      : Promise.resolve(json(String(url).includes('solicitudes') ? pagina([]) : pagina(censo))))))
    renderWithProviders(<CanalCmsProvider><HermanosAdminPage /></CanalCmsProvider>)
    await screen.findByText(/Gómez Marín/)
    caido = true
    emitir('hermanos')
    await act(() => new Promise((r) => setTimeout(r, 400)))
    expect(screen.getByText(/Gómez Marín/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('recarga en vivo · Inventario', () => {
  const enser = (id: number, nombre: string) => ({ id, nombre, referencia: `R-${id}`, categoria: 'Cortejo', ubicacion: 'Sacristía', cantidadOptimo: 1, cantidadBueno: 0, cantidadReparar: 0, cantidadTotal: 1 })

  it('trae el enser nuevo sin cerrar la ventana que se tiene abierta', async () => {
    const user = userEvent.setup()
    let enseres = [enser(4, 'Ciriales')]
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => Promise.resolve(json(
      String(url).includes('/recuento') ? [] : String(url).includes('/enseres') ? pagina(enseres) : pagina([]),
    ))))
    renderWithProviders(<CanalCmsProvider><InventarioAdminPage /></CanalCmsProvider>, { ruta: '/cms/inventario' })
    await screen.findByRole('link', { name: /editar ciriales/i })
    await user.click(screen.getByRole('button', { name: /nuevo enser/i }))
    const ventana = screen.getByRole('dialog', { name: /nuevo enser/i })
    await user.type(within(ventana).getByLabelText('Nombre'), 'Incensario')

    enseres = [...enseres, enser(5, 'Bocinas')]
    emitir('inventario')
    // Con la ventana abierta, MUI esconde el fondo al lector de pantalla: de ahí el hidden.
    expect(await screen.findByRole('link', { name: /editar bocinas/i, hidden: true })).toBeInTheDocument()
    // La ventana sigue abierta con lo escrito.
    expect(screen.getByRole('dialog', { name: /nuevo enser/i })).toBeInTheDocument()
    expect(within(screen.getByRole('dialog', { name: /nuevo enser/i })).getByLabelText('Nombre')).toHaveValue('Incensario')
  })

  it('no reacciona a los avisos de otros temas', async () => {
    const fetchSimulado = vi.fn().mockImplementation(() => Promise.resolve(json(pagina([]))))
    vi.stubGlobal('fetch', fetchSimulado)
    renderWithProviders(<CanalCmsProvider><InventarioAdminPage /></CanalCmsProvider>, { ruta: '/cms/inventario' })
    await screen.findByRole('button', { name: /nuevo enser/i })
    await act(() => new Promise((r) => setTimeout(r, 100)))
    const antes = fetchSimulado.mock.calls.length
    emitir('mesa')
    await act(() => new Promise((r) => setTimeout(r, 400)))
    expect(fetchSimulado.mock.calls.length).toBe(antes)
  })
})

describe('recarga en vivo · Noticias', () => {
  const noticia = (id: number, titulo: string) => ({
    id, slug: `n-${id}`, titulo, extracto: 'Resumen', contenido: '<p>Texto</p>', imagenUrl: null, visible: true, fijada: false, fecha: '2026-08-26T00:00:00.000Z',
  })
  const resumen = { publicadas: 1, borradores: 0, incompletas: 0, ultimaPublicacion: '2026-08-26T00:00:00.000Z', portada: { limite: 1, ids: [], fijada: null } }

  it('trae la noticia nueva y respeta el diálogo de borrado abierto', async () => {
    const user = userEvent.setup()
    let noticias = [noticia(7, 'Apertura del curso')]
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(json({ ...pagina(noticias), resumen }))))
    renderWithProviders(<TemaCmsProvider><CanalCmsProvider><NoticiasAdminPage /></CanalCmsProvider></TemaCmsProvider>, { ruta: '/cms/noticias' })
    await user.click(await screen.findByRole('button', { name: /más acciones para apertura/i }))
    await user.click(screen.getByRole('menuitem', { name: /eliminar/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    noticias = [...noticias, noticia(8, 'Besamanos de septiembre')]
    emitir('noticias')
    await waitFor(() => expect(screen.getByText('Besamanos de septiembre')).toBeInTheDocument())
    expect(screen.getByRole('dialog')).toHaveTextContent('Apertura del curso')
  })
})
