import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'
import { TemaCmsProvider } from '../../../app/temaCms'
import AgendaEditPage from '../AgendaEditPage'
import { isoEnMadrid } from '../../../lib/horaDeMadrid'
import { enZonaHoraria } from '../../../test/zonaHoraria'
import { sembrarContacto } from '../../../test/queryClient'

// Las fechas del acto son de Madrid, sea cual sea la zona del equipo de quien
// edita. Las pruebas corren desde Canarias (una hora menos): con la zona de la
// máquina (Madrid en local, UTC en el CI) no se distinguiría una cosa de otra.
const enMadrid = (dia: string, hora: string) => isoEnMadrid(`${dia}T${hora}`)
enZonaHoraria('Atlantic/Canary')
const besapies = {
  id: 3, title: 'Besapiés', description: 'A la Virgen de los Desamparados.', location: 'Parroquia',
  startDate: enMadrid('2099-10-12', '18:00'), endDate: null, type: 'CULTO',
  updatedAt: new Date().toISOString(),
}
const ensayo = { ...besapies, id: 4, title: 'Ensayo de costaleros', description: null, type: 'ENSAYO' }
const besamanos = { ...besapies, id: 5, title: 'Besamanos', startDate: enMadrid('2099-05-08', '00:00'), horaPorDefinir: true }

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => { vi.unstubAllGlobals() })

/** El listado de verdad no hace falta: basta con ver que se vuelve a él y con qué aviso. */
function Listado() {
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso
  return <><h1>Listado de la agenda</h1>{aviso && <p>{aviso}</p>}</>
}

function montar(entrada: string | { pathname: string; state: unknown }) {
  // Lo que se guarda (POST o PUT) devuelve lo mismo que se manda.
  const simulado = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === 'POST' || init?.method === 'PUT') return Promise.resolve(json({ id: 1, ...JSON.parse(String(init.body)) }))
    const id = Number(String(url).match(/\/events\/(\d+)/)?.[1])
    const encontrado = [besapies, ensayo, besamanos].find((e) => e.id === id)
    return Promise.resolve(encontrado ? json(encontrado) : json({ error: 'Evento no encontrado' }, 404))
  })
  vi.stubGlobal('fetch', simulado)
  const router = createMemoryRouter(
    [
      { path: '/cms/agenda', element: <Listado /> },
      { path: '/cms/agenda/nuevo', element: <AgendaEditPage /> },
      { path: '/cms/agenda/:id/editar', element: <AgendaEditPage /> },
    ],
    { initialEntries: [entrada] },
  )
  // Con el contacto de la instalación de ejemplo: el acto nuevo nace con su sede de lugar.
  const queryClient = new QueryClient()
  sembrarContacto(queryClient)
  render(<QueryClientProvider client={queryClient}><HelmetProvider><TemaCmsProvider><RouterProvider router={router} /></TemaCmsProvider></HelmetProvider></QueryClientProvider>)
  return simulado
}

function guardado(simulado: ReturnType<typeof montar>) {
  const llamada = simulado.mock.calls.findLast(([, init]) => init?.method === 'POST' || init?.method === 'PUT')
  if (!llamada) return null
  const [url, init] = llamada as [string, RequestInit]
  return { metodo: init.method, url: String(url), cuerpo: JSON.parse(String(init.body)) }
}

describe('AgendaEditPage', () => {
  it('carga el evento con el día y la hora por separado, y la vista previa de la portada', async () => {
    montar('/cms/agenda/3/editar')
    expect(await screen.findByDisplayValue('Besapiés')).toBeInTheDocument()
    expect(screen.getByLabelText('Día')).toHaveValue('2099-10-12')
    expect(screen.getByLabelText('Hora')).toHaveValue('18:00')
    const vista = screen.getByTestId('vista-previa-evento')
    expect(vista).toHaveTextContent('A la Virgen de los Desamparados.')
    // La vista previa es la lista de la portada, que también pinta la hora de
    // Madrid, no la de quien mira (aquí, Canarias).
    expect(vista).toHaveTextContent('18:00 · Parroquia')
    expect(vista).toHaveTextContent('Culto')
  })

  it('todo acto tiene su vista previa de la portada, y no se pregunta quién lo ve', async () => {
    montar('/cms/agenda/4/editar')
    expect(await screen.findByDisplayValue('Ensayo de costaleros')).toBeInTheDocument()
    expect(screen.getByTestId('vista-previa-evento')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByText(/solo hermanos/i)).not.toBeInTheDocument()
  })

  it('la vista previa de uno nuevo no se inventa la hora', async () => {
    montar('/cms/agenda/nuevo')
    const vista = await screen.findByTestId('vista-previa-evento')
    expect(vista).not.toHaveTextContent(/\d{2}:\d{2}/)
  })

  it('explica el fallo si el evento no existe', async () => {
    montar('/cms/agenda/999/editar')
    expect(await screen.findByRole('alert')).toHaveTextContent(/no se ha podido cargar/i)
  })

  it('uno nuevo no se guarda sin título, día y hora, y dice qué falta', async () => {
    const usuario = userEvent.setup()
    montar('/cms/agenda/nuevo')
    const boton = await screen.findByRole('button', { name: 'Añadir a la agenda' })
    expect(boton).toBeDisabled()
    expect(screen.getByText('Para guardar hace falta el título, el día y la hora.')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Título'), 'Función principal')
    expect(screen.getByText('Para guardar hace falta el día y la hora.')).toBeInTheDocument()
  })

  it('crea el evento con el día y la hora juntos y vuelve al listado con un aviso', async () => {
    const usuario = userEvent.setup()
    const simulado = montar('/cms/agenda/nuevo')
    await usuario.type(await screen.findByLabelText('Título'), 'Función principal')
    await usuario.type(screen.getByLabelText('Día'), '2099-11-08')
    await usuario.type(screen.getByLabelText('Hora'), '12:00')
    await usuario.click(screen.getByRole('button', { name: 'Añadir a la agenda' }))

    expect(await screen.findByText('Añadido a la agenda: ya se ve en la web.')).toBeInTheDocument()
    const peticion = guardado(simulado)!
    expect(peticion.metodo).toBe('POST')
    expect(peticion.cuerpo).toMatchObject({ title: 'Función principal', startDate: enMadrid('2099-11-08', '12:00'), endDate: null, type: 'CULTO' })
    expect(peticion.cuerpo).not.toHaveProperty('visibility')
  })

  it('uno nuevo nace con la sede de lugar, que se puede cambiar', async () => {
    montar('/cms/agenda/nuevo')
    expect(await screen.findByLabelText('Lugar')).toHaveValue('Iglesia Parroquial de San Juan')
  })

  it('con la hora por confirmar se guarda sin hora, a las 00:00 de Madrid y con la marca', async () => {
    const usuario = userEvent.setup()
    const simulado = montar('/cms/agenda/nuevo')
    await usuario.type(await screen.findByLabelText('Título'), 'Solemne triduo')
    await usuario.type(screen.getByLabelText('Día'), '2099-02-19')
    await usuario.click(screen.getByRole('checkbox', { name: 'Hora por confirmar' }))
    expect(screen.getByLabelText('Hora')).toBeDisabled()
    expect(screen.getByTestId('vista-previa-evento')).toHaveTextContent('Hora por confirmar')
    // Varios días: solo el día del final, sin hora.
    await usuario.click(screen.getByRole('checkbox', { name: 'Dura varios días' }))
    await usuario.clear(screen.getByLabelText('Termina el día'))
    await usuario.type(screen.getByLabelText('Termina el día'), '2099-02-21')
    expect(screen.queryByLabelText('A las')).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Añadir a la agenda' }))

    expect(await screen.findByText('Añadido a la agenda: ya se ve en la web.')).toBeInTheDocument()
    expect(guardado(simulado)!.cuerpo).toMatchObject({
      title: 'Solemne triduo', horaPorDefinir: true,
      startDate: enMadrid('2099-02-19', '00:00'), endDate: enMadrid('2099-02-21', '00:00'),
    })
  })

  it('uno guardado sin hora no enseña sus 00:00, y al ponerle hora pierde la marca', async () => {
    const usuario = userEvent.setup()
    const simulado = montar('/cms/agenda/5/editar')
    expect(await screen.findByDisplayValue('Besamanos')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Hora por confirmar' })).toBeChecked()
    expect(screen.getByLabelText('Hora')).toHaveValue('')
    await usuario.click(screen.getByRole('checkbox', { name: 'Hora por confirmar' }))
    await usuario.type(screen.getByLabelText('Hora'), '10:00')
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Cambios guardados: ya se ven en la web.')).toBeInTheDocument()
    expect(guardado(simulado)!.cuerpo).toMatchObject({ horaPorDefinir: false, startDate: enMadrid('2099-05-08', '10:00') })
  })

  it('no deja guardar si el final es anterior al comienzo', async () => {
    const usuario = userEvent.setup()
    montar('/cms/agenda/3/editar')
    await usuario.click(await screen.findByLabelText('Tiene hora de final'))
    await usuario.type(screen.getByLabelText('A las'), '17:00')

    expect(screen.getByText('El final es anterior al comienzo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled()
  })

  it('al editar manda el cambio', async () => {
    const usuario = userEvent.setup()
    const simulado = montar('/cms/agenda/3/editar')
    await usuario.clear(await screen.findByLabelText('Lugar'))
    await usuario.type(screen.getByLabelText('Lugar'), 'Parroquia de San Juan')
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Cambios guardados: ya se ven en la web.')).toBeInTheDocument()
    const peticion = guardado(simulado)!
    expect(peticion).toMatchObject({ metodo: 'PUT', cuerpo: { location: 'Parroquia de San Juan', startDate: besapies.startDate } })
    expect(peticion.url).toContain('/events/3')
  })

  it('duplicar parte del evento pero crea uno nuevo', async () => {
    const usuario = userEvent.setup()
    const simulado = montar({ pathname: '/cms/agenda/nuevo', state: { copiaDe: 3 } })
    expect(await screen.findByDisplayValue('Besapiés')).toBeInTheDocument()
    expect(screen.getByText('Copia de «Besapiés»: cambia el día y guárdalo.')).toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('Día'))
    await usuario.type(screen.getByLabelText('Día'), '2099-10-19')
    await usuario.click(screen.getByRole('button', { name: 'Añadir a la agenda' }))

    await waitFor(() => expect(guardado(simulado)?.metodo).toBe('POST'))
    expect(guardado(simulado)!.cuerpo).toMatchObject({ title: 'Besapiés', location: 'Parroquia', startDate: enMadrid('2099-10-19', '18:00') })
  })

  it('desde el día del calendario, el acto nuevo nace con ese día y sin nada que guardar', async () => {
    const usuario = userEvent.setup()
    const simulado = montar({ pathname: '/cms/agenda/nuevo', state: { fecha: '2099-10-21' } })
    expect(await screen.findByLabelText('Día')).toHaveValue('2099-10-21')

    await usuario.type(screen.getByLabelText('Título'), 'Ensayo de acólitos')
    await usuario.type(screen.getByLabelText('Hora'), '18:15')
    await usuario.click(screen.getByRole('button', { name: 'Añadir a la agenda' }))

    await waitFor(() => expect(guardado(simulado)?.metodo).toBe('POST'))
    expect(guardado(simulado)!.cuerpo).toMatchObject({ title: 'Ensayo de acólitos', startDate: enMadrid('2099-10-21', '18:15') })
  })

  it('un acto en cartel guarda su dedicatoria y enseña cómo sale en la Agenda', async () => {
    const usuario = userEvent.setup()
    const simulado = montar('/cms/agenda/3/editar')
    await screen.findByDisplayValue('Besapiés')
    expect(screen.queryByLabelText('Dedicatoria')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('switch', { name: 'Sale en cartel' }))
    await usuario.type(screen.getByLabelText('Dedicatoria'), 'a Nuestra Señora de los Desamparados')
    const previa = screen.getByTestId('vista-previa-cartel')
    expect(previa).toHaveTextContent('a Nuestra Señora de los Desamparados')
    expect(previa.querySelector('img')).toHaveAttribute('src', '/images/triduo.jpg')

    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(guardado(simulado)?.metodo).toBe('PUT'))
    expect(guardado(simulado)!.cuerpo).toMatchObject({ cartel: true, dedicatoria: 'a Nuestra Señora de los Desamparados', fotoCartel: null })
  })

  it('avisa si el día ya ha pasado', async () => {
    const usuario = userEvent.setup()
    montar('/cms/agenda/nuevo')
    await usuario.type(await screen.findByLabelText('Día'), '2001-01-01')
    expect(screen.getByText('Ese día ya ha pasado: el acto no saldrá en la web.')).toBeInTheDocument()
  })

  it('el acto de una salida, abierto desde el listado: la fecha, el título y el tipo no se tocan aquí', async () => {
    const usuario = userEvent.setup()
    const simulado = montar({ pathname: '/cms/agenda/3/editar', state: { salidaEnlazada: { id: 7, nombre: 'Rosario de la Aurora' } } })
    expect(await screen.findByDisplayValue('Besapiés')).toBeDisabled()
    expect(screen.getByText(/Es la fecha de la salida «Rosario de la Aurora»/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'la ficha de la salida' })).toHaveAttribute('href', '/cms/procesion/salidas/7/editar')
    expect(screen.getByLabelText('Día')).toBeDisabled()
    expect(screen.getByLabelText('Hora')).toBeDisabled()
    expect(screen.getByRole('combobox', { name: 'Tipo' })).toHaveAttribute('aria-disabled', 'true')

    // El lugar sí: el servidor lo guarda como siempre.
    await usuario.clear(screen.getByLabelText('Lugar'))
    await usuario.type(screen.getByLabelText('Lugar'), 'Santa Iglesia Catedral')
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(guardado(simulado)?.cuerpo).toMatchObject({ location: 'Santa Iglesia Catedral', title: 'Besapiés' }))
  })

  it('entrando por la dirección, el 409 del servidor dice dónde se cambia', async () => {
    const usuario = userEvent.setup()
    const simulado = montar('/cms/agenda/3/editar')
    await usuario.type(await screen.findByLabelText('Título'), ' solemne')
    simulado.mockImplementationOnce(() => Promise.resolve(json({ error: 'Este acto es la fecha de la salida «Rosario de la Aurora»: su día, su título y su tipo se cambian desde la ficha de la salida, no desde la Agenda.' }, 409)))
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText(/se cambian desde la ficha de la salida, no desde la Agenda/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Listado de la agenda' })).not.toBeInTheDocument()
  })
})
