import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import AccesoPage from '../AccesoPage'
import { useAuthStore } from '../store'
import { crearQueryClientDePruebas } from '../../../../test/queryClient'

const ok = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

/** Pinta la ruta actual: así se comprueba a dónde manda el login sin montar el CMS entero. */
function SondaRuta() {
  const location = useLocation()
  return <div data-testid="ruta">{location.pathname}</div>
}

beforeEach(() => {
  useAuthStore.setState({ status: 'listo', cms: null, hermano: null })
})

afterEach(() => { vi.unstubAllGlobals() })

// `AccesoPage` pregunta a `useModulos()` (un `useQuery`): necesita un
// QueryClient aunque la mayoría de pruebas no toquen módulos. No se usa
// `renderWithProviders` porque esta pantalla necesita su propio
// `RouterProvider` (para leer la ruta final tras la redirección con `SondaRuta`).
function montar(modulos?: readonly string[]) {
  const queryClient = crearQueryClientDePruebas(modulos)
  const router = createMemoryRouter([
    { path: '/acceso', element: <AccesoPage /> },
    { path: '*', element: <SondaRuta /> },
  ], { initialEntries: ['/acceso'] })
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('AccesoPage (acceso de hermanos)', () => {
  it('un hermano entra y aterriza en su área', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      ok({ status: 'OK', user: { id: 5, email: 'h@cofradia.com', role: 'USER', perfiles: [], origen: 'hermanos' } }),
    ))

    montar()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/email/i), 'hermano@cofradia.com')
    await user.type(screen.getByLabelText(/contraseña/i, { selector: 'input' }), 'Desamparados2026')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByTestId('ruta')).toHaveTextContent('/area-hermano')
    expect(useAuthStore.getState().hermano?.role).toBe('USER')
  })

  it('un cargo también entra por aquí y aterriza en el área de hermanos, sin sesión de CMS', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      ok({ status: 'OK', user: { id: 1, email: 'admin@cofradia.com', role: 'ADMIN', perfiles: [], origen: 'hermanos' } }),
    ))

    montar()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/email/i), 'admin@cofradia.com')
    await user.type(screen.getByLabelText(/contraseña/i, { selector: 'input' }), 'Desamparados2026')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByTestId('ruta')).toHaveTextContent('/area-hermano')
    expect(useAuthStore.getState().hermano?.role).toBe('ADMIN')
    expect(useAuthStore.getState().cms).toBeNull()
  })

  it('ofrece "recordarme" y manda contexto hermanos en el cuerpo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({ status: 'OK', user: { id: 5, email: 'h@cofradia.com', role: 'USER', perfiles: [], origen: 'hermanos' } }),
    )
    vi.stubGlobal('fetch', fetchMock)

    montar()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/email/i), 'hermano@cofradia.com')
    await user.type(screen.getByLabelText(/contraseña/i, { selector: 'input' }), 'Desamparados2026')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByTestId('ruta')).toHaveTextContent('/area-hermano')
    const cuerpo = JSON.parse(fetchMock.mock.calls[0][1].body as string)
    expect(cuerpo.recordarme).toBe(true)
    expect(cuerpo.contexto).toBe('hermanos')
  })

  it('quien ya tiene sesión de hermano no ve el formulario: directo al área', () => {
    useAuthStore.setState({
      status: 'listo',
      cms: null,
      hermano: { id: 5, email: 'h@cofradia.com', role: 'USER', perfiles: [], origen: 'hermanos' },
    })

    montar()

    expect(screen.getByTestId('ruta')).toHaveTextContent('/area-hermano')
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  })

  it('sin el alta por la web no ofrece «Regístrate»', () => {
    montar(['area-hermanos'])
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ya soy hermano' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Quiero hacerme hermano' })).not.toBeInTheDocument()
    // Sin segunda puerta, la primera no se presenta como una de dos.
    expect(screen.queryByText('Ya tengo cuenta')).not.toBeInTheDocument()
  })

  it('con el alta por la web, sí: en el móvil, al pie del mismo panel que el formulario', () => {
    // jsdom no tiene ancho de pantalla: `useMediaQuery` da el móvil.
    montar(['area-hermanos', 'alta-web'])
    expect(screen.getByRole('link', { name: 'Ya soy hermano' })).toHaveAttribute('href', '/hazte-hermano?ya-soy-hermano=1')
    expect(screen.getByRole('link', { name: 'Quiero hacerme hermano' })).toHaveAttribute('href', '/hazte-hermano')
    expect(screen.getByRole('heading', { level: 2, name: '¿Aún no tienes cuenta? Regístrate' })).toBeInTheDocument()
    // Un solo panel: no se presenta como la primera de dos puertas.
    expect(screen.queryByText('Ya tengo cuenta')).not.toBeInTheDocument()
    expect(screen.queryByText('Aún no tengo cuenta')).not.toBeInTheDocument()
  })

  it('en el ordenador, dos puertas: «Ya tengo cuenta» y «Regístrate» con sus dos botones', () => {
    const original = window.matchMedia
    window.matchMedia = ((consulta: string) => ({
      matches: true, media: consulta, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    try {
      montar(['area-hermanos', 'alta-web'])
      expect(screen.getByText('Ya tengo cuenta')).toBeInTheDocument()
      expect(screen.getByText('Aún no tengo cuenta')).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 2, name: 'Regístrate' })).toBeInTheDocument()
      expect(screen.getByText('Date de alta en la web. Secretaría revisa tus datos y te avisa por correo cuando puedas entrar.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ya soy hermano' })).toHaveAttribute('href', '/hazte-hermano?ya-soy-hermano=1')
      expect(screen.getByRole('link', { name: 'Quiero hacerme hermano' })).toHaveAttribute('href', '/hazte-hermano')
    } finally {
      window.matchMedia = original
    }
  })

  it('el formulario va en un único <main>, como el aviso de área apagada', () => {
    // `getByRole('main')` falla si hay más de uno: antes el aviso llevaba su
    // propio `<main>` y el formulario normal no tenía ninguno.
    montar(['area-hermanos'])
    expect(within(screen.getByRole('main')).getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('con el área de hermanos apagada, avisa en vez del formulario y enlaza al acceso del CMS', async () => {
    montar(['noticias'])

    expect(within(screen.getByRole('main')).getByRole('heading', { name: 'El área de hermanos no está activada' })).toBeInTheDocument()
    await waitFor(() => expect(document.title).toMatch(/^Área de hermanos no activada \| /))
    expect(screen.queryByLabelText(/contraseña/i, { selector: 'input' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'acceso del CMS' })).toHaveAttribute('href', '/cms/acceso')
  })
})
