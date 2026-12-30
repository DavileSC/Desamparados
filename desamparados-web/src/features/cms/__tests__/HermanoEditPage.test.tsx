import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@mui/material/styles'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { QueryClientProvider } from '@tanstack/react-query'
import { crearTemaCms } from '../../../theme/cms'
import { crearQueryClientDePruebas } from '../../../test/queryClient'
import HermanoEditPage from '../HermanoEditPage'

const ficha = {
  id: 42, nombre: 'Rocío', apellidos: 'Gómez Marín', dni: '20000001R',
  fechaNacimiento: '1985-04-12T00:00:00.000Z', email: 'demo.1@ejemplo.invalido', telefono: '600111222',
  direccion: 'Calle Victoria, 14', poblacion: 'Málaga', codigoPostal: '29012',
  activo: true, numeroHermano: 118, fechaAlta: '2019-02-10T00:00:00.000Z', fechaBaja: null,
  esTitular: true, tieneTunicaPropia: false, alturaHombro: 168, puesto: 'Nazareno de cirio',
}

const dependiente = { ...ficha, id: 43, nombre: 'Pablo', apellidos: 'Ruiz Serrano', esTitular: false, fechaNacimiento: '2006-05-15T00:00:00.000Z', user: { email: 'padre@ejemplo.invalido', telefono: '600999888' } }

function responder(cuerpo: unknown, status = 200) {
  // Una `Response` nueva por llamada: su cuerpo solo se puede leer una vez, y
  // la pantalla hace dos peticiones (cargar la ficha y guardarla).
  vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(
    new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } }),
  )))
}

type Llamada = { url: string; metodo: string; cuerpo: unknown }

/**
 * Un servidor de mentira que responde según método y URL, y apunta cada
 * llamada. Para las pantallas que hacen varias peticiones seguidas (cargar,
 * dar de baja, recargar la ficha).
 */
function servidor(manejar: (url: string, metodo: string) => unknown) {
  const llamadas: Llamada[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    const metodo = init.method ?? 'GET'
    llamadas.push({ url: String(url), metodo, cuerpo: init.body instanceof FormData ? init.body : init.body ? JSON.parse(init.body as string) : undefined })
    const cuerpo = await manejar(String(url), metodo)
    return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  return llamadas
}

/** Una promesa que se resuelve cuando la prueba quiera: para ver la pantalla «trabajando». */
function diferida<T>() {
  let resolver!: (valor: T) => void
  const promesa = new Promise<T>((r) => { resolver = r })
  return { promesa, resolver }
}

const deBaja = { ...ficha, activo: false, numeroHermano: null, fechaBaja: '2024-05-10T00:00:00.000Z' }
const pendiente = { ...ficha, activo: false, numeroHermano: null, fechaBaja: null }

// `HermanoEditPage` pregunta a `useModulos()` (un `useQuery`): necesita un
// QueryClient aunque la mayoría de pruebas no toquen módulos. No se usa
// `renderWithProviders` porque esta pantalla necesita un `RouterProvider`
// con la ruta `:id` para que `useParams()` la lea.
function montar(id = 42, modulos?: readonly string[]) {
  const queryClient = crearQueryClientDePruebas(modulos)
  const router = createMemoryRouter(
    [
      { path: '/cms/hermanos', element: <h1>Gestión de hermanos</h1> },
      { path: '/cms/hermanos/:id/editar', element: <HermanoEditPage /> },
    ],
    { initialEntries: [`/cms/hermanos/${id}/editar`] },
  )
  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={crearTemaCms('claro')}><RouterProvider router={router} /></ThemeProvider>
      </QueryClientProvider>
    </HelmetProvider>,
  )
}

afterEach(() => { vi.unstubAllGlobals() })

describe('HermanoEditPage', () => {
  it('enseña los datos personales, el contacto, la hermandad y la procesión', async () => {
    responder(ficha)
    montar()
    expect(await screen.findByDisplayValue('Rocío')).toBeInTheDocument()
    expect(screen.getByDisplayValue('20000001R')).toBeInTheDocument()
    expect(screen.getByDisplayValue('1985-04-12')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Calle Victoria, 14')).toBeInTheDocument()
    expect(screen.getByDisplayValue('29012')).toBeInTheDocument()
    expect(screen.getByDisplayValue('118')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Nazareno de cirio')).toBeInTheDocument()
    expect(screen.getByDisplayValue('168')).toBeInTheDocument()
  })

  it('con Procesión apagado no hay esa sección', async () => {
    responder(ficha)
    montar(42, [])
    await screen.findByDisplayValue('Rocío')
    expect(screen.queryByRole('heading', { name: 'Procesión' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('N.º de túnica')).not.toBeInTheDocument()
  })

  it('con todos los módulos, la sección de Procesión está', async () => {
    responder(ficha)
    montar()
    await screen.findByDisplayValue('Rocío')
    expect(screen.getByRole('heading', { name: 'Procesión' })).toBeInTheDocument()
    expect(screen.getByLabelText('N.º de túnica')).toBeInTheDocument()
  })

  it('enseña su n.º de túnica y de capirote o faraona, y los manda (vacío = null)', async () => {
    const user = userEvent.setup()
    responder({ ...ficha, numeroTunica: 'M-23' })
    montar()
    await screen.findByDisplayValue('Rocío')
    expect(screen.getByLabelText('N.º de túnica')).toHaveValue('M-23')
    expect(screen.getByLabelText('N.º de túnica')).toHaveAttribute('placeholder', 'M-23')

    await user.type(screen.getByLabelText('N.º de capirote o faraona'), 'L-7')
    await user.clear(screen.getByLabelText('N.º de túnica'))
    const enviar = vi.fn().mockResolvedValue(new Response(JSON.stringify(ficha), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', enviar)
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    const [, opciones] = await vi.waitFor(() => { expect(enviar).toHaveBeenCalled(); return enviar.mock.calls[0] })
    const cuerpo = JSON.parse(opciones.body as string)
    expect(cuerpo).toMatchObject({ numeroTunica: null, numeroTocado: 'L-7' })
    expect(cuerpo).not.toHaveProperty('tunica')
    expect(cuerpo).not.toHaveProperty('tallaNueva')
  })

  it('no enseña el listado del censo mientras se edita', async () => {
    responder(ficha)
    montar()
    await screen.findByDisplayValue('Rocío')
    expect(screen.queryByRole('heading', { name: /gestión de hermanos/i })).not.toBeInTheDocument()
  })

  it('manda solo la ficha, y las fechas solo si se han tocado', async () => {
    const user = userEvent.setup()
    responder(ficha)
    montar()
    const dni = await screen.findByLabelText('Número')
    await user.clear(dni)
    await user.type(dni, '20000001Y')

    const enviar = vi.fn().mockResolvedValue(new Response(JSON.stringify(ficha), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', enviar)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const [, opciones] = await vi.waitFor(() => {
      expect(enviar).toHaveBeenCalled()
      return enviar.mock.calls[0]
    })
    const cuerpo = JSON.parse(opciones.body as string)
    // El número viaja con su tipo: el servidor comprueba uno con el otro.
    expect(cuerpo).toMatchObject({ tipoDocumento: 'DNI', dni: '20000001Y' })
    // Los apellidos van por separado: los dos juntos los compone el servidor.
    expect(cuerpo).toMatchObject({ primerApellido: 'Gómez Marín' })
    expect(cuerpo).not.toHaveProperty('apellidos')
    // Sin tocarlas, las fechas no viajan: reenviarlas las reescribía en el servidor.
    expect(cuerpo).not.toHaveProperty('fechaNacimiento')
    expect(cuerpo).not.toHaveProperty('fechaAlta')
    // Sin datos bancarios: no son de esta pantalla.
    expect(cuerpo).not.toHaveProperty('iban')
    // Ni altas ni bajas: la ficha ya no manda `activo` ni toca la baja.
    expect(cuerpo).not.toHaveProperty('activo')
    expect(cuerpo).not.toHaveProperty('fechaBaja')
  })

  it('una fecha que se cambia sí se manda, en formato de día', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ficha)
    montar()
    fireEvent.change(await screen.findByLabelText('Fecha de alta'), { target: { value: '2019-02-11' } })
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const guardado = await vi.waitFor(() => {
      const put = llamadas.find((l) => l.metodo === 'PUT')
      expect(put).toBeDefined()
      return put!
    })
    expect(guardado.cuerpo).toMatchObject({ fechaAlta: '2019-02-11' })
    expect(guardado.cuerpo).not.toHaveProperty('fechaNacimiento')
  })

  it('no enseña ni manda los datos ocultos (natural de, profesión, segundo correo, jura, medalla, presentado por, tratamiento)', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ficha)
    montar()
    await screen.findByLabelText('Fecha de bautismo')
    for (const etiqueta of ['Natural de', 'Profesión', 'Segundo correo', 'Fecha de jura', 'Imposición de la medalla', 'Presentado por', 'Presentado también por', 'Tratamiento']) {
      expect(screen.queryByLabelText(etiqueta)).not.toBeInTheDocument()
    }
    await user.type(screen.getByRole('textbox', { name: 'Bautizado/a en' }), 'Málaga')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const guardado = await vi.waitFor(() => {
      const put = llamadas.find((l) => l.metodo === 'PUT')
      expect(put).toBeDefined()
      return put!
    })
    // Lo guardado de antes se queda: ni se vacía ni se reescribe.
    for (const campo of ['lugarNacimiento', 'profesion', 'email2', 'fechaJura', 'fechaMedalla', 'presentadoPor', 'presentadoPor2', 'tratamiento']) {
      expect(guardado.cuerpo).not.toHaveProperty(campo)
    }
  })

  it('enseña el alta en el día de Madrid, no en el de UTC', async () => {
    // Aprobada a las 00:30 del 1 de septiembre en Málaga: 22:30 UTC del 31 de agosto.
    responder({ ...ficha, fechaAlta: '2026-08-31T22:30:00.000Z' })
    montar()
    expect(await screen.findByLabelText('Fecha de alta')).toHaveValue('2026-09-01')
    expect(screen.getByText(/en el censo desde el 01\/09\/2026/i)).toBeInTheDocument()
  })

  it('no tiene el interruptor «Hermano activo»', async () => {
    // Era la puerta de atrás: activaba solicitudes sin aprobarlas y, apagado
    // sin fecha, no hacía nada.
    responder(ficha)
    montar()
    await screen.findByDisplayValue('Rocío')
    expect(screen.queryByRole('checkbox', { name: /hermano activo/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Fecha de baja')).not.toBeInTheDocument()
  })

  it('la baja y la reactivación ya no están aquí: viven en la cabecera de la ficha del censo', async () => {
    servidor(() => ficha)
    const { unmount } = montar()
    await screen.findByDisplayValue('Rocío')
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
    unmount()
    servidor(() => deBaja)
    montar()
    await screen.findByLabelText('Fecha de baja')
    expect(screen.queryByRole('button', { name: 'Reactivar' })).not.toBeInTheDocument()
  })

  it('en una ficha de baja se corrige la fecha de baja al guardar', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => deBaja)
    montar()
    const fechaBaja = await screen.findByLabelText('Fecha de baja')
    expect(fechaBaja).toHaveValue('2024-05-10')
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
    fireEvent.change(fechaBaja, { target: { value: '2024-05-01' } })

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const guardado = await vi.waitFor(() => {
      const put = llamadas.find((l) => l.metodo === 'PUT')
      expect(put).toBeDefined()
      return put!
    })
    expect(guardado.cuerpo).toMatchObject({ fechaBaja: '2024-05-01' })
    // Sin número: a una ficha de baja se lo da «Reactivar».
    expect(guardado.cuerpo).not.toHaveProperty('numeroHermano')
  })

  it('una solicitud pendiente no se da de alta ni de baja desde aquí: remite a Solicitudes', async () => {
    servidor(() => pendiente)
    montar()
    expect(await screen.findByText(/solicitud de alta pendiente/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ir a solicitudes/i })).toHaveAttribute('href', '/cms/hermanos?vista=solicitudes')
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reactivar' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Número de hermano')).toBeDisabled()
  })

  it('en un dependiente enseña de quién depende y ofrece emanciparlo', async () => {
    responder(dependiente)
    montar(43)
    expect(await screen.findByText(/depende de la cuenta/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /emancipar/i })).toBeInTheDocument()
  })

  // La API no manda la cuenta de custodia (su correo es relleno): sin esto
  // decía «Depende de la cuenta de otro hermano», que no es verdad.
  it('en una ficha del censo importado dice que no tiene cuenta, no de quién depende', async () => {
    responder({ ...dependiente, user: null, enCensoImportado: true })
    montar(43)
    expect(await screen.findByText(/no tiene cuenta: está en el censo importado/i)).toBeInTheDocument()
    expect(screen.queryByText(/depende de la cuenta/i)).not.toBeInTheDocument()
  })

  // No hay familia de la que emanciparse: lo que se le da es la cuenta que
  // no tiene. El camino es el mismo (cuenta nueva y enlace para la contraseña).
  it('a un adulto del censo importado le ofrece darle cuenta propia, no emanciparlo', async () => {
    responder({ ...dependiente, user: null, enCensoImportado: true })
    montar(43)
    const user = userEvent.setup()
    const dar = await screen.findByRole('button', { name: 'Darle cuenta propia' })
    // Antes de abrir el diálogo: abierto, el resto queda aria-hidden y esto pasaría sin mirar.
    expect(screen.queryByRole('button', { name: /emancipar/i })).not.toBeInTheDocument()
    await user.click(dar)
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByText(`Darle cuenta propia a ${dependiente.nombre} ${dependiente.apellidos}`)).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Crear su cuenta' })).toBeInTheDocument()
  })

  it('avisa de que ya tiene edad para tener cuenta propia', async () => {
    responder(dependiente)
    montar(43)
    expect(await screen.findByText(/ya ha cumplido 18/i)).toBeInTheDocument()
  })

  it('a un menor no se le deja emancipar', async () => {
    // El servidor lo rechaza igualmente; aquí se explica antes de intentarlo.
    const hace15 = new Date()
    hace15.setFullYear(hace15.getFullYear() - 15)
    responder({ ...dependiente, fechaNacimiento: hace15.toISOString() })
    montar(43)
    expect(await screen.findByText(/cuando cumpla 18 años/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /emancipar/i })).toBeDisabled()
  })

  it('el botón del diálogo de emancipar no responde mientras trabaja', async () => {
    const user = userEvent.setup()
    const respuesta = diferida<unknown>()
    const llamadas = servidor((_url, metodo) => (metodo === 'POST' ? respuesta.promesa : dependiente))
    montar(43)
    await user.click(await screen.findByRole('button', { name: /emancipar/i }))
    await user.type(screen.getByLabelText(/correo del hermano/i), 'pablo@ejemplo.invalido')
    await user.click(screen.getByRole('button', { name: 'Emancipar hermano' }))

    const ocupado = screen.getByRole('button', { name: /creando la cuenta/i })
    expect(ocupado).toBeDisabled()
    expect(llamadas.filter((l) => l.metodo === 'POST')).toHaveLength(1)
    respuesta.resolver({ id: 99, email: 'pablo@ejemplo.invalido', nombre: 'Pablo' })
    expect(await screen.findByText(/se ha creado la cuenta/i)).toBeInTheDocument()
  })

  it('en un titular no ofrece emancipar: ya tiene su cuenta', async () => {
    responder(ficha)
    montar(42)
    await screen.findByDisplayValue('Rocío')
    expect(screen.queryByRole('button', { name: /emancipar/i })).not.toBeInTheDocument()
  })

  it('emancipar pide el correo y confirma antes de crear la cuenta', async () => {
    const user = userEvent.setup()
    responder(dependiente)
    montar(43)
    await user.click(await screen.findByRole('button', { name: /emancipar/i }))
    await user.type(screen.getByLabelText(/correo del hermano/i), 'pablo@ejemplo.invalido')

    const enviar = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 99, email: 'pablo@ejemplo.invalido', nombre: 'Pablo' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', enviar)
    await user.click(screen.getByRole('button', { name: 'Emancipar hermano' }))

    const [url, opciones] = await vi.waitFor(() => {
      expect(enviar).toHaveBeenCalled()
      return enviar.mock.calls[0]
    })
    expect(url).toContain('/hermanos/admin/43/emancipar')
    expect(JSON.parse(opciones.body as string)).toEqual({ newEmail: 'pablo@ejemplo.invalido' })
    // Nadie ha escrito una contraseña en ningún sitio: eso es lo que se buscaba.
    expect(opciones.body as string).not.toMatch(/password/i)
  })

  it('sin tocar el documento no lo manda: uno del censo con la letra mal no impide guardar', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ficha)
    montar()
    const nombre = await screen.findByDisplayValue('Rocío')
    await user.type(nombre, 'a')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const guardado = await vi.waitFor(() => {
      const put = llamadas.find((l) => l.metodo === 'PUT')
      expect(put).toBeDefined()
      return put!.cuerpo
    })
    expect(guardado).not.toHaveProperty('dni')
    expect(guardado).not.toHaveProperty('tipoDocumento')
  })

  it('guarda un pasaporte con su tipo', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ficha)
    montar()
    await user.click(await screen.findByRole('combobox', { name: 'Documento' }))
    await user.click(screen.getByRole('option', { name: 'Pasaporte' }))
    const numero = screen.getByLabelText('Número')
    await user.clear(numero)
    await user.type(numero, 'ab 123456')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const guardado = await vi.waitFor(() => {
      const put = llamadas.find((l) => l.metodo === 'PUT')
      expect(put).toBeDefined()
      return put!.cuerpo
    })
    expect(guardado).toMatchObject({ tipoDocumento: 'PASAPORTE', dni: 'AB123456' })
  })

  it('un número que no vale para su tipo no se manda y se dice por qué', async () => {
    const user = userEvent.setup()
    const llamadas = servidor(() => ficha)
    montar()
    const numero = await screen.findByLabelText('Número')
    await user.clear(numero)
    await user.type(numero, '20000001X')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText(/revisa el dni/i)).toBeInTheDocument()
    expect(llamadas.filter((l) => l.metodo === 'PUT')).toHaveLength(0)
  })

  it('al emancipar a quien no tiene documento, lo pide con su tipo', async () => {
    const user = userEvent.setup()
    const llamadas = servidor((_url, metodo) => (metodo === 'POST' ? { id: 99, email: 'pablo@ejemplo.invalido', nombre: 'Pablo' } : { ...dependiente, dni: null }))
    montar(43)
    await user.click(await screen.findByRole('button', { name: /emancipar/i }))
    await user.type(screen.getByLabelText(/correo del hermano/i), 'pablo@ejemplo.invalido')
    const boton = screen.getByRole('button', { name: 'Emancipar hermano' })
    expect(boton).toBeDisabled()

    const dialogo = screen.getByRole('dialog')
    await user.click(within(dialogo).getByRole('combobox', { name: 'Documento' }))
    await user.click(screen.getByRole('option', { name: 'NIE' }))
    await user.type(within(dialogo).getByLabelText('Número'), 'X1234567L')
    expect(boton).toBeEnabled()
    await user.click(boton)

    const post = await vi.waitFor(() => {
      const p = llamadas.find((l) => l.metodo === 'POST')
      expect(p).toBeDefined()
      return p!.cuerpo
    })
    expect(post).toEqual({ newEmail: 'pablo@ejemplo.invalido', newTipoDocumento: 'NIE', newDni: 'X1234567L' })
  })

  it('al guardar vuelve al listado sin preguntar por los cambios', async () => {
    // Los cambios se acaban de guardar: preguntar si se van a perder, justo
    // después de guardarlos, es el aviso más confuso posible.
    const user = userEvent.setup()
    responder(ficha)
    montar()
    const dni = await screen.findByLabelText('Número')
    await user.clear(dni)
    await user.type(dni, '20000001Y')

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('heading', { name: /gestión de hermanos/i })).toBeInTheDocument()
    expect(screen.queryByText(/se van a perder/i)).not.toBeInTheDocument()
  })

  it('explica el fallo si la ficha no carga', async () => {
    responder({ message: 'Hermano no encontrado' }, 404)
    montar()
    expect(await screen.findByRole('alert')).toHaveTextContent(/no se ha podido cargar/i)
  })
})

describe('HermanoEditPage: la foto y la partida', () => {
  it('se ven arriba, y al subir la foto no se pierde lo escrito sin guardar', async () => {
    const user = userEvent.setup()
    const llamadas = servidor((_url, metodo) => (metodo === 'PUT' ? { message: 'Documento guardado', data: { foto: 'nueva.webp' } } : ficha))
    montar()
    expect(await screen.findByText('Falta la partida de bautismo')).toBeInTheDocument()
    const nombre = screen.getByLabelText('Nombre')
    await user.clear(nombre)
    await user.type(nombre, 'Rocío del Mar')
    await user.upload(screen.getByLabelText(/fichero: foto/i), new File(['x'], 'yo.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByText('Foto guardada.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /ver en grande la foto/i })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveValue('Rocío del Mar')
    expect(llamadas.filter((l) => l.metodo === 'PUT').map((l) => l.url)).toEqual([expect.stringContaining('/hermanos/admin/42/foto')])
  })
})
