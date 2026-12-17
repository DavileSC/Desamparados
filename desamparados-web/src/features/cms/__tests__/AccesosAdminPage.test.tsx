import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../test/test-utils'
import AccesosAdminPage from '../AccesosAdminPage'
import { useAuthStore } from '../../altas/auth/store'

const STAFF = [
  { id: 1, email: 'admin@desamparados.test', role: 'ADMIN', nombre: 'Rocío', apellidos: 'Vega Luna', dni: '12345678Z', telefono: '600000000', rolPersonalizado: null },
  { id: 2, email: 'tesorero@desamparados.test', role: 'TESORERIA', nombre: 'Andrés', apellidos: 'Gil Soto', dni: '87654321X', telefono: '600000001', rolPersonalizado: null },
]

const ROLES = [
  { id: 5, nombre: 'Mesa', secciones: ['mesa'], personas: 0, creadoEn: '2026-12-17T10:00:00Z', actualizadoEn: '2026-12-17T10:00:00Z' },
  { id: 6, nombre: 'Caja', secciones: ['tesoreria', 'mesa'], personas: 2, creadoEn: '2026-12-17T10:00:00Z', actualizadoEn: '2026-12-17T10:00:00Z' },
]

const CANDIDATOS = [
  { id: 9, nombre: 'Marta', apellidos: 'Ponce Rueda', dni: '11111111H', email: 'marta@ejemplo.test' },
]

/**
 * Cada ruta responde lo suyo. `llamarApi` lee el cuerpo con `res.text()`, así que
 * hay que devolver una Response nueva en cada llamada.
 */
function responder(opciones: { staff?: unknown; roles?: unknown; candidatos?: unknown; alRol?: () => Response; alCambiar?: () => Response } = {}) {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = []
  const simulado = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET'
    llamadas.push({ url, metodo, cuerpo: init?.body ? JSON.parse(String(init.body)) : null })
    const json = (valor: unknown, status = 200) => Promise.resolve(new Response(
      JSON.stringify(valor), { status, headers: { 'Content-Type': 'application/json' } },
    ))
    if (url.includes('/admin/staff/promote') || url.includes('/admin/staff/demote')) {
      return Promise.resolve(opciones.alCambiar?.() ?? new Response(
        JSON.stringify({ message: 'Hecho' }), { status: 200, headers: { 'Content-Type': 'application/json' } },
      ))
    }
    if (url.includes('/admin/roles')) {
      if (metodo !== 'GET') return Promise.resolve(opciones.alRol?.() ?? new Response(JSON.stringify(ROLES[0]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      return json(opciones.roles ?? ROLES)
    }
    if (url.includes('/admin/users/search')) return json(opciones.candidatos ?? CANDIDATOS)
    return json(opciones.staff ?? STAFF)
  })
  vi.stubGlobal('fetch', simulado)
  return llamadas
}

afterEach(() => { vi.unstubAllGlobals() })

describe('AccesosAdminPage', () => {
  it('enseña quién tiene acceso al CMS y con qué cargo', async () => {
    responder()
    renderWithProviders(<AccesosAdminPage />)

    expect(await screen.findByText('Rocío Vega Luna')).toBeInTheDocument()
    // El cargo va junto al correo, en la misma línea: así se distingue del
    // texto suelto de los selectores de cargo de cada fila.
    expect(screen.getByText(/Administración · admin@desamparados\.test/)).toBeInTheDocument()
    expect(screen.getByText('Andrés Gil Soto')).toBeInTheDocument()
    expect(screen.getByText(/Tesorería · tesorero@desamparados\.test/)).toBeInTheDocument()
  })

  it('al entrar no hay formulario: dar acceso está detrás de un botón', async () => {
    responder()
    renderWithProviders(<AccesosAdminPage />)

    expect(await screen.findByText('Rocío Vega Luna')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /dar acceso/i })).toBeInTheDocument()
  })

  it('dar acceso busca a la persona y manda su cargo', async () => {
    const user = userEvent.setup()
    const llamadas = responder()
    renderWithProviders(<AccesosAdminPage />)

    await user.click(await screen.findByRole('button', { name: /dar acceso/i }))
    const ventana = screen.getByRole('dialog', { name: /dar acceso al cms/i })
    await user.type(within(ventana).getByLabelText(/buscar/i), 'Marta')
    await user.click(await within(ventana).findByText(/Marta Ponce Rueda/))
    await user.click(within(ventana).getByRole('button', { name: /guardar|dar acceso/i }))

    await waitFor(() => {
      const envio = llamadas.find((l) => l.url.includes('/admin/staff/promote'))
      expect(envio).toBeDefined()
      expect(envio!.cuerpo).toMatchObject({ userId: 9 })
    })
  })

  it('quitar el acceso pregunta antes, porque deja a esa persona fuera al momento', async () => {
    const user = userEvent.setup()
    const llamadas = responder()
    renderWithProviders(<AccesosAdminPage />)

    await user.click(await screen.findByRole('button', { name: /quitar el acceso a Andrés Gil Soto/i }))

    expect(llamadas.some((l) => l.url.includes('demote'))).toBe(false)
    await user.click(screen.getByRole('button', { name: /quitar acceso/i }))
    await waitFor(() => {
      const envio = llamadas.find((l) => l.url.includes('/admin/staff/demote'))
      expect(envio!.cuerpo).toMatchObject({ userId: 2 })
    })
  })

  it('el aviso del servidor se enseña tal cual: es el que explica por qué no se puede', async () => {
    const user = userEvent.setup()
    responder({
      alCambiar: () => new Response(
        JSON.stringify({ message: 'No puedes degradar al último Administrador del sistema.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      ),
    })
    renderWithProviders(<AccesosAdminPage />)

    await user.click(await screen.findByRole('button', { name: /quitar el acceso a Rocío Vega Luna/i }))
    await user.click(screen.getByRole('button', { name: /quitar acceso/i }))

    expect(await screen.findByText(/último Administrador/i)).toBeInTheDocument()
  })
})

describe('pestaña Roles', () => {
  const abrirRoles = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('tab', { name: 'Roles' }))
  }

  it('lista los roles con sus secciones y cuántas personas los llevan', async () => {
    const user = userEvent.setup()
    responder()
    renderWithProviders(<AccesosAdminPage />)
    await abrirRoles(user)

    expect(await screen.findByText(/1 sección · Nadie/)).toBeInTheDocument()
    expect(screen.getByText(/2 secciones · 2 personas/)).toBeInTheDocument()
  })

  it('crear un rol manda el nombre y las claves marcadas, y no deja guardar sin ninguna', async () => {
    const user = userEvent.setup()
    const llamadas = responder()
    renderWithProviders(<AccesosAdminPage />)
    await abrirRoles(user)

    await user.click(await screen.findByRole('button', { name: /nuevo rol/i }))
    const ventana = screen.getByRole('dialog', { name: /nuevo rol/i })
    await user.type(within(ventana).getByLabelText(/nombre del rol/i), '  Reparto ')
    expect(within(ventana).getByRole('button', { name: /crear rol/i })).toBeDisabled()

    await user.click(within(ventana).getByRole('checkbox', { name: 'Mesa de reparto' }))
    await user.click(within(ventana).getByRole('checkbox', { name: 'Puerta del templo' }))
    await user.click(within(ventana).getByRole('button', { name: /crear rol/i }))

    await waitFor(() => {
      const envio = llamadas.find((l) => l.url.endsWith('/admin/roles') && l.metodo === 'POST')
      expect(envio!.cuerpo).toEqual({ nombre: 'Reparto', secciones: ['mesa', 'puerta'] })
    })
  })

  it('la casilla del grupo marca todas sus secciones', async () => {
    const user = userEvent.setup()
    responder()
    renderWithProviders(<AccesosAdminPage />)
    await abrirRoles(user)
    await user.click(await screen.findByRole('button', { name: /nuevo rol/i }))
    const ventana = screen.getByRole('dialog')

    await user.click(within(ventana).getByRole('checkbox', { name: 'Todo Web' }))
    expect(within(ventana).getByRole('checkbox', { name: 'Noticias' })).toBeChecked()
    expect(within(ventana).getByRole('checkbox', { name: 'Mesa de reparto' })).not.toBeChecked()
    await user.click(within(ventana).getByRole('checkbox', { name: 'Noticias' }))
    expect(within(ventana).getByRole('checkbox', { name: 'Todo Web' })).toHaveProperty('indeterminate', true)
  })

  it('editar abre el formulario con lo marcado y manda un PUT', async () => {
    const user = userEvent.setup()
    const llamadas = responder()
    renderWithProviders(<AccesosAdminPage />)
    await abrirRoles(user)

    await user.click(await screen.findByRole('button', { name: /editar el rol caja/i }))
    const ventana = screen.getByRole('dialog', { name: /editar el rol caja/i })
    expect(within(ventana).getByRole('checkbox', { name: 'Tesorería' })).toBeChecked()
    await user.click(within(ventana).getByRole('checkbox', { name: 'Tesorería' }))
    await user.click(within(ventana).getByRole('button', { name: /guardar cambios/i }))

    await waitFor(() => {
      const envio = llamadas.find((l) => l.url.endsWith('/admin/roles/6') && l.metodo === 'PUT')
      expect(envio!.cuerpo).toEqual({ nombre: 'Caja', secciones: ['mesa'] })
    })
  })

  it('un nombre repetido enseña el motivo del servidor dentro de la ventana', async () => {
    const user = userEvent.setup()
    responder({ alRol: () => new Response(JSON.stringify({ message: 'Ya hay un rol con ese nombre.' }), { status: 409, headers: { 'Content-Type': 'application/json' } }) })
    renderWithProviders(<AccesosAdminPage />)
    await abrirRoles(user)
    await user.click(await screen.findByRole('button', { name: /nuevo rol/i }))
    const ventana = screen.getByRole('dialog')
    await user.type(within(ventana).getByLabelText(/nombre del rol/i), 'Mesa')
    await user.click(within(ventana).getByRole('checkbox', { name: 'Mesa de reparto' }))
    await user.click(within(ventana).getByRole('button', { name: /crear rol/i }))

    expect(await within(ventana).findByText(/ya hay un rol con ese nombre/i)).toBeInTheDocument()
  })

  it('borrar está desactivado si lo llevan personas, con el motivo a la vista; si no, pregunta y borra', async () => {
    const user = userEvent.setup()
    const llamadas = responder()
    renderWithProviders(<AccesosAdminPage />)
    await abrirRoles(user)

    expect(await screen.findByText(/Lo llevan 2 personas: cámbiales el cargo antes/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /borrar el rol caja/i })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /borrar el rol mesa/i }))
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Borrar rol' }))
    await waitFor(() => expect(llamadas.some((l) => l.url.endsWith('/admin/roles/5') && l.metodo === 'DELETE')).toBe(true))
  })
})

describe('roles en el selector de cargo', () => {
  it('quien lleva un rol creado enseña su nombre, y el selector manda rolPersonalizadoId', async () => {
    const user = userEvent.setup()
    const staff = [
      ...STAFF,
      { id: 3, email: 'mesa@desamparados.test', role: 'PERSONALIZADO', nombre: 'Lola', apellidos: 'Cruz', dni: null, telefono: '600000002', rolPersonalizado: { id: 5, nombre: 'Mesa' } },
    ]
    const llamadas = responder({ staff })
    renderWithProviders(<AccesosAdminPage />)

    expect(await screen.findByText(/Mesa · mesa@desamparados\.test/)).toBeInTheDocument()

    await user.click(screen.getByLabelText('Cargo de Andrés Gil Soto'))
    const lista = await screen.findByRole('listbox')
    expect(within(lista).getByText('Roles creados')).toBeInTheDocument()
    await user.click(within(lista).getByRole('option', { name: 'Caja' }))

    await waitFor(() => {
      const envio = llamadas.find((l) => l.url.includes('/admin/staff/promote'))
      expect(envio!.cuerpo).toEqual({ userId: 2, rolPersonalizadoId: 6 })
    })
  })

  it('sin roles creados no sale el subtítulo', async () => {
    const user = userEvent.setup()
    responder({ roles: [] })
    renderWithProviders(<AccesosAdminPage />)
    await user.click(await screen.findByLabelText('Cargo de Andrés Gil Soto'))
    const lista = await screen.findByRole('listbox')
    expect(within(lista).queryByText('Roles creados')).not.toBeInTheDocument()
  })
})

describe('la pantalla produce HTML válido', () => {
  // React avisa por consola cuando el marcado es inválido (por ejemplo, un
  // <div> dentro de un <p>). Eso no rompe ningún test de comportamiento, así
  // que se cuela sin que nadie lo note: se vio en las capturas, no aquí.
  it('montarla no deja avisos de React en la consola', async () => {
    // Con sesión: la fila de uno mismo lleva la etiqueta «Tú», que es donde
    // estaba el marcado inválido. Sin sesión no se pinta y el fallo no aparece.
    useAuthStore.getState().entrarSesion('cms', {
      id: 1, email: 'admin@desamparados.test', nombre: 'Rocío', apellidos: 'Vega Luna', role: 'ADMIN',
    } as never)

    const avisos: string[] = []
    const error = vi.spyOn(console, 'error').mockImplementation((...args) => { avisos.push(String(args[0])) })
    try {
      responder()
      renderWithProviders(<AccesosAdminPage />)
      await screen.findByText('Rocío Vega Luna')
      expect(screen.getByText('Tú')).toBeInTheDocument()
    } finally {
      error.mockRestore()
      useAuthStore.getState().salirSesion()
    }

    expect(avisos.filter((a) => /cannot contain a nested|validateDOMNesting|In HTML, /i.test(a))).toEqual([])
  })
})
