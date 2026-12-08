import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@mui/material/styles'
import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { renderWithProviders } from '../../../../test/test-utils'
import { crearQueryClientDePruebas } from '../../../../test/queryClient'
import theme from '../../../../theme'
import HazteHermanoPage from '../HazteHermanoPage'

// `delay: null` quita la espera que userEvent mete entre pulsación y
// pulsación: aquí no se comprueba el ritmo de escritura, y con la espera las
// pruebas largas se pasaban del tope en cuanto la batería competía por la CPU.
const usuario = () => userEvent.setup({ delay: null })
type Usuario = ReturnType<typeof usuario>

// Desde el 03-12-2026 el alta pinta una sola pantalla cada vez: las etiquetas
// no se repiten y se buscan en la página entera.
const DATOS: Record<string, string> = {
  Nombre: 'Juan', 'Primer apellido': 'Pérez', 'Segundo apellido (opcional)': 'Ruiz', 'Fecha de nacimiento': '1990-04-12', Número: '12345678Z',
  Dirección: 'Calle Real 14', 'Código postal': '29013', Población: 'Málaga', Teléfono: '600123456',
  Correo: 'juan@ejemplo.es', Contraseña: 'Prueba-2026-Segura', Repítela: 'Prueba-2026-Segura',
}
const TUS_DATOS = ['Nombre', 'Primer apellido', 'Segundo apellido (opcional)', 'Fecha de nacimiento', 'Número']
const DOMICILIO = ['Dirección', 'Código postal', 'Población', 'Teléfono']

const SOLO_YO = /^Solo yo$/
const CON_FAMILIA = /^Yo y mi familia$/
const UN_MENOR = /^Un menor a mi cargo$/

/** Elegir quién se apunta es el «Continuar» de la entrada. */
const elegir = (u: Usuario, nombre: RegExp) => u.click(screen.getByRole('radio', { name: nombre }))

async function rellenar(u: Usuario, etiquetas: string[], datos: Partial<Record<string, string>> = {}) {
  for (const etiqueta of etiquetas) {
    const campo = screen.getByLabelText(etiqueta)
    await u.clear(campo)
    await u.type(campo, datos[etiqueta] ?? DATOS[etiqueta])
  }
}

const pulsar = (u: Usuario, nombre: string | RegExp) => u.click(screen.getByRole('button', { name: nombre }))
const continuar = (u: Usuario) => pulsar(u, 'Continuar')
const enviar = (u: Usuario) => pulsar(u, 'Enviar solicitud')

/** Un desplegable de MUI no es un <select>: se abre y se elige la opción. */
async function escoger(u: Usuario, etiqueta: string, opcion: RegExp) {
  await u.click(screen.getByRole('combobox', { name: etiqueta }))
  await u.click(await screen.findByRole('option', { name: opcion }))
}

/** «Tus datos» de quien se hace hermano: los textos, el documento (DNI, el de partida) y los dos desplegables. */
async function rellenarDatos(u: Usuario, datos: Partial<Record<string, string>> = {}) {
  await rellenar(u, TUS_DATOS, datos)
  await escoger(u, 'Sexo', /^Hombre$/)
  await escoger(u, 'Estado civil', /^Soltero/)
}

/** Su acceso: correo, contraseña dos veces y la política. */
async function rellenarAcceso(u: Usuario, datos: Partial<Record<string, string>> = {}) {
  await rellenar(u, ['Correo', 'Contraseña', 'Repítela'], datos)
  await u.click(screen.getByLabelText(/acepto la política de privacidad/i))
}

/** «Solo yo» de punta a punta, listo para enviar. Bautismo y documentos se dejan en blanco: no son obligatorios. */
async function rellenarTodo(datos: Partial<Record<string, string>> = {}) {
  const u = usuario()
  await elegir(u, SOLO_YO)
  await rellenarDatos(u, datos)
  await continuar(u)
  await rellenar(u, DOMICILIO, datos)
  await continuar(u)
  await continuar(u)
  await continuar(u)
  await rellenarAcceso(u, datos)
  return u
}

/** El título de la pantalla: hay más encabezados (el lateral), este es el de la tarjeta. */
const titulo = () => document.getElementById('paso-titulo')!

const respuesta = (cuerpo: unknown, status: number) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const cuerpoDe = (fetchFalso: ReturnType<typeof vi.fn>) => {
  const cuerpo = fetchFalso.mock.calls[0][1].body
  return cuerpo instanceof FormData ? JSON.parse(String(cuerpo.get('datos'))) : JSON.parse(cuerpo)
}

describe('HazteHermanoPage', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('la entrada nombra las salidas en genérico, y sin Procesión no las nombra', async () => {
    const { unmount } = renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true, modulos: ['procesion'] })
    expect(await screen.findByText(/en los cultos, en sus salidas procesionales y en la labor/)).toBeInTheDocument()
    unmount()
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true, modulos: [] })
    expect(await screen.findByText(/en los cultos y en la labor/)).toBeInTheDocument()
  })

  it('«Solo yo» va en cinco pasos: datos, domicilio, bautismo, documentos y acceso', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    expect(screen.getByText('Paso 1 de 5')).toBeInTheDocument()
    expect(screen.getByText('Después: Domicilio y contacto')).toBeInTheDocument()
    await rellenarDatos(u)
    await continuar(u)
    expect(titulo()).toHaveTextContent('Domicilio y contacto')
    await rellenar(u, DOMICILIO)
    await continuar(u)
    expect(titulo()).toHaveTextContent('Bautismo')
    await continuar(u)
    expect(titulo()).toHaveTextContent('Documentos')
    await continuar(u)
    expect(screen.getByText('Paso 5 de 5')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeInTheDocument()
  }, 30_000)

  it('no pasa de «Tus datos» con un DNI de letra equivocada', async () => {
    const fetchFalso = vi.fn()
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u, { Número: '12345678A' })
    await continuar(u)

    expect(await screen.findByText(/Revisa el DNI/)).toBeInTheDocument()
    expect(titulo()).toHaveTextContent('Tus datos')
    expect(fetchFalso).not.toHaveBeenCalled()
  })

  it('con pasaporte vale un número que no es un DNI', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await u.click(screen.getByRole('radio', { name: 'Pasaporte' }))
    await rellenarDatos(u, { Número: 'PAA123456' })
    await continuar(u)
    expect(titulo()).toHaveTextContent('Domicilio y contacto')
  })

  it('no pasa de «Tus datos» sin sexo ni estado civil', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenar(u, TUS_DATOS)
    await continuar(u)

    expect(await screen.findAllByText('Elige una opción')).toHaveLength(2)
    expect(titulo()).toHaveTextContent('Tus datos')
  })

  it('no pasa del domicilio con un teléfono que no son nueve dígitos', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u)
    await continuar(u)
    await rellenar(u, DOMICILIO, { Teléfono: '95212345' })
    await continuar(u)

    expect(await screen.findByText(/nueve d[ií]gitos/i)).toBeInTheDocument()
    expect(titulo()).toHaveTextContent('Domicilio y contacto')
  })

  it('el bautismo no es obligatorio, pero no puede ser anterior al nacimiento', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u)
    await continuar(u)
    await rellenar(u, DOMICILIO)
    await continuar(u)

    await rellenar(u, ['Fecha de bautismo (opcional)'], { 'Fecha de bautismo (opcional)': '1989-01-01' })
    await continuar(u)
    expect(await screen.findByText(/anterior al nacimiento/i)).toBeInTheDocument()
    await u.clear(screen.getByLabelText('Fecha de bautismo (opcional)'))
    await continuar(u)
    expect(titulo()).toHaveTextContent('Documentos')
  })

  it('las dos contraseñas tienen que coincidir', async () => {
    const fetchFalso = vi.fn()
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = await rellenarTodo({ Repítela: 'Otra-2026-Distinta' })
    await enviar(u)
    expect(await screen.findByText('No coincide con la contraseña')).toBeInTheDocument()
    expect(fetchFalso).not.toHaveBeenCalled()
  }, 30_000)

  it('conserva lo escrito al volver atrás', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u)
    await continuar(u)
    await pulsar(u, 'Atrás')

    expect(titulo()).toHaveTextContent('Tus datos')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Juan')
    expect(screen.getByLabelText('Número')).toHaveValue('12345678Z')
  })

  it('«atrás» del navegador vuelve al paso anterior con lo escrito; salir de la página pregunta antes', async () => {
    // En el móvil, el gesto de «atrás» salía de la página y se llevaba la solicitud entera.
    const router = createMemoryRouter(
      [{ path: '/', element: <p>Portada</p> }, { path: '/hazte-hermano', element: <HazteHermanoPage /> }],
      { initialEntries: ['/', '/hazte-hermano'], initialIndex: 1 },
    )
    render(<QueryClientProvider client={crearQueryClientDePruebas()}><ThemeProvider theme={theme}><RouterProvider router={router} /></ThemeProvider></QueryClientProvider>)
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u)
    await continuar(u)
    expect(router.state.location.search).toBe('?paso=2')
    // La dirección cambia en una transición que puede quedar fuera del `act`
    // de la pulsación: sin dejarla terminar, el «atrás» la pisa en el mismo lote.
    await act(() => new Promise((listo) => setTimeout(listo, 0)))

    await act(() => router.navigate(-1))
    await waitFor(() => expect(titulo()).toHaveTextContent('Tus datos'))
    expect(screen.getByLabelText('Nombre')).toHaveValue('Juan')

    // Hasta la entrada, y de ahí fuera de la página: eso ya pregunta.
    await act(() => router.navigate(-1))
    await act(() => router.navigate(-1))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByText('¿Dejar la solicitud a medias?')).toBeInTheDocument()
    await u.click(within(dialogo).getByRole('button', { name: 'Seguir con la solicitud' }))
    expect(router.state.location.pathname).toBe('/hazte-hermano')
  })

  /** La página en su ruta, para llegar con un parámetro como lo hace el acceso. */
  const montarEn = (url: string) => {
    const router = createMemoryRouter([{ path: '/hazte-hermano', element: <HazteHermanoPage /> }], { initialEntries: [url] })
    render(<QueryClientProvider client={crearQueryClientDePruebas()}><ThemeProvider theme={theme}><RouterProvider router={router} /></ThemeProvider></QueryClientProvider>)
    return router
  }

  it('con «?ya-soy-hermano=1» cambian los textos, y sin él son los de siempre', async () => {
    montarEn('/hazte-hermano?ya-soy-hermano=1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Date de alta en la web' })).toBeInTheDocument()
    expect(screen.getByText('Ya soy hermano')).toBeInTheDocument()
    expect(screen.queryByText('Solicitud de ingreso')).not.toBeInTheDocument()
    expect(screen.getByText(/Si ya eres hermano pero aún no entras en la web, rellena tus datos como los tiene Secretaría\. Los cotejan con el censo y te avisan por correo cuando tu cuenta esté lista\./)).toBeInTheDocument()
    expect(screen.getByText('¿A quién das de alta?')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '¿Aún no eres hermano? Pide el ingreso' })).toHaveAttribute('href', '/hazte-hermano')
    expect(screen.getByText('Tu cuenta, con tu documento y tu correo.')).toBeInTheDocument()
    expect(screen.getByText('Tú y los de casa que también son hermanos, cada adulto con su cuenta.')).toBeInTheDocument()
    expect(screen.getByText('Es hermano y llevarás su ficha desde tu cuenta.')).toBeInTheDocument()
  })

  it('sin el parámetro no sale nada del modo «ya soy hermano»', async () => {
    montarEn('/hazte-hermano')
    expect(await screen.findByRole('heading', { level: 1, name: 'Hazte hermano' })).toBeInTheDocument()
    expect(screen.getByText('Solicitud de ingreso')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Pide el ingreso/ })).not.toBeInTheDocument()
    expect(screen.getByText('Tu alta, con tu documento y tu correo.')).toBeInTheDocument()
  })

  it('el parámetro sobrevive al cambiar de paso y el envío lleva diceQueYaEsHermano', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 1, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    const router = montarEn('/hazte-hermano?ya-soy-hermano=1')
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u)
    await continuar(u)
    expect(router.state.location.search).toContain('ya-soy-hermano=1')
    expect(router.state.location.search).toContain('paso=2')
    await rellenar(u, DOMICILIO)
    await continuar(u)
    await continuar(u)
    await continuar(u)
    await rellenarAcceso(u)
    await enviar(u)
    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    expect(cuerpoDe(fetchFalso).diceQueYaEsHermano).toBe(true)
  }, 30_000)

  it('sin el parámetro, el envío no lleva diceQueYaEsHermano', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 1, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = await rellenarTodo()
    await enviar(u)
    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    expect(cuerpoDe(fetchFalso).diceQueYaEsHermano).toBeUndefined()
  }, 30_000)

  it('manda el documento y el teléfono normalizados, con su tipo', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 1, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = await rellenarTodo({ Número: '12345678-z', Teléfono: '+34 600 12 34 56' })
    await enviar(u)

    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    const cuerpo = cuerpoDe(fetchFalso)
    expect(cuerpo.usuario).toMatchObject({
      tipoDocumento: 'DNI', dni: '12345678Z', telefono: '600123456', fechaNacimiento: '1990-04-12',
      provincia: 'Málaga', pais: 'España', boletin: false, aceptarPolitica: true,
    })
    // Su ficha y nadie más, y sin cuota: todo se paga en Secretaría.
    expect(cuerpo.titular).toMatchObject({ sexo: 'HOMBRE', estadoCivil: 'SOLTERO' })
    expect(cuerpo.pago).toBeUndefined()
    expect(cuerpo.menores).toBeUndefined()
    expect(cuerpo.adultos).toBeUndefined()
  }, 30_000)

  it('vuelve al paso del campo que rechaza el servidor y lo enfoca', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({
      status: 'error',
      message: 'Error de validación',
      errors: [{ field: 'usuario.dni', message: 'ese documento ya está registrado' }],
    }, 400)))
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = await rellenarTodo()
    await enviar(u)

    expect(await screen.findByText('ese documento ya está registrado')).toBeInTheDocument()
    expect(titulo()).toHaveTextContent('Tus datos')
    expect(screen.getByLabelText('Número')).toHaveFocus()
  }, 30_000)

  it('sustituye el formulario por la confirmación: entrará cuando Secretaría apruebe', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ fichas: 1, message: 'ok' }, 201)))
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = await rellenarTodo()
    await enviar(u)

    // El título recibe el foco: quien va con teclado o lector de pantalla se entera del cambio.
    const confirmacion = await screen.findByRole('heading', { name: /Gracias, Juan. Solicitud enviada/ })
    expect(confirmacion).toHaveFocus()
    expect(screen.getByText('juan@ejemplo.es')).toBeInTheDocument()
    expect(screen.getByText(/cuando la apruebe, podrás entrar/)).toBeInTheDocument()
    // El servidor responde igual aunque el correo ya estuviera: no se promete que esté tramitada.
    expect(screen.queryByText(/está en Secretaría/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enviar solicitud' })).not.toBeInTheDocument()
    // No subió la foto ni la partida: se le recuerda traerlas.
    expect(screen.getByText(/Si no subiste alguna foto o partida/)).toBeInTheDocument()
  }, 30_000)

  it('con foto o partida, el alta va en multipart con cada documento en su campo', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 1, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u)
    await continuar(u)
    await rellenar(u, DOMICILIO)
    await continuar(u)
    await continuar(u)

    // Una foto que no es JPG ni PNG se señala antes de enviar. `applyAccept:
    // false`: el selector del sistema ya la escondería, pero se puede arrastrar.
    const subir = userEvent.setup({ delay: null, applyAccept: false })
    await subir.upload(screen.getByLabelText('Foto'), new File(['x'], 'foto.gif', { type: 'image/gif' }))
    expect(await screen.findByText('La foto tiene que ser JPG o PNG')).toBeInTheDocument()
    await u.upload(screen.getByLabelText('Foto'), new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))
    await u.upload(screen.getByLabelText('Partida de bautismo'), new File(['%PDF-1.4'], 'partida.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText('partida.pdf')).toBeInTheDocument()
    await continuar(u)
    await rellenarAcceso(u)
    await enviar(u)

    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    const cuerpo = fetchFalso.mock.calls[0][1].body as FormData
    expect(cuerpo).toBeInstanceOf(FormData)
    expect(JSON.parse(String(cuerpo.get('datos'))).titular).toMatchObject({ sexo: 'HOMBRE' })
    expect((cuerpo.get('foto') as File).name).toBe('foto.jpg')
    expect((cuerpo.get('certificadoBautismo') as File).name).toBe('partida.pdf')
    // Lo subió todo: recordarle que traiga la foto o la partida sobra.
    await screen.findByRole('heading', { name: /Solicitud enviada/ })
    expect(screen.queryByText(/Si no subiste alguna foto o partida/)).not.toBeInTheDocument()
  }, 30_000)

  it('el código postal rellena la provincia, sin pisar lo escrito a mano', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, SOLO_YO)
    await rellenarDatos(u)
    await continuar(u)

    expect(screen.getByLabelText('País (opcional)')).toHaveValue('España')
    await rellenar(u, ['Código postal'], { 'Código postal': '41004' })
    expect(screen.getByLabelText('Provincia (opcional)')).toHaveValue('Sevilla')

    await u.clear(screen.getByLabelText('Provincia (opcional)'))
    await u.type(screen.getByLabelText('Provincia (opcional)'), 'Mi provincia')
    await rellenar(u, ['Código postal'], { 'Código postal': '28013' })
    expect(screen.getByLabelText('Provincia (opcional)')).toHaveValue('Mi provincia')
  })

  /** «Yo y mi familia» hasta la lista de la familia. */
  async function hastaLaFamilia(u: Usuario) {
    await elegir(u, CON_FAMILIA)
    await rellenarDatos(u)
    await continuar(u)
    await rellenar(u, DOMICILIO)
    await continuar(u)
    await continuar(u)
    await continuar(u)
    expect(titulo()).toHaveTextContent('Tu familia')
  }

  async function anadirMenor(u: Usuario, datos: Record<string, string>, parentesco?: RegExp) {
    await pulsar(u, 'Añadir un menor')
    await rellenar(u, Object.keys(datos), datos)
    if (parentesco) await escoger(u, 'Es tu…', parentesco)
    await continuar(u)
    expect(titulo()).toHaveTextContent('Bautismo y documentos')
  }

  it('en «Yo y mi familia» cada menor va en dos pantallas, y se pueden apuntar dos', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 3, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await hastaLaFamilia(u)

    await anadirMenor(u, { Nombre: 'Lucía', 'Primer apellido': 'Pérez', 'Fecha de nacimiento': '2017-04-12' })
    expect(screen.getByText(/Tu familia · Lucía, 2 de 2/)).toBeInTheDocument()
    await rellenar(u, ['Fecha de bautismo (opcional)'], { 'Fecha de bautismo (opcional)': '2017-06-10' })
    await pulsar(u, 'Añadir a la familia')
    await anadirMenor(u, { Nombre: 'Martín', 'Primer apellido': 'Pérez', 'Fecha de nacimiento': '2019-06-30' })
    await pulsar(u, 'Añadir a la familia')

    expect(screen.getByRole('button', { name: 'Editar a Lucía Pérez' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar a Martín Pérez' })).toBeInTheDocument()
    await continuar(u)
    await rellenarAcceso(u)
    // En nombre de los menores, aparte de la suya.
    await u.click(screen.getByLabelText(/En nombre de Lucía y Martín/))
    await enviar(u)

    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    const cuerpo = cuerpoDe(fetchFalso)
    expect(cuerpo.menores).toHaveLength(2)
    expect(cuerpo.menores[0]).toMatchObject({ nombre: 'Lucía', parentesco: 'HIJO', fechaBautismo: '2017-06-10' })
    expect(cuerpo.menores[1]).toMatchObject({ nombre: 'Martín' })
    // Sin documento ni correo no se mandan esos campos: el servidor los quiere ausentes.
    expect(cuerpo.menores[0].dni).toBeUndefined()
    expect(cuerpo.menores[0].tipoDocumento).toBeUndefined()
    expect(cuerpo.usuario.autorizaImagenMenores).toBe(true)
  }, 60_000)

  it('el aviso de la lista vacía se va al añadir a alguien', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await hastaLaFamilia(u)
    await continuar(u)
    expect(await screen.findByText('Añade al menos a un familiar')).toBeInTheDocument()

    await anadirMenor(u, { Nombre: 'Lucía', 'Primer apellido': 'Pérez', 'Fecha de nacimiento': '2017-04-12' })
    await pulsar(u, 'Añadir a la familia')
    expect(titulo()).toHaveTextContent('Tu familia')
    // Seguía ahí con Lucía ya en la lista (recorrido del 04-12).
    expect(screen.queryByText('Añade al menos a un familiar')).not.toBeInTheDocument()
  }, 30_000)

  it('«Atrás» desde los datos de un menor recién añadido lo quita de la lista', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await hastaLaFamilia(u)
    await pulsar(u, 'Añadir un menor')
    await rellenar(u, ['Nombre'], { Nombre: 'Lucía' })
    await pulsar(u, 'Atrás')

    expect(titulo()).toHaveTextContent('Tu familia')
    expect(screen.queryByRole('button', { name: /Editar a Lucía/ })).not.toBeInTheDocument()
  }, 30_000)

  it('otro adulto pone su acceso en su pantalla; si no está, le llega una invitación', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 2, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await hastaLaFamilia(u)

    await pulsar(u, 'Añadir un adulto')
    await rellenar(u, ['Nombre', 'Primer apellido', 'Fecha de nacimiento', 'Número'], {
      Nombre: 'María', 'Primer apellido': 'Martín', 'Fecha de nacimiento': '1982-03-14', Número: '00000000T',
    })
    await escoger(u, 'Sexo', /^Mujer$/)
    await escoger(u, 'Estado civil', /^Casad/)
    await continuar(u)
    await pulsar(u, 'Añadir a la familia')
    expect(screen.getByText(/pondrá su acceso al final/)).toBeInTheDocument()

    await continuar(u)
    expect(titulo()).toHaveTextContent('Tu acceso')
    await rellenarAcceso(u)
    await continuar(u)

    expect(titulo()).toHaveTextContent('Acceso de María')
    expect(screen.getByText(/María, esta pantalla es tuya/)).toBeInTheDocument()
    expect(screen.getByText(/Lo rellena María/)).toBeInTheDocument()
    await pulsar(u, 'María no está ahora')
    // El correo tenía el foco: pulsar el enlace lo dejaba en rojo sin haber escrito nada.
    expect(screen.getByLabelText('Su correo')).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Su correo')).toHaveFocus()
    expect(screen.getByText(/Lo rellenas tú por María/)).toBeInTheDocument()
    await rellenar(u, ['Su correo'], { 'Su correo': 'maria@ejemplo.es' })
    await enviar(u)

    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    const cuerpo = cuerpoDe(fetchFalso)
    expect(cuerpo.adultos).toEqual([expect.objectContaining({
      nombre: 'María', primerApellido: 'Martín', fechaNacimiento: '1982-03-14', parentesco: 'CONYUGE',
      tipoDocumento: 'DNI', dni: '00000000T', email: 'maria@ejemplo.es', sexo: 'MUJER', estadoCivil: 'CASADO',
    })])
    // Sin acceso ni domicilio: le llega la invitación y vive en el mismo sitio.
    expect(cuerpo.adultos[0].acceso).toBeUndefined()
    expect(cuerpo.adultos[0].domicilio).toBeUndefined()
    expect(await screen.findByText(/A María le llegará un correo/)).toBeInTheDocument()
  }, 60_000)

  it('el adulto que está delante pone su contraseña y acepta lo suyo', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 2, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await hastaLaFamilia(u)
    await pulsar(u, 'Añadir un adulto')
    await rellenar(u, ['Nombre', 'Primer apellido', 'Fecha de nacimiento', 'Número'], {
      Nombre: 'María', 'Primer apellido': 'Martín', 'Fecha de nacimiento': '1982-03-14', Número: '00000000T',
    })
    await escoger(u, 'Sexo', /^Mujer$/)
    await escoger(u, 'Estado civil', /^Casad/)
    await continuar(u)
    await pulsar(u, 'Añadir a la familia')
    await continuar(u)
    await rellenarAcceso(u)
    await continuar(u)

    // Sin aceptar la política no se envía: no la puede aceptar otro por ella.
    await rellenar(u, ['Tu correo', 'Contraseña', 'Repítela'], { 'Tu correo': 'maria@ejemplo.es' })
    await enviar(u)
    expect(await screen.findByText('Tiene que aceptar la política de privacidad')).toBeInTheDocument()
    expect(fetchFalso).not.toHaveBeenCalled()

    await u.click(screen.getByLabelText(/acepto la política de privacidad/i))
    await enviar(u)
    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    expect(cuerpoDe(fetchFalso).adultos[0].acceso).toMatchObject({ password: DATOS.Contraseña, aceptarPolitica: true })
    expect(await screen.findByText(/María también podrá entrar/)).toBeInTheDocument()
  }, 60_000)

  it('un adulto menor de edad no pasa: se apunta como menor', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await hastaLaFamilia(u)
    await pulsar(u, 'Añadir un adulto')
    await rellenar(u, ['Fecha de nacimiento'], { 'Fecha de nacimiento': '2015-05-05' })
    await continuar(u)

    expect(await screen.findByText(/apúntalo como menor/i)).toBeInTheDocument()
    expect(titulo()).toHaveTextContent('Sus datos')
  }, 30_000)

  it('avisa de la autorización cuando el menor no es hijo suyo', async () => {
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await hastaLaFamilia(u)
    expect(screen.queryByText(/autorización firmada/i)).not.toBeInTheDocument()
    await anadirMenor(u, { Nombre: 'Lucía', 'Primer apellido': 'Cano', 'Fecha de nacimiento': '2017-04-12' }, /sobrino/i)
    await pulsar(u, 'Añadir a la familia')
    expect(await screen.findByText(/autorización firmada/i)).toBeInTheDocument()
  }, 30_000)

  it('«Un menor a mi cargo» empieza por el menor y no pide a quien lo apunta ni sexo ni bautismo', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(respuesta({ fichas: 1, message: 'ok' }, 201))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()
    await elegir(u, UN_MENOR)

    // Su primera pantalla sale ya: se viene a apuntarlo.
    expect(titulo()).toHaveTextContent('Datos del menor')
    await rellenar(u, ['Nombre', 'Primer apellido', 'Fecha de nacimiento'], { Nombre: 'Lucía', 'Primer apellido': 'Pérez', 'Fecha de nacimiento': '2017-04-12' })
    await continuar(u)
    expect(titulo()).toHaveTextContent('Bautismo y documentos')
    await pulsar(u, 'Guardar a Lucía')
    expect(titulo()).toHaveTextContent('Los menores que apuntas')
    expect(screen.getByRole('button', { name: 'Añadir otro menor' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Añadir un adulto' })).not.toBeInTheDocument()
    await continuar(u)

    expect(screen.queryByRole('combobox', { name: 'Sexo' })).not.toBeInTheDocument()
    await rellenar(u, TUS_DATOS)
    await continuar(u)
    await rellenar(u, DOMICILIO)
    await continuar(u)
    expect(screen.queryByLabelText('Foto')).not.toBeInTheDocument()
    await rellenarAcceso(u)
    await enviar(u)

    await waitFor(() => expect(fetchFalso).toHaveBeenCalled())
    const cuerpo = cuerpoDe(fetchFalso)
    expect(cuerpo.titular).toBeUndefined()
    expect(cuerpo.menores).toHaveLength(1)
    expect(cuerpo.adultos).toBeUndefined()
  }, 60_000)

  it('la reactivación se pide desde un acceso fijo, sin pasar por el alta', async () => {
    const fetchFalso = vi.fn()
      .mockResolvedValueOnce(respuesta({ message: 'Si hay una ficha a tu nombre, Secretaría la revisará y se pondrá en contacto contigo.' }, 200))
    vi.stubGlobal('fetch', fetchFalso)
    renderWithProviders(<HazteHermanoPage />, { routerDeDatos: true })
    const u = usuario()

    await u.click(screen.getByRole('button', { name: /¿Fuiste hermano\? Pide la reactivación/ }))
    const dialogo = await screen.findByRole('dialog')
    await u.type(within(dialogo).getByLabelText('DNI/NIE'), '12345678z')
    await u.type(within(dialogo).getByLabelText('Email'), 'juan@ejemplo.es')
    await u.click(within(dialogo).getByRole('button', { name: 'Pedir la reactivación' }))

    expect(await within(dialogo).findByText(/Secretaría la revisará/i)).toBeInTheDocument()
    expect(String(fetchFalso.mock.calls[0][0])).toContain('/auth/reactivacion')
    expect(JSON.parse(fetchFalso.mock.calls[0][1].body)).toEqual({ dni: '12345678Z', email: 'juan@ejemplo.es' })
  })
})
