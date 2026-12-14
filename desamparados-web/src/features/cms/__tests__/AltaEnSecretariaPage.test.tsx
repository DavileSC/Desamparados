import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@mui/material/styles'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { QueryClientProvider } from '@tanstack/react-query'
import { crearTemaCms } from '../../../theme/cms'
import { crearQueryClientDePruebas } from '../../../test/queryClient'
import AltaEnSecretariaPage from '../AltaEnSecretariaPage'

type Llamada = { url: string; metodo: string; cuerpo: any }

/** Un servidor de mentira: responde según método y URL y apunta cada llamada. */
function servidor(manejar: (url: string, metodo: string) => { status?: number; cuerpo: unknown }) {
  const llamadas: Llamada[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    const metodo = init.method ?? 'GET'
    llamadas.push({ url: String(url), metodo, cuerpo: init.body ? JSON.parse(init.body as string) : undefined })
    const { status = 200, cuerpo } = manejar(String(url), metodo)
    return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
  }))
  return llamadas
}

/** El censo de mentira: enseña a dónde se ha vuelto y con qué aviso. */
function CensoDeMentira() {
  const { search, state } = useLocation()
  return <p>Censo{search} · {(state as { aviso?: string } | null)?.aviso}</p>
}

function montar() {
  const router = createMemoryRouter(
    [
      { path: '/cms/hermanos', element: <CensoDeMentira /> },
      { path: '/cms/hermanos/alta', element: <AltaEnSecretariaPage /> },
    ],
    { initialEntries: ['/cms/hermanos/alta'] },
  )
  return render(
    <HelmetProvider>
      <QueryClientProvider client={crearQueryClientDePruebas()}>
        <ThemeProvider theme={crearTemaCms('claro')}><RouterProvider router={router} /></ThemeProvider>
      </QueryClientProvider>
    </HelmetProvider>,
  )
}

afterEach(() => { vi.unstubAllGlobals() })

const escribir = async (user: ReturnType<typeof userEvent.setup>, etiqueta: RegExp, texto: string) => {
  await user.type(screen.getByLabelText(etiqueta), texto)
}
const elegir = async (user: ReturnType<typeof userEvent.setup>, combo: RegExp, opcion: RegExp | string) => {
  await user.click(screen.getByRole('combobox', { name: combo }))
  await user.click(await screen.findByRole('option', { name: opcion }))
}
const fecha = (etiqueta: RegExp, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
const botonDarDeAlta = () => screen.getByRole('button', { name: 'Dar de alta' })

async function rellenarAdulto(user: ReturnType<typeof userEvent.setup>, correo?: string) {
  await escribir(user, /^Nombre/, 'Marta')
  await escribir(user, /^Primer apellido/, 'Ruiz')
  await escribir(user, /^Segundo apellido/, 'Gil')
  await escribir(user, /^Número del documento/, '12345678Z')
  fecha(/^Fecha de nacimiento/, '1985-04-12')
  await elegir(user, /^Sexo/, 'Mujer')
  await elegir(user, /^Estado civil/, /^Casado/)
  await escribir(user, /^Teléfono móvil/, '600 111 222')
  if (correo) await escribir(user, /^Correo electrónico/, correo)
  await escribir(user, /^Dirección/, 'Calle Victoria, 14')
  await escribir(user, /^Población/, 'Málaga')
  await escribir(user, /^Código postal/, '29012')
  await escribir(user, /^Provincia/, 'Málaga')
}

describe('AltaEnSecretariaPage', () => {
  it('un adulto con correo: manda el cuerpo y vuelve al censo con la ficha abierta y el aviso de cómo entrará', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ({ cuerpo: { hermanoIds: [77], titularId: 77, correo: 'cuenta-nueva' } }))
    montar()
    expect(botonDarDeAlta()).toBeDisabled()
    await rellenarAdulto(user, 'marta@ejemplo.es')
    expect(botonDarDeAlta()).toBeEnabled()
    await user.click(botonDarDeAlta())

    expect(await screen.findByText(/Censo\?ficha=77/)).toBeInTheDocument()
    expect(screen.getByText(/entrará en la web con «He olvidado mi contraseña»/)).toBeInTheDocument()
    const [alta] = llamadas.filter((l) => l.metodo === 'POST')
    expect(alta.url).toContain('/hermanos/admin/alta')
    expect(alta.cuerpo).toEqual({
      adulto: {
        nombre: 'Marta', primerApellido: 'Ruiz', segundoApellido: 'Gil', tipoDocumento: 'DNI', dni: '12345678Z',
        fechaNacimiento: '1985-04-12', sexo: 'MUJER', estadoCivil: 'CASADO', telefono: '600111222', email: 'marta@ejemplo.es',
        direccion: 'Calle Victoria, 14', poblacion: 'Málaga', codigoPostal: '29012', provincia: 'Málaga',
        pago: { forma: 'EFECTIVO' },
      },
    })
  })

  it('un adulto sin correo: no manda correo y el aviso dice que solo queda la ficha', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ({ cuerpo: { hermanoIds: [80], titularId: null, correo: 'sin-correo' } }))
    montar()
    await rellenarAdulto(user)
    await user.click(botonDarDeAlta())

    // Sin titularId se abre la primera ficha creada.
    expect(await screen.findByText(/Censo\?ficha=80/)).toBeInTheDocument()
    expect(screen.getByText(/«Ya soy hermano»/)).toBeInTheDocument()
    expect(llamadas.find((l) => l.metodo === 'POST')!.cuerpo.adulto).not.toHaveProperty('email')
  })

  it('con domiciliación pide un IBAN válido', async () => {
    const user = userEvent.setup()
    servidor(() => ({ cuerpo: {} }))
    montar()
    await rellenarAdulto(user)
    await elegir(user, /^Forma de pago/, 'Domiciliación bancaria')
    expect(botonDarDeAlta()).toBeDisabled()
    await escribir(user, /^IBAN/, 'ES00 1234')
    expect(screen.getByText(/dígitos de control no cuadran/)).toBeInTheDocument()
    expect(botonDarDeAlta()).toBeDisabled()
  })

  it('solo menores con un tutor del censo: lo busca por nombre, manda hermanoId y propone los apellidos solo al hijo', async () => {
    const user = userEvent.setup()
    const llamadas = servidor((url, metodo) => (metodo === 'POST'
      ? { cuerpo: { hermanoIds: [91], titularId: 12, correo: 'aviso-al-tutor' } }
      : url.includes('/hermanos/admin/search')
        ? { cuerpo: { data: [{ id: 12, nombre: 'Rocío', apellidos: 'Gómez Marín', dni: '20000001R', numeroHermano: 118, esTitular: true }, { id: 13, nombre: 'Lucía', apellidos: 'Gómez Marín', dni: null, numeroHermano: 119, esTitular: false }], meta: { total: 1, page: 1, limit: 8, totalPages: 1 } } }
        : { cuerpo: {} }))
    montar()
    await user.click(screen.getByRole('button', { name: 'Solo menores' }))
    await user.type(screen.getByLabelText('Buscar al adulto en el censo'), 'Rocío')
    const rocio = await screen.findByRole('button', { name: /Rocío Gómez Marín/ })
    // La ficha de un menor no puede ser tutora: ni se ofrece.
    expect(screen.queryByRole('button', { name: /Lucía Gómez Marín/ })).not.toBeInTheDocument()
    await user.click(rocio)
    expect(screen.getByText(/entran en la familia de Rocío Gómez Marín/)).toBeInTheDocument()
    // Solo activos: un tutor de baja lo rechazaría el servidor.
    expect(llamadas.find((l) => l.url.includes('/search'))!.url).toContain('estado=activo')

    await escribir(user, /Menor 1: nombre/, 'Pablo')
    // Con un tutor del censo no hay apellidos que proponer.
    expect(screen.getByLabelText(/Menor 1: primer apellido/)).toHaveValue('')
    await escribir(user, /Menor 1: primer apellido/, 'Ruiz')
    fecha(/Menor 1: nacimiento/, '2016-05-01')
    await user.click(botonDarDeAlta())

    expect(await screen.findByText(/Censo\?ficha=12/)).toBeInTheDocument()
    expect(screen.getByText(/avisado por correo de que tiene menores nuevos/)).toBeInTheDocument()
    expect(llamadas.find((l) => l.metodo === 'POST')!.cuerpo).toEqual({
      tutor: { hermanoId: 12 },
      menores: [{ nombre: 'Pablo', primerApellido: 'Ruiz', fechaNacimiento: '2016-05-01', parentesco: 'HIJO' }],
    })
  })

  it('solo menores con un tutor que no es hermano: manda sus datos y los apellidos del tutor a un hijo, no a un sobrino', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ({ cuerpo: { hermanoIds: [5, 6], titularId: null, correo: 'cuenta-nueva' } }))
    montar()
    await user.click(screen.getByRole('button', { name: 'Solo menores' }))
    await user.click(screen.getByRole('button', { name: 'No es hermano' }))
    await escribir(user, /^Nombre/, 'Luis')
    await escribir(user, /^Primer apellido/, 'Ortega')
    await escribir(user, /^Número del documento/, '12345678Z')
    await escribir(user, /^Teléfono móvil/, '611222333')
    await escribir(user, /^Correo electrónico/, 'luis@ejemplo.es')

    await escribir(user, /Menor 1: nombre/, 'Ana')
    expect(screen.getByLabelText(/Menor 1: primer apellido/)).toHaveValue('Ortega')
    fecha(/Menor 1: nacimiento/, '2018-03-03')
    await user.click(screen.getByRole('button', { name: /Añadir menor a su cargo/ }))
    await escribir(user, /Menor 2: nombre/, 'Eva')
    await elegir(user, /Menor 2: qué es del adulto/, 'Sobrino o sobrina')
    expect(screen.getByLabelText(/Menor 2: primer apellido/)).toHaveValue('')
    await escribir(user, /Menor 2: primer apellido/, 'Sanz')
    fecha(/Menor 2: nacimiento/, '2015-01-01')
    await user.click(botonDarDeAlta())

    expect(await screen.findByText(/Censo\?ficha=5/)).toBeInTheDocument()
    const cuerpo = llamadas.find((l) => l.metodo === 'POST')!.cuerpo
    expect(cuerpo.tutor).toEqual({ nuevo: { nombre: 'Luis', primerApellido: 'Ortega', tipoDocumento: 'DNI', dni: '12345678Z', telefono: '611222333', email: 'luis@ejemplo.es' } })
    expect(cuerpo.menores).toEqual([
      { nombre: 'Ana', primerApellido: 'Ortega', fechaNacimiento: '2018-03-03', parentesco: 'HIJO' },
      { nombre: 'Eva', primerApellido: 'Sanz', fechaNacimiento: '2015-01-01', parentesco: 'SOBRINO' },
    ])
  })

  it('un parentesco distinto de hijo avisa de la autorización de los padres, sin bloquear', async () => {
    const user = userEvent.setup()
    servidor(() => ({ cuerpo: {} }))
    montar()
    await user.click(screen.getByRole('button', { name: 'Solo menores' }))
    expect(screen.queryByText(/autorización firmada de los padres/)).not.toBeInTheDocument()
    await elegir(user, /Menor 1: qué es del adulto/, 'Nieto o nieta')
    expect(screen.getByText('Hace falta la autorización firmada de los padres.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Menor 1: nombre/)).toBeEnabled()
  })

  it('desde los 14 años el documento es obligatorio; antes, opcional', async () => {
    const user = userEvent.setup()
    servidor(() => ({ cuerpo: {} }))
    montar()
    await user.click(screen.getByRole('button', { name: 'Solo menores' }))
    await user.click(screen.getByRole('button', { name: 'No es hermano' }))
    await escribir(user, /^Nombre/, 'Luis')
    await escribir(user, /^Primer apellido/, 'Ortega')
    await escribir(user, /^Número del documento/, '12345678Z')
    await escribir(user, /^Teléfono móvil/, '611222333')
    await escribir(user, /^Correo electrónico/, 'luis@ejemplo.es')
    await escribir(user, /Menor 1: nombre/, 'Ana')
    await escribir(user, /Menor 1: primer apellido/, 'Ortega')

    const anios = (n: number) => `${new Date().getFullYear() - n - 1}-01-01`
    fecha(/Menor 1: nacimiento/, anios(10))
    expect(botonDarDeAlta()).toBeEnabled()
    expect(screen.getByText(/antes, si lo tiene/)).toBeInTheDocument()

    fecha(/Menor 1: nacimiento/, anios(15))
    expect(botonDarDeAlta()).toBeDisabled()
    expect(screen.getByLabelText(/Menor 1: número del documento/)).toBeRequired()
    await user.type(screen.getByLabelText(/Menor 1: número del documento/), '12345678Z')
    expect(botonDarDeAlta()).toBeEnabled()
  })

  it('un error 409 de la API se ve junto al botón y no se sale de la pantalla', async () => {
    const user = userEvent.setup()
    servidor(() => ({ status: 409, cuerpo: { message: 'Ese DNI ya está en una ficha: búscalo en el censo.' } }))
    montar()
    await rellenarAdulto(user, 'marta@ejemplo.es')
    await user.click(botonDarDeAlta())

    const alerta = await screen.findByRole('alert')
    expect(within(alerta).getByText('Ese DNI ya está en una ficha: búscalo en el censo.')).toBeInTheDocument()
    expect(screen.queryByText(/Censo\?/)).not.toBeInTheDocument()
    // Se puede corregir y volver a intentarlo.
    expect(botonDarDeAlta()).toBeEnabled()
  })
})
