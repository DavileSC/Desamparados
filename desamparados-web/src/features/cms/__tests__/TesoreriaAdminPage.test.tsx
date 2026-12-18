import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../test/test-utils'
import TesoreriaAdminPage from '../TesoreriaAdminPage'
import { useAuthStore } from '../../altas/auth/store'

function responder(total: number) {
  // mockImplementation, no mockResolvedValue: esta pantalla llama a fetch más
  // de una vez (carga inicial y al cambiar de año), y compartir una única
  // instancia de Response rompería el segundo `.text()` con la Fetch API real
  // (el cuerpo solo se puede leer una vez).
  return vi.fn().mockImplementation(() => Promise.resolve(new Response(
    JSON.stringify({ data: [], meta: { total, page: 1, limit: 20, totalPages: Math.ceil(total / 20) } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )))
}

const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } }))

const recibo = (id: number, estado: string, concepto: string) => ({
  id, year: 2026, concepto, importe: '25.00', fechaEmision: '2026-01-10T10:00:00.000Z', estado,
  fechaPago: null, metodoPago: null, hermano: { id: 5, nombre: 'Ana', apellidos: 'Pérez Ruiz', numeroHermano: 12 },
  // Hoy un remesado siempre va en una remesa; los de antes pueden no llevarla.
  remesaId: estado === 'REMESADO' ? 3 : null,
})

/**
 * Un servidor de mentira que responde según la ruta: el listado, el buscador
 * de hermanos, la emisión y el cobro. Cada respuesta es una instancia nueva
 * (el cuerpo de un Response solo se lee una vez).
 */
function servidor(recibos: unknown[] = []) {
  return vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const ruta = String(url)
    if (ruta.includes('/recibos/admin/hermanos')) return json([{ id: 5, nombre: 'Ana', apellidos: 'Pérez Ruiz', numeroHermano: 12 }])
    if (init?.method === 'POST' && /\/recibos\/admin$/.test(ruta)) return json({ message: 'Recibo «Cuota anual (reemisión)» emitido.', reciboId: 90, estado: 'PENDIENTE' }, 201)
    if (init?.method === 'POST' && ruta.endsWith('/pagar')) return json({ message: 'Recibo cobrado correctamente.', reciboId: 1, estado: 'PAGADO' })
    if (init?.method === 'POST' && ruta.endsWith('/recibos/admin/cobrar')) return json({ message: 'Cobrado: 25,00 €.', cobrados: 1, total: 25 })
    if (init?.method === 'POST' && ruta.endsWith('/perdida')) return json({ message: 'Papeleta dada por perdida: ya no se pide.', reemisionId: 99 })
    if (init?.method === 'PUT') return json({ message: 'Recibo actualizado. La comisión del banco queda apuntada.', papeletaAnulada: false })
    return json({ data: recibos, meta: { total: recibos.length, page: 1, limit: 20, totalPages: 1 } })
  })
}

/** La última petición del listado, no la de los contadores (van a la vez). */
const ultimaAlListado = (simulado: ReturnType<typeof vi.fn>) =>
  String(simulado.mock.calls.map(([url]) => String(url)).filter((url) => !url.includes('/resumen') && !url.includes('/hermanos') && !url.includes('/panel') && !url.includes('/remesas')).at(-1))

const llamadas = (simulado: ReturnType<typeof vi.fn>, filtro: (ruta: string, init?: RequestInit) => boolean) =>
  simulado.mock.calls.filter(([url, init]) => filtro(String(url), init as RequestInit | undefined))

afterEach(() => { vi.unstubAllGlobals() })

/** El listado de recibos. */
const EN_RECIBOS = { ruta: '/cms/tesoreria?vista=recibos' }

const cero = { cuenta: 0, total: 0 }
const PANEL = {
  year: new Date().getFullYear(), emitido: { cuenta: 79, total: 2700 },
  estados: { PENDIENTE: { cuenta: 12, total: 390 }, REMESADO: cero, PAGADO: { cuenta: 77, total: 2310 }, DEVUELTO: { cuenta: 2, total: 72 }, EXENTO: cero, ANULADO: cero, REEMBOLSADO: cero },
  antiguedad: [], porMetodo: [], ultimosCobros: [],
  tareas: { remesasCargadas: [], porCobrar: { recibos: 12, hermanos: 12, total: 390 }, impagos: { hermanos: 0, total: 0 } },
}
const RESUMEN = { estados: { PENDIENTE: { cuenta: 12, total: 390 }, REMESADO: { cuenta: 3, total: 108 }, PAGADO: { cuenta: 77, total: 2310 }, DEVUELTO: { cuenta: 2, total: 72 }, EXENTO: cero, ANULADO: cero, REEMBOLSADO: cero }, devueltosPorResolver: { cuenta: 2, total: 72 } }

/** Un servidor con panel, resumen, estado de remesas y listado. */
function conCifras(remesas: unknown = { configurada: false, problemas: [], fechaCobroMinima: '2026-01-01', remesas: [] }) {
  return vi.fn().mockImplementation((url: string) => {
    const ruta = String(url)
    if (ruta.includes('/panel')) return json(PANEL)
    if (ruta.includes('/resumen')) return json(RESUMEN)
    if (ruta.includes('/recibos/admin/remesas')) return json(remesas)
    return json({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } })
  })
}

describe('TesoreriaAdminPage', () => {
  it('dice cuántos recibos hay en total, no cuántos se ven', async () => {
    // 1.167 recibos y una pantalla que enseñaba 200 sin decirlo.
    vi.stubGlobal('fetch', responder(1167))
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)
    expect(await screen.findByText(/de 1167/i)).toBeInTheDocument()
  })

  it('al entrar se ven los recibos; generar cuotas va en una ventana con el año que se está viendo', async () => {
    const user = userEvent.setup({ delay: null })
    vi.stubGlobal('fetch', responder(3))
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    expect(await screen.findByText(/3 resultados/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/importe/i)).not.toBeInTheDocument()

    await user.clear(screen.getByLabelText(/año/i))
    await user.type(screen.getByLabelText(/año/i), '2025')
    // Generar las cuotas, una vez al año, va en «Más»: a la vista, cobrar.
    await user.click(screen.getByRole('button', { name: /^más$/i }))
    await user.click(screen.getByRole('menuitem', { name: /generar cuotas/i }))

    const ventana = screen.getByRole('dialog', { name: /generar cuotas/i })
    expect(within(ventana).getByLabelText(/año/i)).toHaveValue(2025)
    expect(within(ventana).getByLabelText(/importe/i)).toBeInTheDocument()
  })

  it('cambiar de año vuelve a la primera página', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchSimulado = responder(1167)
    vi.stubGlobal('fetch', fetchSimulado)
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?pagina=4' })

    await user.clear(screen.getByLabelText(/año/i))
    await user.type(screen.getByLabelText(/año/i), '2025')

    await waitFor(() => {
      const ultima = ultimaAlListado(fetchSimulado)
      expect(ultima).toContain('page=1')
      expect(ultima).toContain('year=2025')
    })
  })

  it('mientras se teclea el año no pide años a medias, que el servidor rechazaría', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchSimulado = responder(3)
    vi.stubGlobal('fetch', fetchSimulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)
    await screen.findByText(/3 resultados/i)

    await user.clear(screen.getByLabelText(/año/i))
    await user.type(screen.getByLabelText(/año/i), '2025')

    await waitFor(() => expect(ultimaAlListado(fetchSimulado)).toContain('year=2025'))
    const años = fetchSimulado.mock.calls.map(([url]) => new URL(String(url), 'http://x').searchParams.get('year'))
    expect(años.every((a) => a === null || /^\d{4}$/.test(a))).toBe(true)
  })

  // Encadena muchas interacciones reales de userEvent (teclear, abrir dos
  // desplegables, esperar la búsqueda de hermano); con el resto de la suite
  // completa corriendo en paralelo puede rozar el límite por defecto de 5 s
  // sin que haya nada roto, así que lleva su propio margen.
  it('«Nuevo recibo» abre una ventana, busca al hermano y emite el recibo con su importe con coma', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor()
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: /nuevo recibo/i }))
    const ventana = screen.getByRole('dialog', { name: /nuevo recibo/i })
    const emitir = within(ventana).getByRole('button', { name: /emitir recibo/i })
    expect(emitir).toBeDisabled()

    await user.type(within(ventana).getByRole('combobox', { name: /hermano/i }), 'pérez')
    await user.click(await screen.findByRole('option', { name: /pérez ruiz, ana · n\.º 12/i }))
    expect(String(llamadas(simulado, (ruta) => ruta.includes('/recibos/admin/hermanos'))[0]?.[0])).toContain('q=p%C3%A9rez')

    await user.type(within(ventana).getByLabelText(/concepto/i), 'Cuota anual (reemisión)')
    await user.type(within(ventana).getByLabelText(/importe/i), '12,50')
    expect(within(ventana).getByLabelText(/año/i)).toHaveValue(new Date().getFullYear())

    // El tipo no viene elegido: con «cuota» por defecto se duplicaban cuotas sin querer.
    expect(emitir).toBeDisabled()
    await user.click(within(ventana).getByRole('combobox', { name: /tipo/i }))
    await user.click(await screen.findByRole('option', { name: /cuota de hermano/i }))
    expect(within(ventana).getByText(/una cuota por hermano y año/i)).toBeInTheDocument()
    await user.click(emitir)

    await waitFor(() => expect(screen.queryByRole('dialog', { name: /nuevo recibo/i })).not.toBeInTheDocument())
    const [, init] = llamadas(simulado, (ruta, i) => i?.method === 'POST' && /\/recibos\/admin$/.test(ruta))[0]
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      hermanoId: 5, year: new Date().getFullYear(), concepto: 'Cuota anual (reemisión)', importe: 12.5, tipo: 'CUOTA_HERMANO',
    })
    expect(await screen.findByText(/emitido\. queda pendiente de cobro/i)).toBeInTheDocument()
  })

  it('un importe negativo o con tres decimales no deja emitir y dice por qué', async () => {
    const user = userEvent.setup({ delay: null })
    vi.stubGlobal('fetch', servidor())
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: /nuevo recibo/i }))
    const ventana = screen.getByRole('dialog', { name: /nuevo recibo/i })
    await user.type(within(ventana).getByLabelText(/importe/i), '-3')
    expect(within(ventana).getByText(/mayor que cero/i)).toBeInTheDocument()
    await user.clear(within(ventana).getByLabelText(/importe/i))
    await user.type(within(ventana).getByLabelText(/importe/i), '12,505')
    expect(within(ventana).getByText(/dos decimales como mucho/i)).toBeInTheDocument()
    expect(within(ventana).getByRole('button', { name: /emitir recibo/i })).toBeDisabled()
  })

  it('«Cobrar» abre la ventana de cobro, donde se elige cómo se paga; «Confirmar» un remesado va por domiciliación', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor([recibo(1, 'REMESADO', 'Cuota remesada'), recibo(2, 'PAGADO', 'Cuota pagada'), recibo(3, 'PENDIENTE', 'Cuota pendiente')])
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    expect(await screen.findByRole('button', { name: /confirmar el cobro de cuota remesada/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /cobrar cuota pendiente/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cobrar cuota pagada/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /confirmar el cobro de cuota remesada/i }))
    await waitFor(() => expect(llamadas(simulado, (ruta) => ruta.endsWith('/pagar'))).toHaveLength(1))
    const [url, init] = llamadas(simulado, (ruta) => ruta.endsWith('/pagar'))[0]
    expect(String(url)).toContain('/recibos/admin/1/pagar')
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ metodoPago: 'DOMICILIACION' })

    // El pendiente se cobra en la ventana: con Bizum, hoy y sin nota.
    await user.click(screen.getByRole('button', { name: /cobrar cuota pendiente/i }))
    const ventana = await screen.findByRole('dialog', { name: /registrar cobro/i })
    expect(within(ventana).getByRole('checkbox', { name: /cuota pendiente/i })).toBeChecked()
    await user.click(within(ventana).getByRole('button', { name: 'Bizum' }))
    await user.click(within(ventana).getByRole('button', { name: /registrar el cobro · 25,00/i }))
    await waitFor(() => expect(llamadas(simulado, (ruta) => ruta.endsWith('/recibos/admin/cobrar'))).toHaveLength(1))
    const [, cobro] = llamadas(simulado, (ruta) => ruta.endsWith('/recibos/admin/cobrar'))[0]
    expect(JSON.parse(String((cobro as RequestInit).body))).toEqual({ ids: [3], metodoPago: 'BIZUM' })
    expect(await screen.findByText('Cobrado: 25,00 €.')).toBeInTheDocument()
  })

  it('se eligen varios pendientes y se cobran de una vez; lo que no está pendiente no se puede elegir', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor([recibo(1, 'PENDIENTE', 'Cuota anual'), recibo(2, 'PENDIENTE', 'Papeleta de sitio'), recibo(4, 'PAGADO', 'Donativo')])
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('checkbox', { name: /elegir los 2 pendientes de esta página/i }))
    expect(screen.queryByRole('checkbox', { name: /elegir donativo/i })).not.toBeInTheDocument()
    const barra = screen.getByRole('region', { name: /recibos elegidos/i })
    expect(barra).toHaveTextContent('2 recibos elegidos · 50,00')

    await user.click(within(barra).getByRole('button', { name: /registrar cobro/i }))
    const ventana = await screen.findByRole('dialog', { name: /registrar cobro/i })
    await user.type(within(ventana).getByLabelText(/nota/i), 'En la mesa')
    await user.click(within(ventana).getByRole('button', { name: /registrar 2 cobros · 50,00/i }))
    await waitFor(() => expect(llamadas(simulado, (ruta) => ruta.endsWith('/recibos/admin/cobrar'))).toHaveLength(1))
    const [, cobro] = llamadas(simulado, (ruta) => ruta.endsWith('/recibos/admin/cobrar'))[0]
    expect(JSON.parse(String((cobro as RequestInit).body))).toEqual({ ids: [1, 2], metodoPago: 'EFECTIVO', nota: 'En la mesa' })
    // Cobrados, la selección se vacía.
    await waitFor(() => expect(screen.queryByRole('region', { name: /recibos elegidos/i })).not.toBeInTheDocument())
  })

  it('abre en Recibos, sin pestaña Resumen, con «Por cobrar» pulsado y la frase del año', async () => {
    const simulado = conCifras()
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria' })

    expect(await screen.findByRole('tab', { name: 'Recibos' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: 'Resumen' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Quién debe' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^por cobrar/i })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('estado=PENDIENTE'))

    const frase = await screen.findByText(/se han cobrado/i)
    expect(frase.parentElement).toHaveTextContent(`En ${PANEL.year} se han cobrado 2.310,00 € de 77 recibos · faltan 390,00 € de 12 hermanos · 2 devueltos`)
  })

  it('un enlace viejo a ?vista=resumen cae en Recibos', async () => {
    vi.stubGlobal('fetch', conCifras())
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?vista=resumen' })
    expect(await screen.findByRole('tab', { name: 'Recibos' })).toHaveAttribute('aria-selected', 'true')
  })

  it('la frase usa singulares, y sin deuda ni devueltos lo dice o calla', async () => {
    const panel = { ...PANEL, estados: { ...PANEL.estados, PAGADO: { cuenta: 1, total: 36 } }, tareas: { ...PANEL.tareas, porCobrar: { recibos: 0, hermanos: 0, total: 0 } } }
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => String(url).includes('/panel') ? json(panel)
      : String(url).includes('/resumen') ? json({ ...RESUMEN, devueltosPorResolver: { cuenta: 1, total: 36 } })
      : json({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } })))
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria' })
    const frase = (await screen.findByText(/se han cobrado/i)).parentElement
    expect(frase).toHaveTextContent('de 1 recibo · no falta nada por cobrar · 1 devuelto')
  })

  it('las píldoras cambian el filtro de estado; «Todos» pide sin estado y «N devueltos» de la frase filtra devueltos', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = conCifras()
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria' })

    await user.click(await screen.findByRole('button', { name: /^cobrados/i }))
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('estado=PAGADO'))
    expect(screen.getByRole('button', { name: /^cobrados/i })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: /^todos/i }))
    await waitFor(() => expect(ultimaAlListado(simulado)).not.toContain('estado='))
    expect(screen.getByRole('button', { name: /^todos/i })).toHaveAttribute('aria-pressed', 'true')

    await user.click(await screen.findByRole('button', { name: '2 devueltos' }))
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('estado=DEVUELTO'))
    expect(screen.getByRole('button', { name: /^devueltos/i })).toHaveAttribute('aria-pressed', 'true')
  })

  it('«Por cobrar» suma lo remesado solo con el módulo de remesas, y un estado raro del enlace sale como quinta píldora', async () => {
    vi.stubGlobal('fetch', conCifras())
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?estado=EXENTO', modulos: ['remesas'] })
    expect(await screen.findByRole('button', { name: 'Por cobrar · 15' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /^exentos/i })).toHaveAttribute('aria-pressed', 'true')
  })

  it('con «Por cobrar» y nada que cobrar, lo dice', async () => {
    vi.stubGlobal('fetch', conCifras())
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria' })
    expect(await screen.findByText('No hay nada por cobrar.')).toBeInTheDocument()
  })

  it('busca por hermano o concepto y filtra por estado, volviendo a la primera página', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor()
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?vista=recibos&pagina=3' })

    await user.type(await screen.findByRole('textbox', { name: /buscar recibos/i }), 'pérez')
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('q=p%C3%A9rez'))
    expect(ultimaAlListado(simulado)).toContain('page=1')

    // El estado se elige en los contadores, que hacen de filtro.
    await user.click(screen.getByRole('button', { name: /^devueltos/i }))
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('estado=DEVUELTO'))
    expect(screen.getByRole('button', { name: /^devueltos/i })).toHaveAttribute('aria-pressed', 'true')
    // Los contadores no se filtran a sí mismos: cuentan todos los estados.
    const resumen = simulado.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/resumen')).at(-1)
    expect(resumen).toContain('q=p%C3%A9rez')
    expect(resumen).not.toContain('estado=')
  })

  it('el orden y el tipo de la URL llegan al servidor', async () => {
    const simulado = servidor()
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?orden=importeDesc&tipo=DONATIVO' })
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('orden=importeDesc'))
    expect(ultimaAlListado(simulado)).toContain('tipo=DONATIVO')
  })

  it('un orden que no existe en la URL no se manda: el servidor respondería 400', async () => {
    const simulado = servidor()
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?orden=iban' })
    await waitFor(() => expect(simulado).toHaveBeenCalled())
    expect(simulado.mock.calls.every(([url]) => !String(url).includes('orden=iban'))).toBe(true)
  })

  it('con el año vacío se ven los recibos de todos los años', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor()
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain(`year=${new Date().getFullYear()}`))

    await user.clear(screen.getByLabelText(/año/i))
    await waitFor(() => expect(ultimaAlListado(simulado)).not.toContain('year='))
  })

  it('«Reemitir» abre el nuevo recibo con los datos del devuelto; una papeleta devuelta no se reemite aquí', async () => {
    const user = userEvent.setup({ delay: null })
    const devuelto = { ...recibo(7, 'DEVUELTO', 'Cuota anual 2026'), importe: '36.00', tipo: 'CUOTA_HERMANO' }
    const papeleta = { ...recibo(8, 'DEVUELTO', 'Papeleta de sitio 2026'), tipo: 'PAPELETA_SITIO' }
    vi.stubGlobal('fetch', servidor([devuelto, papeleta]))
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: /reemitir cuota anual 2026/i }))
    const ventana = screen.getByRole('dialog', { name: /nuevo recibo/i })
    expect(within(ventana).getByLabelText(/concepto/i)).toHaveValue('Cuota anual 2026 (reemisión)')
    expect(within(ventana).getByLabelText(/importe/i)).toHaveValue('36,00')
    expect(within(ventana).getByRole('combobox', { name: /hermano/i })).toHaveValue('Pérez Ruiz, Ana · n.º 12')
    expect(within(ventana).getByRole('button', { name: /emitir recibo/i })).toBeEnabled()

    expect(screen.queryByRole('button', { name: /reemitir papeleta/i })).not.toBeInTheDocument()
    expect(screen.getByText(/se cobra en la mesa cuando vuelva el hermano/i)).toBeInTheDocument()
  })

  // Sin el enlace, un donativo reemitido no tapaba a su devuelto (seguía
  // contando como deuda) y la reemisión de un donativo de salida entraba en el 182.
  it('«Reemitir» manda qué devuelto se reemite y, si el servidor lo rechaza, lo dice en la ventana', async () => {
    const user = userEvent.setup({ delay: null })
    const devuelto = { ...recibo(7, 'DEVUELTO', 'Donativo de la salida'), tipo: 'DONATIVO' }
    let respuesta: () => Promise<Response> = () => json({ message: '«Donativo de la salida» ya se volvió a emitir: no se reemite dos veces.' }, 409)
    const base = servidor([devuelto])
    const simulado = vi.fn().mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'POST' && /\/recibos\/admin$/.test(String(url)) ? respuesta() : base(url, init))
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: /reemitir donativo de la salida/i }))
    const ventana = screen.getByRole('dialog', { name: /nuevo recibo/i })
    expect(within(ventana).getByText(/reemite el recibo #7/i)).toBeInTheDocument()
    await user.click(within(ventana).getByRole('button', { name: /emitir recibo/i }))

    expect(await within(ventana).findByText(/ya se volvió a emitir/i)).toBeInTheDocument()
    const [, init] = llamadas(simulado, (ruta, i) => i?.method === 'POST' && /\/recibos\/admin$/.test(ruta))[0]
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({ tipo: 'DONATIVO', reemisionDeId: 7 })

    // Un recibo nuevo de cero no arrastra el enlace de la reemisión anterior.
    respuesta = () => json({ message: 'Recibo emitido.', reciboId: 91, estado: 'PENDIENTE' }, 201)
    await user.click(within(ventana).getByRole('button', { name: 'Cancelar' }))
    await user.click(await screen.findByRole('button', { name: 'Descartar' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /nuevo recibo/i })).not.toBeInTheDocument())
    await user.click(await screen.findByRole('button', { name: /^nuevo recibo$/i }))
    expect(within(screen.getByRole('dialog', { name: /nuevo recibo/i })).queryByText(/reemite el recibo/i)).not.toBeInTheDocument()
  })

  it('un remesado que el banco devuelve se marca desde su menú, con la comisión y el día del banco', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor([recibo(7, 'REMESADO', 'Cuota anual')])
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: 'Más acciones de Cuota anual de Ana Pérez Ruiz' }))
    // Sin cobro no hay nada en Contabilidad que ver.
    expect(screen.queryByRole('menuitem', { name: /ver en contabilidad/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Devuelto por el banco' }))

    const ventana = screen.getByRole('dialog')
    expect(within(ventana).getByText(/no hay cobro que anular/i)).toBeInTheDocument()
    await user.type(within(ventana).getByLabelText(/comisión del banco/i), '3,5x')
    expect(within(ventana).getByRole('button', { name: 'Devuelto por el banco' })).toBeDisabled()
    await user.clear(within(ventana).getByLabelText(/comisión del banco/i))
    await user.type(within(ventana).getByLabelText(/comisión del banco/i), '3,50')
    // El día del extracto, no el del clic: los asientos van a ese día.
    fireEvent.change(within(ventana).getByLabelText(/día de la devolución/i), { target: { value: '2099-01-01' } })
    expect(within(ventana).getByRole('button', { name: 'Devuelto por el banco' })).toBeDisabled()
    fireEvent.change(within(ventana).getByLabelText(/día de la devolución/i), { target: { value: '2025-12-30' } })
    await user.click(within(ventana).getByRole('button', { name: 'Devuelto por el banco' }))

    expect(await screen.findByText(/la comisión del banco queda apuntada/i)).toBeInTheDocument()
    const [url, init] = llamadas(simulado, (_, i) => i?.method === 'PUT').at(-1)!
    expect(String(url)).toContain('/recibos/admin/7')
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ estado: 'DEVUELTO', comision: 3.5, fechaDevolucion: '2025-12-30' })
  })

  // El fichero de la remesa ya salió: anular aquí no lo saca del banco.
  it('anular un remesado avisa de que el banco lo cargará igual y pide confirmarlo aparte', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor([recibo(7, 'REMESADO', 'Cuota anual')])
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: 'Más acciones de Cuota anual de Ana Pérez Ruiz' }))
    await user.click(screen.getByRole('menuitem', { name: 'Anular' }))
    const ventana = screen.getByRole('dialog')
    expect(within(ventana).getByText(/el banco lo cargará igual/i)).toBeInTheDocument()
    const anular = within(ventana).getByRole('button', { name: 'Anular' })
    expect(anular).toBeDisabled()
    await user.click(within(ventana).getByRole('checkbox', { name: /el banco lo cargará/i }))
    await user.click(anular)

    await waitFor(() => expect(llamadas(simulado, (_, i) => i?.method === 'PUT')).toHaveLength(1))
    expect(JSON.parse(String((llamadas(simulado, (_, i) => i?.method === 'PUT')[0][1] as RequestInit).body))).toEqual({ estado: 'ANULADO' })
  })

  it('un remesado con remesa no puede volver a pendiente', async () => {
    const user = userEvent.setup({ delay: null })
    vi.stubGlobal('fetch', servidor([recibo(7, 'REMESADO', 'Cuota anual')]))
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)
    await user.click(await screen.findByRole('button', { name: 'Más acciones de Cuota anual de Ana Pérez Ruiz' }))
    expect(screen.getByRole('menuitem', { name: 'Anular' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Volver a pendiente' })).not.toBeInTheDocument()
  })

  // De antes de que solo una remesa pusiera el estado: no está en ningún fichero.
  it('un remesado sin remesa vuelve a pendiente, y anularlo no habla del banco', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor([{ ...recibo(7, 'REMESADO', 'Cuota anual'), remesaId: null }])
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: 'Más acciones de Cuota anual de Ana Pérez Ruiz' }))
    await user.click(screen.getByRole('menuitem', { name: 'Anular' }))
    let ventana = screen.getByRole('dialog')
    expect(within(ventana).queryByText(/el banco lo cargará igual/i)).not.toBeInTheDocument()
    expect(within(ventana).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(ventana).getByRole('button', { name: 'Anular' })).toBeEnabled()
    await user.click(within(ventana).getByRole('button', { name: 'Volver' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Más acciones de Cuota anual de Ana Pérez Ruiz' }))
    await user.click(screen.getByRole('menuitem', { name: 'Volver a pendiente' }))
    ventana = screen.getByRole('dialog')
    expect(within(ventana).getByText(/la próxima remesa lo recogerá/)).toBeInTheDocument()
    await user.click(within(ventana).getByRole('button', { name: 'Volver a pendiente' }))
    await waitFor(() => expect(llamadas(simulado, (_, i) => i?.method === 'PUT')).toHaveLength(1))
    expect(JSON.parse(String((llamadas(simulado, (_, i) => i?.method === 'PUT')[0][1] as RequestInit).body))).toEqual({ estado: 'PENDIENTE' })
  })

  it('la devolución de un cobrado no puede ser de antes del cobro, y el rechazo del servidor se ve en la ventana', async () => {
    const user = userEvent.setup({ delay: null })
    const cobrado = { ...recibo(8, 'PAGADO', 'Cuota anual'), fechaPago: '2026-01-08T10:00:00.000Z', metodoPago: 'DOMICILIACION' }
    const base = servidor([cobrado])
    const simulado = vi.fn().mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'PUT' ? json({ message: 'El día de la devolución no puede ser anterior al del cobro (08/01/2026).' }, 400) : base(url, init))
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: 'Más acciones de Cuota anual de Ana Pérez Ruiz' }))
    await user.click(screen.getByRole('menuitem', { name: 'Devuelto por el banco' }))
    const ventana = screen.getByRole('dialog')
    const dia = within(ventana).getByLabelText(/día de la devolución/i)
    expect(dia).toHaveAttribute('min', '2026-01-08')
    fireEvent.change(dia, { target: { value: '2026-01-07' } })
    expect(within(ventana).getByText(/no puede ser anterior al cobro, el 08\/01\/2026/i)).toBeInTheDocument()
    expect(within(ventana).getByRole('button', { name: 'Devuelto por el banco' })).toBeDisabled()

    // El servidor manda: si aun así lo rechaza, el porqué sale junto al día.
    fireEvent.change(dia, { target: { value: '2026-01-08' } })
    await user.click(within(ventana).getByRole('button', { name: 'Devuelto por el banco' }))
    expect(await within(ventana).findByText(/no puede ser anterior al del cobro \(08\/01\/2026\)/i)).toBeInTheDocument()
    expect(dia).toHaveAttribute('aria-invalid', 'true')
  })

  it('un cobrado se puede reembolsar avisando del gasto, y lleva a sus apuntes de Contabilidad', async () => {
    const user = userEvent.setup({ delay: null })
    vi.stubGlobal('fetch', servidor([{ ...recibo(8, 'PAGADO', 'Donativo'), fechaPago: '2026-02-01T10:00:00.000Z', metodoPago: 'EFECTIVO' }]))
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: 'Más acciones de Donativo de Ana Pérez Ruiz' }))
    expect(screen.getByRole('menuitem', { name: /ver en contabilidad/i })).toHaveAttribute('href', '/cms/contabilidad?recibo=8')
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toContain('Devuelto por el banco')
    await user.click(screen.getByRole('menuitem', { name: 'Reembolsar al hermano' }))
    const ventana = within(screen.getByRole('dialog'))
    expect(ventana.getByText(/se apunta un gasto de 25,00\s€ que anula el cobro/i)).toBeInTheDocument()
    expect(ventana.getByText(/no queda nada por cobrar y no se reemite/i)).toBeInTheDocument()
  })

  // Al banco solo lo manda una remesa: «Enviar al banco» a mano dejaba un
  // recibo «en el banco» que ninguna remesa recogía ni la mesa cobraba.
  it('un pendiente se puede eximir o anular, no enviar al banco a mano; uno anulado no ofrece nada', async () => {
    const user = userEvent.setup({ delay: null })
    vi.stubGlobal('fetch', servidor([recibo(9, 'PENDIENTE', 'Cuota anual'), recibo(10, 'ANULADO', 'Cuota vieja')]))
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    await user.click(await screen.findByRole('button', { name: 'Más acciones de Cuota anual de Ana Pérez Ruiz' }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Eximir de pago', 'Anular'])
    expect(screen.queryByRole('button', { name: 'Más acciones de Cuota vieja de Ana Pérez Ruiz' })).not.toBeInTheDocument()
  })

  it('al llegar desde un apunte enseña solo ese recibo, de cualquier año', async () => {
    const user = userEvent.setup({ delay: null })
    const simulado = servidor([recibo(7, 'PAGADO', 'Cuota anual')])
    vi.stubGlobal('fetch', simulado)
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?recibo=7' })

    expect(await screen.findByText(/solo el recibo #7/i)).toBeInTheDocument()
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('recibo=7'))
    expect(ultimaAlListado(simulado)).not.toContain('year=')

    // Ese recibo se ve esté como esté: el «Por cobrar» por defecto no cuenta.
    expect(ultimaAlListado(simulado)).not.toContain('estado=')

    await user.click(screen.getByRole('button', { name: 'Todos los recibos' }))
    await waitFor(() => expect(ultimaAlListado(simulado)).not.toContain('recibo='))
    await waitFor(() => expect(ultimaAlListado(simulado)).toContain('estado=PENDIENTE'))
  })

  it('un devuelto ya reemitido no pide reemitirse otra vez', async () => {
    vi.stubGlobal('fetch', servidor([{ ...recibo(11, 'DEVUELTO', 'Cuota vieja'), tipo: 'CUOTA_HERMANO', reemitido: true }, { ...recibo(12, 'DEVUELTO', 'Cuota nueva'), tipo: 'CUOTA_HERMANO' }]))
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)

    expect(await screen.findByText('Devuelto · ya reemitido o dado por perdido')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reemitir Cuota vieja de Ana Pérez Ruiz' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reemitir Cuota nueva de Ana Pérez Ruiz' })).toBeInTheDocument()
  })

  it('con Remesas y Modelo 182 apagados, esas pestañas no están', async () => {
    vi.stubGlobal('fetch', responder(0))
    renderWithProviders(<TesoreriaAdminPage />, { ...EN_RECIBOS, modulos: [] })

    await screen.findByRole('tab', { name: 'Recibos' })
    expect(screen.queryByRole('tab', { name: 'Remesas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Modelo 182' })).not.toBeInTheDocument()
  })

  it('con el módulo de remesas pero sin banco configurado ni remesas, la pestaña está escondida y su vista cae en Recibos', async () => {
    vi.stubGlobal('fetch', conCifras())
    renderWithProviders(<TesoreriaAdminPage />, { ruta: '/cms/tesoreria?vista=remesas', modulos: ['remesas'] })

    await screen.findByText(/se han cobrado/i)
    expect(screen.queryByRole('tab', { name: 'Remesas' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Recibos' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: 'Modelo 182' })).not.toBeInTheDocument()
  })

  it('con remesas hechas, la pestaña Remesas aparece', async () => {
    vi.stubGlobal('fetch', conCifras({ configurada: false, problemas: [], fechaCobroMinima: '2026-01-01', remesas: [{ id: 1 }] }))
    renderWithProviders(<TesoreriaAdminPage />, { ...EN_RECIBOS, modulos: ['remesas'] })
    expect(await screen.findByRole('tab', { name: 'Remesas' })).toBeInTheDocument()
  })

  it('con el banco configurado, la pestaña Remesas aparece', async () => {
    vi.stubGlobal('fetch', conCifras({ configurada: true, problemas: [], fechaCobroMinima: '2026-01-01', remesas: [] }))
    renderWithProviders(<TesoreriaAdminPage />, { ...EN_RECIBOS, modulos: ['remesas'] })
    expect(await screen.findByRole('tab', { name: 'Remesas' })).toBeInTheDocument()
  })

  it('una papeleta devuelta solo la da por perdida el Hermano Mayor, con su motivo', async () => {
    const user = userEvent.setup({ delay: null })
    const papeleta = { ...recibo(9, 'DEVUELTO', 'Papeleta de sitio 2026'), tipo: 'PAPELETA_SITIO' }
    const simulado = servidor([papeleta])
    vi.stubGlobal('fetch', simulado)

    // Tesorería no la ve: no es suya la decisión.
    useAuthStore.setState({ status: 'listo', cms: { id: 1, email: 'teso@ejemplo.es', role: 'TESORERIA', perfiles: [], origen: 'cms' }, hermano: null })
    const { unmount } = renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)
    expect(await screen.findByText('Devuelto: se cobra en la mesa cuando vuelva el hermano')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /más acciones de papeleta de sitio 2026/i }))
    expect(screen.queryByRole('menuitem', { name: /darla por perdida/i })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    unmount()

    useAuthStore.setState({ status: 'listo', cms: { id: 2, email: 'hm@ejemplo.es', role: 'HERMANO_MAYOR', perfiles: [], origen: 'cms' }, hermano: null })
    renderWithProviders(<TesoreriaAdminPage />, EN_RECIBOS)
    await user.click(await screen.findByRole('button', { name: /más acciones de papeleta de sitio 2026/i }))
    await user.click(screen.getByRole('menuitem', { name: /darla por perdida/i }))
    const ventana = await screen.findByRole('dialog', { name: /darla por perdida/i })
    await user.type(within(ventana).getByLabelText(/motivo/i), 'Se dio de baja')
    await user.click(within(ventana).getByRole('button', { name: /^darla por perdida$/i }))
    await waitFor(() => expect(llamadas(simulado, (ruta) => ruta.endsWith('/perdida'))).toHaveLength(1))
    const [url, init] = llamadas(simulado, (ruta) => ruta.endsWith('/perdida'))[0]
    expect(String(url)).toContain('/recibos/admin/9/perdida')
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ motivo: 'Se dio de baja' })
    expect(await screen.findByText('Papeleta dada por perdida: ya no se pide.')).toBeInTheDocument()
    useAuthStore.setState({ cms: null })
  })
})
