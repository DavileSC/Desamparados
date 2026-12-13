import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import { useAuthStore } from '../../../altas/auth/store'
import MesaProcesionPage from '../MesaProcesionPage'
import type { Apuntados, Colas, FichaDeMesa, PrendaDelRopero, Requisitos, SinDevolver } from '../../../../lib/api/mesa'
import type { Salida } from '../../../../lib/api/salidas'
import { salidasDePrueba, salidaPasion, salidaRosario, esListaDeSalidas } from '../../../../test/salidas'

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const hermanoDe = (id: number, nombre: string, apellidos: string, fechaNacimiento: string) => ({
  id, nombre, apellidos, fechaNacimiento, telefono: null, email: null, alturaHombro: null, numeroHermano: id,
})

const APUNTADOS: Apuntados = {
  year: 2027,
  salida: 'sabado-de-pasion',
  puestos: [{ puesto: 'Guardería', total: 1 }, { puesto: 'Trono', total: 1 }],
  faltanCingulos: 0,
  sinPuesto: 0,
  apuntados: [
    {
      tipo: 'papeleta', id: 1, puesto: 'Trono', puestoPedido: 'Trono', tramo: null, observaciones: null, createdAt: '2027-03-01T10:00:00.000Z',
      numTunicaAsignada: null, numCapiroteAsignado: null, numFaraonaAsignada: null, origenTunica: 'PROPIA', cingulo: 'PROPIO',
      pagado: { importe: 0, estado: 'EXENTO', metodoPago: null }, estado: 'recogida', pendiente: 0,
      hermano: { ...hermanoDe(10, 'Aaron', 'Galea Mayorga', '2009-05-06T12:00:00.000Z'), telefono: '623577927', alturaHombro: 145 },
    },
    {
      tipo: 'solicitud', id: 2, puesto: 'Guardería', puestoPedido: 'Guardería', tramo: null, observaciones: null, createdAt: '2027-03-01T10:00:00.000Z',
      numTunicaAsignada: null, numCapiroteAsignado: null, numFaraonaAsignada: null, origenTunica: null, cingulo: null,
      pagado: null, estado: 'por-pagar', pendiente: 20,
      hermano: hermanoDe(11, 'Abel', 'Velasco Pérez', '2021-06-06T12:00:00.000Z'),
    },
  ],
}

const AL_DIA: Requisitos = { salidaPagada: true, salidaPendiente: 0, cuotasPendientes: [], cuotasEnElBanco: [], totalPendiente: 0, puedeRecoger: true, motivos: [] }
const DEBE: Requisitos = {
  salidaPagada: true, salidaPendiente: 0, cuotasEnElBanco: [], totalPendiente: 20, puedeRecoger: false, motivos: ['Tiene la cuota de 2027 sin pagar.'],
  cuotasPendientes: [{ id: 30, year: 2027, concepto: 'Cuota 2027', importe: 20, estado: 'PENDIENTE' }],
}

const FICHA: FichaDeMesa = {
  id: 20, nombre: 'Abel', primerApellido: 'Reyes', segundoApellido: 'Díaz', apellidos: 'Reyes Díaz',
  fechaNacimiento: '2013-08-01T12:00:00.000Z', sexo: 'HOMBRE', telefono: '622661532', email: 'virginia@ejemplo.es', dni: null, contactoCompleto: true,
  numeroHermano: 57, esTitular: false, situacion: 'activo', tieneTunicaPropia: false, alturaHombro: null, puesto: null,
  salida: 'sabado-de-pasion', year: 2027, prendas: [], cingulosSinDevolver: [], cingulos: { total: 10, prestados: 3, enElRopero: 7, debidos: 0 },
  solicitud: null, papeleta: null, requisitos: DEBE, familia: [],
  anterior: { year: 2026, puesto: 'Nazareno', origenTunica: 'ROPERO', numTunicaAsignada: '140-107', numCapiroteAsignado: '150', numFaraonaAsignada: null, cingulo: 'DEVUELTO' },
  propuesta: { puesto: 'Nazareno', tunica: { origen: 'ROPERO', numero: '140-107' }, capirote: '150', faraona: null, cingulo: 'PRESTADO' },
  cuotaSalida: 0,
  cuentaWeb: 'sin-cuenta', invitable: true, salidaAnterior: { anio: 2026, puesto: 'Nazareno' },
  // La cuota de 2027 ya está emitida (va en DEBE): no se ofrece otra.
  cuotaDelAnio: { year: 2027, edad: 13, tramo: 'MAYOR_DE_11', importe: null, emitida: true },
}

const SOLICITUD: NonNullable<FichaDeMesa['solicitud']> = {
  id: 99, puesto: 'Nazareno', observaciones: null, origen: 'WEB', donativo: null, pendiente: 0, cobrada: false, concepto: 'Papeleta de sitio 2027',
  cita: { fecha: '2027-03-08T00:00:00.000Z', horaInicio: '2027-03-08T17:00:00.000Z' },
}

const COLAS: Colas = {
  salida: 'sabado-de-pasion', year: 2027,
  porCobrar: [{ solicitudId: 99, hermano: { id: 20, nombre: 'Abel', apellidos: 'Reyes Díaz', fechaNacimiento: FICHA.fechaNacimiento, numeroHermano: 57 }, puesto: 'Nazareno', origen: 'web', conCitaHoy: false, totalPendiente: 20, debe: 20, motivos: [], puedeRecoger: false }],
  porRecoger: [{ solicitudId: 98, hermano: { id: 20, nombre: 'Abel', apellidos: 'Reyes Díaz', fechaNacimiento: FICHA.fechaNacimiento, numeroHermano: 57 }, puesto: 'Nazareno', origen: 'web', conCitaHoy: true, totalPendiente: 0, debe: 0, motivos: [], puedeRecoger: true }],
}

const libre = (numero: string, talla: string | null = null): PrendaDelRopero => ({ id: 1, numero, talla, estado: 'DISPONIBLE', hermano: null })

interface Opciones {
  ficha?: FichaDeMesa
  apuntados?: Apuntados
  sinDevolver?: SinDevolver[]
  prendas?: Record<string, PrendaDelRopero[]>
  /** Respuestas de los POST, por el final de la ruta; `'red'` simula que la WiFi se ha caído. */
  respuestas?: Record<string, unknown | 'red'>
  /** Las colas de Tesorería y Túnicas; las de siempre si no se dice otra cosa. */
  colas?: Colas
  /** Las salidas activas: las dos de siempre si no se dice otra cosa; `'error'` simula que no se pueden cargar. */
  salidas?: Salida[] | 'error'
}

function servidor(opciones: Opciones = {}) {
  const llamadas: { url: string; metodo: string; cuerpo?: Record<string, unknown> }[] = []
  const ficha = opciones.ficha ?? FICHA
  vi.stubGlobal('fetch', vi.fn().mockImplementation((entrada: string, init: RequestInit = {}) => {
    const url = String(entrada)
    const metodo = init.method ?? 'GET'
    llamadas.push({ url, metodo, cuerpo: init.body ? JSON.parse(String(init.body)) : undefined })
    const ruta = url.split('?')[0]
    if (esListaDeSalidas(url)) return Promise.resolve(opciones.salidas === 'error' ? json({ error: 'Fallo' }, 500) : json(opciones.salidas ?? salidasDePrueba))
    for (const [final, respuesta] of Object.entries(opciones.respuestas ?? {})) {
      if (metodo === 'POST' && ruta.endsWith(final)) {
        return respuesta === 'red' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(json(respuesta))
      }
    }
    if (url.includes('/mesa/apuntados')) return Promise.resolve(json(opciones.apuntados ?? APUNTADOS))
    if (url.includes('/mesa/sin-devolver')) return Promise.resolve(json(opciones.sinDevolver ?? []))
    if (url.includes('/mesa/colas')) return Promise.resolve(json(opciones.colas ?? COLAS))
    if (url.includes('/mesa/esperados')) return Promise.resolve(json([]))
    if (url.includes('/mesa/personas?')) {
      return Promise.resolve(json([{ id: 20, nombre: 'Abel', apellidos: 'Reyes Díaz', fechaNacimiento: FICHA.fechaNacimiento, numeroHermano: 57, situacion: 'activo', papeleta: null }]))
    }
    if (/\/mesa\/personas\/\d+$/.test(ruta)) return Promise.resolve(json(ficha))
    if (url.includes('/mesa/prendas')) {
      const q = new URL(url, 'http://x').searchParams.get('q') ?? ''
      return Promise.resolve(json(opciones.prendas?.[q] ?? [libre(q, q.includes('-') ? '140' : null)]))
    }
    return Promise.resolve(json({}))
  }))
  return llamadas
}

const post = (llamadas: ReturnType<typeof servidor>, final: string) => llamadas.filter((l) => l.metodo === 'POST' && l.url.split('?')[0].endsWith(final))

/** En el listado no hay buscador del censo: la persona se abre pulsando su fila. */
async function abrirEnElListado(user: ReturnType<typeof userEvent.setup>) {
  const tabla = await screen.findByRole('table', { name: 'Apuntados' })
  await user.click(within(tabla).getByRole('row', { name: /Abel/ }))
}

async function buscarAbel(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole('textbox', { name: 'Buscar en el censo' }), 'Abel')
  // En los resultados: la cola de al lado también le enseña.
  const resultados = await screen.findByRole('list', { name: 'Resultados de la búsqueda' })
  await user.click(await within(resultados).findByRole('button', { name: /Abel Reyes Díaz/ }))
}

const como = (role: string) => useAuthStore.setState({ status: 'listo', cms: { id: 1, email: 'mesa@ejemplo.es', role, perfiles: [], origen: 'cms' }, hermano: null })

beforeEach(() => { localStorage.clear(); como('TESORERIA') })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

/** La pestaña donde se abre la papeleta para imprimirla: se abre en el clic y luego se le da el PDF. */
function pestanaDeImpresion() {
  const pestana = { location: { href: '' }, close: vi.fn() }
  vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window)
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:papeleta') }))
  return pestana
}

/** La salida de siempre con cupo en Nazareno (1) y en Guardería (5): los apuntados de prueba ya tienen uno en cada uno. */
const conCupos: Salida = {
  ...salidaPasion,
  puestos: salidaPasion.puestos.map((p) => (p.nombre === 'Nazareno' ? { ...p, cupo: 1 } : p.nombre === 'Guardería' ? { ...p, cupo: 5 } : p)),
}
const conNazareno: Apuntados = { ...APUNTADOS, puestos: [...APUNTADOS.puestos, { puesto: 'Nazareno', total: 1 }] }

/** La cuota de salida a 20 € y la cuota de hermano de 2027 aún sin emitir, a 30 €: lo de cada año, por cobrar. */
const conCuotaDeSalida: Salida = { ...salidaPasion, importeCuota: 20 }
const SIN_CUOTA_DEL_ANIO: FichaDeMesa = { ...FICHA, requisitos: AL_DIA, cuotaDelAnio: { year: 2027, edad: 13, tramo: 'MAYOR_DE_11', importe: 30, emitida: false } }
const COBRADO_50 = { cobrados: [{ id: 80, concepto: 'Cuota de hermano 2027', importe: 30 }, { id: 81, concepto: 'Papeleta 2027', importe: 20 }], total: 50, repetida: false }

describe('MesaProcesionPage · pestañas por cargo', () => {
  it('«Mesa: apuntar» solo ve Apuntar, y no pide nada que le dé 403', async () => {
    como('MESA_APUNTAR')
    localStorage.setItem('mesa.zona', 'listado')
    const llamadas = servidor()
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByRole('tab', { name: 'Apuntar', selected: true })).toBeInTheDocument()
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    // Aunque el ordenador tuviera guardada otra zona, solo ve la suya.
    expect(llamadas.some((l) => l.url.includes('/mesa/apuntados') || l.url.includes('/mesa/colas'))).toBe(false)
  })

  it('Secretaría, Tesorería y Albacería ven todas, en el orden del reparto', async () => {
    como('SECRETARIA')
    servidor()
    const { unmount } = renderWithProviders(<MesaProcesionPage />)
    await screen.findByRole('tab', { name: 'Apuntar' })
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Apuntar', 'Tesorería', 'Túnicas', 'Listado', 'Devolución'])
    unmount()

    // Desde el 13-12-2026 Tesorería y Albacería también apuntan.
    for (const cargo of ['TESORERIA', 'ALBACERIA']) {
      como(cargo)
      const { unmount: cerrar } = renderWithProviders(<MesaProcesionPage />)
      await screen.findByRole('tab', { name: 'Apuntar' })
      expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Apuntar', 'Tesorería', 'Túnicas', 'Listado', 'Devolución'])
      expect(screen.queryByRole('tab', { name: 'Preparar ropa' })).not.toBeInTheDocument()
      cerrar()
    }
  })

  it('la zona recordada que ya no ve ese cargo deja paso a la primera que sí ve', async () => {
    como('MESA_APUNTAR')
    localStorage.setItem('mesa.zona', 'tunicas')
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByRole('tab', { name: 'Apuntar', selected: true })).toBeInTheDocument()
  })

  it('una «inscripcion» guardada de antes abre en la primera que ve el cargo', async () => {
    localStorage.setItem('mesa.zona', 'inscripcion')
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByRole('tab', { name: 'Apuntar', selected: true })).toBeInTheDocument()
  })

  it('Alt+número cuenta sobre las pestañas que ve el cargo', async () => {
    como('SECRETARIA')
    const user = userEvent.setup()
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    await screen.findByRole('textbox', { name: 'Buscar en el censo' })
    await user.keyboard('{Alt>}3{/Alt}')
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('MesaProcesionPage · Apuntar', () => {
  beforeEach(() => como('MESA_APUNTAR'))
  const RESPUESTA = { solicitudId: 99, puesto: null, requisitos: DEBE, invitacion: 'encolada' }

  it('apunta sin puesto ni cobro, manda la invitación y deja a la persona en «Apuntados aquí hoy»', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ respuestas: { '/mesa/inscribir': RESPUESTA } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(llamadas.some((l) => l.url.includes('/mesa/personas?') && l.url.includes('zona=apuntar'))).toBe(true)

    expect(screen.getByText('Sin cuenta en la web')).toBeInTheDocument()
    expect(screen.getByText('En activo')).toBeInTheDocument()
    expect(screen.getByText(/En 2026 salió de/)).toHaveTextContent('Nazareno')
    expect(screen.getByRole('checkbox', { name: /Mandarle la invitación/ })).toBeChecked()
    // Ni puesto ni dinero.
    expect(screen.queryByRole('combobox', { name: 'Puesto' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Cobrar/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Apuntar y mandar a Tesorería' }))

    await waitFor(() => expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1))
    const cuerpo = post(llamadas, '/mesa/inscribir')[0].cuerpo
    expect(cuerpo).toMatchObject({ hermanoId: 20, salida: 'sabado-de-pasion', invitar: true })
    expect(cuerpo).not.toHaveProperty('puesto')
    expect(cuerpo?.clave).toMatch(/^[0-9a-f]{32}$/)
    expect(post(llamadas, '/mesa/cobrar')).toHaveLength(0)
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false)
    expect(await screen.findByText(/Abel Reyes, apuntado\. Que pase a Tesorería\. Le llega la invitación al área por correo\./)).toBeInTheDocument()
    // Vuelve al buscador y el apuntado queda en la lista de al lado.
    expect(screen.getByRole('textbox', { name: 'Buscar en el censo' })).toBeInTheDocument()
    const lista = screen.getByRole('region', { name: 'Apuntados aquí hoy' })
    expect(within(lista).getByText('Abel Reyes')).toBeInTheDocument()
    expect(within(lista).getByText('Invitación enviada')).toBeInTheDocument()
  })

  it('con la casilla desmarcada no manda `invitar`', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ respuestas: { '/mesa/inscribir': { ...RESPUESTA, invitacion: 'no' } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.click(screen.getByRole('checkbox', { name: /Mandarle la invitación/ }))
    await user.click(screen.getByRole('button', { name: 'Apuntar y mandar a Tesorería' }))
    await waitFor(() => expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1))
    expect(post(llamadas, '/mesa/inscribir')[0].cuerpo).not.toHaveProperty('invitar')
  })

  it('la casilla no sale si la ficha no es invitable (ya tiene cuenta, o no tiene correo)', async () => {
    const user = userEvent.setup()
    servidor({ ficha: { ...FICHA, cuentaWeb: 'activa', invitable: false } })
    const { unmount } = renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(await screen.findByText('Ya tiene cuenta en la web')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Mandarle la invitación/ })).not.toBeInTheDocument()
    unmount()

    servidor({ ficha: { ...FICHA, email: null, invitable: false } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(await screen.findByText(/Sin correo en su ficha no se le puede mandar la invitación/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Mandarle la invitación/ })).not.toBeInTheDocument()
  })

  it('si la invitación no pudo salir, lo dice y Secretaría se la manda luego', async () => {
    const user = userEvent.setup()
    servidor({ respuestas: { '/mesa/inscribir': { ...RESPUESTA, invitacion: 'no' } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.click(screen.getByRole('button', { name: 'Apuntar y mandar a Tesorería' }))
    expect(await screen.findByText(/No se ha podido mandar la invitación: Secretaría se la manda luego\./)).toBeInTheDocument()
  })

  it('el teléfono corregido va a la ficha antes de apuntar, y solo él', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ respuestas: { '/mesa/inscribir': RESPUESTA } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    const telefono = screen.getByRole('textbox', { name: 'Teléfono' })
    await user.clear(telefono)
    await user.type(telefono, '600111222')
    await user.click(screen.getByRole('button', { name: 'Apuntar y mandar a Tesorería' }))
    await waitFor(() => expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1))
    const patch = llamadas.find((l) => l.metodo === 'PATCH')
    expect(patch?.url).toContain('/mesa/personas/20')
    expect(patch?.cuerpo).toEqual({ telefono: '600111222' })
  })

  it('quien no está en activo: manda a Secretaría y no hay botón de apuntar', async () => {
    const user = userEvent.setup()
    servidor({ ficha: { ...FICHA, situacion: 'baja' } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(await screen.findByText(/Para seguir, Secretaría tiene que ponerla en activo/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Apuntar y mandar a Tesorería' })).not.toBeInTheDocument()
  })

  it('«No es hermano: dar de alta» da de alta, apunta a la salida y manda a Tesorería', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ respuestas: { '/mesa/personas': { id: 7, numeroHermano: null, nombre: 'Lucía', apellidos: 'Vega', invitacion: 'encolada', solicitud: { id: 55 } } } })
    renderWithProviders(<MesaProcesionPage />)
    await user.click(await screen.findByRole('button', { name: 'No es hermano: dar de alta' }))

    await user.type(screen.getByRole('textbox', { name: /^Nombre/ }), 'Lucía')
    await user.type(screen.getByRole('textbox', { name: /^Primer apellido/ }), 'Vega')
    fireEvent.change(screen.getByLabelText(/^Nacimiento/), { target: { value: '1990-03-01' } })
    await user.type(screen.getByRole('textbox', { name: /^Número/ }), '12345678z')
    await user.type(screen.getByRole('textbox', { name: /^Teléfono/ }), '600111222')
    await user.type(screen.getByRole('textbox', { name: /^Correo/ }), 'lucia@ejemplo.invalido')
    await user.click(screen.getByRole('button', { name: 'Dar de alta, apuntar y mandar a Tesorería' }))

    await waitFor(() => expect(post(llamadas, '/mesa/personas')).toHaveLength(1))
    expect(post(llamadas, '/mesa/personas')[0].cuerpo).toMatchObject({ salida: 'sabado-de-pasion', invitar: true })
    expect(await screen.findByText(/Lucía Vega, dado de alta \(sin número: lo pone Secretaría\), apuntado\. Que pase a Tesorería\./)).toBeInTheDocument()
    const lista = screen.getByRole('region', { name: 'Apuntados aquí hoy' })
    expect(within(lista).getByText('Alta nueva · invitación enviada')).toBeInTheDocument()
  })
})

describe('MesaProcesionPage · Tesorería', () => {
  // Tesorería también ve Apuntar y abre en ella: aquí se prueba la pestaña de cobrar.
  beforeEach(() => localStorage.setItem('mesa.zona', 'tesoreria'))
  it('solo cobra: ni puesto ni observaciones; la cola dice de dónde viene cada uno', async () => {
    const colas: Colas = {
      ...COLAS,
      porCobrar: [
        COLAS.porCobrar[0],
        { ...COLAS.porCobrar[0], solicitudId: 100, origen: 'apuntar', hermano: { ...COLAS.porCobrar[0].hermano, id: 21, nombre: 'Marta', apellidos: 'León Díaz' } },
        { ...COLAS.porCobrar[0], solicitudId: 101, origen: 'alta', hermano: { ...COLAS.porCobrar[0].hermano, id: 22, nombre: 'Irene', apellidos: 'Castro Gil' } },
      ],
    }
    const user = userEvent.setup()
    servidor({ ficha: { ...SIN_CUOTA_DEL_ANIO, solicitud: { ...SOLICITUD, pendiente: 20 } }, salidas: [conCuotaDeSalida, salidaRosario], colas })
    renderWithProviders(<MesaProcesionPage />)

    const cola = await screen.findByRole('region', { name: 'Por cobrar' })
    expect(await within(cola).findByText('Por la web · 20,00 €')).toBeInTheDocument()
    expect(within(cola).getByText('De Apuntar · 20,00 €')).toBeInTheDocument()
    expect(within(cola).getByText('Alta nueva · 20,00 €')).toBeInTheDocument()
    await user.click(within(cola).getByRole('button', { name: /Abel Reyes Díaz/ }))

    expect(await screen.findByText('Pidió la papeleta en su área.')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Puesto' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Observaciones' })).not.toBeInTheDocument()
  })

  it('cobra la cuota de hermano del año y la de salida de una vez, en efectivo, y pasa a Túnicas', async () => {
    const user = userEvent.setup()
    const ficha = { ...SIN_CUOTA_DEL_ANIO, solicitud: { ...SOLICITUD, pendiente: 20 }, requisitos: { ...AL_DIA, salidaPagada: false, salidaPendiente: 20, totalPendiente: 20, puedeRecoger: false } }
    const llamadas = servidor({ salidas: [conCuotaDeSalida, salidaRosario], ficha, respuestas: { '/mesa/cobrar': COBRADO_50 } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    // Busca a quien aún no ha recogido, esté apuntado o no.
    expect(llamadas.some((l) => l.url.includes('/mesa/personas?') && l.url.includes('zona=reparto'))).toBe(true)

    expect(screen.getByText('Mayor de 11 años: tenía 13 el 1 de enero')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Importe de Cuota de hermano 2027' })).toHaveValue('30,00')
    expect(screen.getByRole('textbox', { name: 'Importe de Cuota de salida 2027' })).toHaveValue('20,00')
    await user.click(screen.getByRole('button', { name: /^Cobrar 50,00\s€ en efectivo · pasa a Túnicas$/ }))

    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/inscribir')).toHaveLength(0)
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({
      hermanoId: 20, reciboIds: [], solicitudes: [{ solicitudId: 99, importe: 20 }], cuotaDelAnio: { year: 2027, importe: 30 }, metodoPago: 'EFECTIVO',
    })
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false)
    expect(await screen.findByText(/Abel Reyes\. Cobrado 50,00\s€ en efectivo\. Que pase a Túnicas\./)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Buscar en el censo' })).toBeInTheDocument()
  })

  it('con la cuota de salida a 0 € no hay línea de cuota de salida, y no bloquea: se cobra lo demás', async () => {
    const user = userEvent.setup()
    // La salida de siempre tiene la cuota a 0.
    const llamadas = servidor({ ficha: { ...SIN_CUOTA_DEL_ANIO, solicitud: SOLICITUD }, respuestas: { '/mesa/cobrar': { cobrados: [], total: 30, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByRole('checkbox', { name: 'Cobrar Cuota de hermano 2027' })).toBeChecked()
    expect(screen.queryByRole('checkbox', { name: /Cuota de salida/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Falta el importe/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Cobrar 30,00\s€ en efectivo · pasa a Túnicas$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    // La solicitud va con importe 0 para que no se quede «por cobrar».
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({ solicitudes: [{ solicitudId: 99, importe: 0 }], cuotaDelAnio: { year: 2027, importe: 30 } })
  })

  it('sin nada que pagar y con la salida a 0 €, deja pasar a Túnicas', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: { ...FICHA, requisitos: AL_DIA, solicitud: SOLICITUD }, respuestas: { '/mesa/cobrar': { cobrados: [], total: 0, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(await screen.findByText(/no hay nada que pagar por la salida/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pasar a Túnicas' }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({ reciboIds: [], solicitudes: [{ solicitudId: 99, importe: 0 }] })
  })

  it('sin importe puesto en la cuota del año lo pide: se escribe o se desmarca lo que no se cobra hoy', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({
      salidas: [conCuotaDeSalida, salidaRosario],
      ficha: { ...FICHA, solicitud: { ...SOLICITUD, pendiente: 20 }, cuotaDelAnio: { year: 2027, edad: 9, tramo: 'HASTA_11', importe: null, emitida: false } },
      respuestas: { '/mesa/cobrar': { cobrados: [], total: 35, repetida: false } },
    })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(screen.getByText('11 años o menos: tenía 9 el 1 de enero')).toBeInTheDocument()
    expect(screen.getByText(/Falta el importe/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /pasa a Túnicas$|^Pasar a Túnicas$/ })).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'Importe de Cuota de hermano 2027' }), '15')
    // La cuota de salida de 20 € no se cobra hoy.
    await user.click(screen.getByRole('checkbox', { name: 'Cobrar Cuota de salida 2027' }))
    // La de 2027 ya emitida (20 €) y la de su edad (15 €).
    await user.click(screen.getByRole('button', { name: /^Cobrar 35,00\s€ en efectivo · pasa a Túnicas$/ }))

    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({ reciboIds: [30], solicitudes: [], cuotaDelAnio: { year: 2027, importe: 15 } })
    expect(await screen.findByText(/Queda por cobrar: Cuota de salida 2027\./)).toBeInTheDocument()
  })

  it('en el Rosario el donativo vacío no bloquea: cuenta como 0 y pasa a Túnicas', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.salida', 'rosario-vespertino')
    const ficha = { ...FICHA, salida: 'rosario-vespertino' as const, requisitos: AL_DIA, solicitud: { ...SOLICITUD, puesto: 'Vela', donativo: null, pendiente: 0, concepto: 'Donativo Rosario vespertino 2027' } }
    const llamadas = servidor({ ficha, respuestas: { '/mesa/cobrar': { cobrados: [], total: 0, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    const titulo = 'Donativo de Rosario vespertino 2027'
    expect(await screen.findByRole('textbox', { name: `Importe de ${titulo}` })).toHaveValue('')
    expect(screen.queryByText(/Falta el importe/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pasar a Túnicas' }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({ reciboIds: [], solicitudes: [{ solicitudId: 99, importe: 0 }] })
  })

  it('en el Rosario cobra la voluntad de la solicitud, con lo que dé al final', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.salida', 'rosario-vespertino')
    const ficha = { ...FICHA, salida: 'rosario-vespertino' as const, requisitos: { ...AL_DIA, salidaPagada: false, salidaPendiente: 5, totalPendiente: 5, puedeRecoger: false },
      solicitud: { ...SOLICITUD, puesto: 'Vela', donativo: 5, pendiente: 5, concepto: 'Donativo Rosario vespertino 2027' } }
    const llamadas = servidor({ ficha, respuestas: { '/mesa/cobrar': { cobrados: [{ id: 70, concepto: 'Donativo Rosario vespertino 2027', importe: 3 }], total: 3, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    const titulo = 'Donativo de Rosario vespertino 2027'
    expect(await screen.findByRole('checkbox', { name: `Cobrar ${titulo}` })).toBeChecked()
    const voluntad = screen.getByRole('textbox', { name: `Importe de ${titulo}` })
    expect(voluntad).toHaveValue('5,00')
    await user.clear(voluntad)
    await user.type(voluntad, '3')
    await user.click(screen.getByRole('button', { name: /^Cobrar 3,00\s€ en efectivo · pasa a Túnicas$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({ reciboIds: [], solicitudes: [{ solicitudId: 99, importe: 3 }] })
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).not.toHaveProperty('cuotaDelAnio')
    expect(await screen.findByText(/Que pase a Túnicas/)).toBeInTheDocument()
  })

  it('quien llega sin apuntar: avisa, lo apunta aquí sin puesto y luego se cobra', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: SIN_CUOTA_DEL_ANIO, respuestas: { '/mesa/inscribir': { solicitudId: 99, puesto: null, requisitos: AL_DIA, invitacion: 'no' } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    const aviso = await screen.findByRole('region', { name: 'Si llega sin apuntar' })
    expect(within(aviso).getByText(/no está apuntado a la salida/)).toBeInTheDocument()
    // Sin apuntar no hay botón principal; sí se puede cobrar solo la cuota.
    expect(screen.queryByRole('button', { name: /pasa a Túnicas/ })).not.toBeInTheDocument()
    await user.click(within(aviso).getByRole('button', { name: 'Apuntarlo aquí' }))
    await waitFor(() => expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1))
    const cuerpo = post(llamadas, '/mesa/inscribir')[0].cuerpo
    expect(cuerpo).toMatchObject({ hermanoId: 20, salida: 'sabado-de-pasion' })
    expect(cuerpo).not.toHaveProperty('puesto')
    expect(cuerpo).not.toHaveProperty('invitar')
  })

  it('«Solo cobrar la cuota» cobra la cuota del año sin apuntar a la salida', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: SIN_CUOTA_DEL_ANIO, respuestas: { '/mesa/cobrar': { cobrados: [], total: 30, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    await user.click(await screen.findByRole('button', { name: /^Solo cobrar la cuota 30,00\s€$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({
      hermanoId: 20, reciboIds: [], solicitudes: [], cuotaDelAnio: { year: 2027, importe: 30 }, metodoPago: 'EFECTIVO',
    })
    expect(post(llamadas, '/mesa/inscribir')).toHaveLength(0)
    expect(await screen.findByText(/Abel Reyes, cobrada la cuota \(30,00\s€ en efectivo\)\. No está apuntado a la salida\./)).toBeInTheDocument()
  })

  it('«Solo cobrar la cuota» no se puede pulsar si falta el importe de la cuota del año', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: { ...FICHA, cuotaDelAnio: { year: 2027, edad: 9, tramo: 'HASTA_11', importe: null, emitida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText(/Falta el importe/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Solo cobrar la cuota' })).toBeDisabled()
    expect(post(llamadas, '/mesa/cobrar')).toHaveLength(0)
  })

  it('si se cae la red al cobrar, lo dice, no pierde nada y el reintento lleva la misma clave', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ salidas: [conCuotaDeSalida, salidaRosario], ficha: { ...FICHA, solicitud: { ...SOLICITUD, pendiente: 20 } }, respuestas: { '/mesa/cobrar': 'red' } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    const cobrar = await screen.findByRole('button', { name: /^Cobrar 40,00\s€ en efectivo · pasa a Túnicas$/ })
    await user.click(cobrar)
    expect(await screen.findByText(/No hay conexión y no se ha guardado.*no se cobrará dos veces/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Cobrar Cuota 2027' })).toBeChecked()
    await user.click(cobrar)
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(2))
    const [primero, segundo] = post(llamadas, '/mesa/cobrar')
    expect(segundo.cuerpo?.clave).toBe(primero.cuerpo?.clave)
  })

  it('perdonar la cuota lo puede marcar Tesorería, con su motivo; Albacería no ve el botón', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ respuestas: { '/mesa/perdonar': { perdonadas: [{ id: 30, concepto: 'Cuota 2027' }], repetida: false } } })
    const { unmount } = renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    await user.click(await screen.findByRole('button', { name: 'Perdonar la cuota' }))
    const dialogo = screen.getByRole('dialog')
    expect(within(dialogo).getByText(/Lo decide el Hermano Mayor/)).toBeInTheDocument()
    await user.type(within(dialogo).getByRole('textbox', { name: /motivo/i }), 'Apuros')
    await user.click(within(dialogo).getByRole('button', { name: 'Perdonar' }))
    await waitFor(() => expect(post(llamadas, '/mesa/perdonar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/perdonar')[0].cuerpo).toMatchObject({ reciboIds: [30], motivo: 'Apuros' })
    unmount()

    como('ALBACERIA')
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await screen.findByRole('checkbox', { name: 'Cobrar Cuota 2027' })
    expect(screen.queryByRole('button', { name: /Perdonar/ })).not.toBeInTheDocument()
  })
})

describe('MesaProcesionPage · el censo en la mesa', () => {
  it('Tesorería y Albacería dan de alta y buscan a trozos desde Apuntar, como Secretaría', async () => {
    for (const cargo of ['TESORERIA', 'ALBACERIA']) {
      como(cargo)
      servidor()
      const { unmount } = renderWithProviders(<MesaProcesionPage />)
      expect(await screen.findByRole('button', { name: 'No es hermano: dar de alta' })).toBeInTheDocument()
      expect(screen.queryByText(/El DNI, el teléfono o el correo, enteros/)).not.toBeInTheDocument()
      unmount()
    }
  })

  it('Secretaría sí da de alta (en Apuntar) y busca a trozos', async () => {
    como('SECRETARIA')
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByRole('button', { name: 'No es hermano: dar de alta' })).toBeInTheDocument()
    expect(screen.queryByText(/El DNI, el teléfono o el correo, enteros/)).not.toBeInTheDocument()
  })

  it('«Mesa: apuntar» busca a trozos y da de alta', async () => {
    como('MESA_APUNTAR')
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByRole('button', { name: 'No es hermano: dar de alta' })).toBeInTheDocument()
    expect(screen.queryByText(/El DNI, el teléfono o el correo, enteros/)).not.toBeInTheDocument()
  })

  it('en Apuntar el documento sale y se corrige con su tipo, igual que el teléfono', async () => {
    como('MESA_APUNTAR')
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: { ...FICHA, dni: 'X1234567L', tipoDocumento: 'NIE' }, respuestas: { '/mesa/inscribir': { solicitudId: 99, puesto: null, requisitos: DEBE, invitacion: 'no' } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(screen.getByRole('textbox', { name: 'Número' })).toHaveValue('X1234567L')
    await user.click(screen.getByRole('combobox', { name: 'Documento' }))
    await user.click(await screen.findByRole('option', { name: 'DNI' }))
    const numero = screen.getByRole('textbox', { name: 'Número' })
    await user.clear(numero)
    await user.type(numero, '12345678z')
    await user.click(screen.getByRole('button', { name: 'Apuntar y mandar a Tesorería' }))
    await waitFor(() => expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1))
    expect(llamadas.find((l) => l.metodo === 'PATCH')?.cuerpo).toEqual({ tipoDocumento: 'DNI', dni: '12345678z' })
  })

  it('un número que no vale para su tipo se marca y no apunta', async () => {
    como('MESA_APUNTAR')
    const user = userEvent.setup()
    const llamadas = servidor()
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.type(screen.getByRole('textbox', { name: 'Número' }), '1234')
    expect(screen.getByRole('textbox', { name: 'Número' })).toBeInvalid()
    await user.click(screen.getByRole('button', { name: 'Apuntar y mandar a Tesorería' }))
    expect(llamadas.some((l) => l.metodo === 'PATCH' || l.url.includes('/mesa/inscribir'))).toBe(false)
  })
})

describe('MesaProcesionPage · Túnicas', () => {
  beforeEach(() => localStorage.setItem('mesa.zona', 'tunicas'))
  const apuntado = { ...FICHA, solicitud: SOLICITUD, requisitos: AL_DIA }

  it('propone la ropa del año pasado y la da, con el puesto confirmado', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: apuntado, respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)

    const cola = await screen.findByRole('region', { name: 'Listos para la ropa' })
    await user.click(await within(cola).findByRole('button', { name: /Abel Reyes Díaz/ }))

    expect(await screen.findByRole('combobox', { name: 'Puesto' })).toHaveTextContent('Nazareno')
    expect(screen.getByText(/En 2026: Nazareno · túnica 140-107 · capirote 150/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'N.º de túnica' })).toHaveValue('140-107')
    expect(await screen.findByText('Libre en el ropero · talla 140')).toBeInTheDocument()
    // El cíngulo va con la túnica del ropero, y se ve cuántos quedan.
    expect(screen.getByRole('button', { name: 'Se lo lleva' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Quedan 7 en el ropero')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dar la ropa' }))

    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/entregar')[0].cuerpo).toMatchObject({
      solicitudId: 99, puesto: 'Nazareno', origenTunica: 'ROPERO', numTunicaAsignada: '140-107', numCapiroteAsignado: '150', cingulo: 'PRESTADO',
    })
    expect(await screen.findByText(/Nazareno, túnica 140-107\. Recogida/)).toBeInTheDocument()

    // Recogida, se imprime la papeleta para dársela en mano.
    const pestana = pestanaDeImpresion()
    await user.click(screen.getByRole('button', { name: 'Imprimir papeleta' }))
    await waitFor(() => expect(pestana.location.href).toBe('blob:papeleta'))
    expect(llamadas.some((l) => l.metodo === 'GET' && l.url.endsWith('/procesion/admin/papeletas/99/pdf'))).toBe(true)
  })

  it('enseña la ropa del año pasado y manda solo la ropa nueva que cambia', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({
      ficha: { ...apuntado, tallaAntigua: '1,45', tunicaAntigua: '145-31', tocadoAntiguo: '135', tunicaNueva: '150-12' },
      respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', repetida: false } },
    })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText('Del año pasado: talla 1,45 · túnica 145-31 · capirote o faraona 135')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Túnica nueva' })).toHaveValue('150-12')
    await user.type(screen.getByRole('textbox', { name: 'Talla nueva' }), '1,50')
    await user.click(screen.getByRole('button', { name: 'Dar la ropa' }))

    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    const cuerpo = post(llamadas, '/mesa/entregar')[0].cuerpo as Record<string, unknown>
    expect(cuerpo).toMatchObject({ tallaNueva: '1,50' })
    expect(cuerpo).not.toHaveProperty('tunicaNueva')
    expect(cuerpo).not.toHaveProperty('tocadoNuevo')
  })

  it('quien ya ocupa el puesto con cupo no cuenta dos veces: lo ve en su cupo, sin aviso', async () => {
    const user = userEvent.setup()
    servidor({ salidas: [conCupos, salidaRosario], apuntados: conNazareno, ficha: { ...apuntado, solicitud: { ...SOLICITUD, puesto: 'Nazareno' } } })
    renderWithProviders(<MesaProcesionPage />)
    const cola = await screen.findByRole('region', { name: 'Listos para la ropa' })
    await user.click(await within(cola).findByRole('button', { name: /Abel Reyes Díaz/ }))

    expect(await screen.findByText('Cupo: 1 de 1')).toBeInTheDocument()
    expect(screen.queryByText(/Cupo lleno/)).not.toBeInTheDocument()
  })

  it('el puesto se elige de la lista; la talla al hombro solo en trono, y trono no lleva capirote ni faraona', async () => {
    const user = userEvent.setup()
    servidor({ ficha: apuntado })
    renderWithProviders(<MesaProcesionPage />)
    const cola = await screen.findByRole('region', { name: 'Listos para la ropa' })
    await user.click(await within(cola).findByRole('button', { name: /Abel Reyes Díaz/ }))

    // Nazareno: capirote sí, hombro no.
    const puesto = await screen.findByRole('combobox', { name: 'Puesto' })
    expect(screen.getByRole('group', { name: 'Capirote o faraona' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Talla (hombro)' })).not.toBeInTheDocument()

    await user.click(puesto)
    await user.click(await screen.findByRole('option', { name: 'Trono' }))
    expect(screen.getByRole('textbox', { name: 'Talla (hombro)' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Capirote o faraona' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'N.º de capirote' })).not.toBeInTheDocument()
  })

  it('sin túnica en casa ni la de antes libre, propone la de su talla y lo dice', async () => {
    const user = userEvent.setup()
    const porTalla = { ...apuntado, alturaHombro: 145, propuesta: { ...apuntado.propuesta, tunica: { origen: 'ROPERO' as const, numero: '146-03', porTalla: true } } }
    servidor({ ficha: porTalla })
    renderWithProviders(<MesaProcesionPage />)

    const cola = await screen.findByRole('region', { name: 'Listos para la ropa' })
    await user.click(await within(cola).findByRole('button', { name: /Abel Reyes Díaz/ }))
    expect(await screen.findByRole('textbox', { name: 'N.º de túnica' })).toHaveValue('146-03')
    expect(screen.getByText(/Propuesta por su talla \(1,45 m al hombro\)/)).toBeInTheDocument()

    // Si la mesa escribe otra, el aviso ya no es de esa.
    await user.clear(screen.getByRole('textbox', { name: 'N.º de túnica' }))
    await user.type(screen.getByRole('textbox', { name: 'N.º de túnica' }), '150-01')
    expect(screen.queryByText(/Propuesta por su talla/)).not.toBeInTheDocument()
  })

  it('sin cíngulos en el ropero se le debe; con túnica propia lleva el suyo', async () => {
    const user = userEvent.setup()
    const sinCingulos = { ...apuntado, cingulos: { total: 10, prestados: 10, enElRopero: 0, debidos: 2 } }
    const llamadas = servidor({ ficha: sinCingulos, respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', cingulo: 'DEBIDO', repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByRole('button', { name: 'Se le debe' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Se lo lleva' })).toBeDisabled()
    expect(screen.getByText(/No quedan cíngulos en el ropero/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Propia' }))
    expect(screen.getByRole('button', { name: 'Propio' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Del ropero' }))
    expect(screen.getByRole('button', { name: 'Se le debe' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Dar la ropa' }))
    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/entregar')[0].cuerpo).toMatchObject({ cingulo: 'DEBIDO' })
    expect(await screen.findByText(/sin cíngulo \(se le debe\)\. Recogida/)).toBeInTheDocument()
  })

  it('quien trae ropa sin devolver lo ve avisado', async () => {
    const user = userEvent.setup()
    servidor({ ficha: { ...apuntado, prendas: [{ id: 7, tipo: 'TUNICA', numero: '140-107', talla: '140', fechaAsignacion: null }], cingulosSinDevolver: [{ papeletaId: 70, year: 2026 }] } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(await screen.findByText(/Tiene sin devolver: túnica 140-107 y cíngulo/)).toBeInTheDocument()
    expect(screen.getByText('Ya tiene uno prestado: se queda con ese')).toBeInTheDocument()
  })

  it('si se apuntó a quien no era, se cancela desde Túnicas, con confirmación', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: apuntado })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.click(await screen.findByRole('button', { name: 'Cancelar la inscripción' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar la inscripción' }))
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'DELETE' && l.url.includes('/admin/solicitudes/99'))).toBe(true))
  })

  it('una túnica libre en el ropero pero en la papeleta de otro este año no se da', async () => {
    const user = userEvent.setup()
    servidor({ ficha: apuntado, prendas: { '140-107': [{ ...libre('140-107', '140'), enPapeleta: { id: 5, nombre: 'Álvaro', apellidos: 'Gómez Fernández' } }] } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(await screen.findByText('Va en la papeleta de Álvaro Gómez Fernández de este año')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Dar la ropa' })).toBeDisabled())
  })

  it('sin pagar no sale la túnica: lo dice y manda a Tesorería', async () => {
    const user = userEvent.setup()
    servidor({ ficha: { ...apuntado, requisitos: DEBE } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText('La túnica no sale todavía.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dar la ropa' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'A Tesorería' }))
    expect(await screen.findByRole('checkbox', { name: 'Cobrar Cuota 2027' })).toBeChecked()
    expect(screen.getByRole('tab', { name: 'Tesorería' })).toHaveAttribute('aria-selected', 'true')
  })

  it('una túnica que tiene otra persona dice quién y no deja darla', async () => {
    const user = userEvent.setup()
    servidor({ ficha: apuntado, prendas: { '140-107': [{ id: 3, numero: '140-107', talla: '140', estado: 'PRESTADA', hermano: { id: 5, nombre: 'Lucía', apellidos: 'Rosillo Mansidao' } }] } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText('La tiene Lucía Rosillo Mansidao')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Dar la ropa' })).toBeDisabled())
  })

  it('una solicitud sin puesto (la de Apuntar) deja elegirlo aquí, y sin él no se da la ropa', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({
      ficha: { ...apuntado, solicitud: { ...SOLICITUD, puesto: null, origen: 'MESA' }, propuesta: { ...FICHA.propuesta, puesto: '' } },
      respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Bocina', numTunicaAsignada: '140-107', repetida: false } },
    })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText('Falta el puesto: elige uno de la lista.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dar la ropa' })).toBeDisabled()
    await user.click(screen.getByRole('combobox', { name: 'Puesto' }))
    await user.click(await screen.findByRole('option', { name: 'Bocina' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Dar la ropa' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Dar la ropa' }))
    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/entregar')[0].cuerpo).toMatchObject({ solicitudId: 99, puesto: 'Bocina' })
  })

  it('en el Rosario se va de traje: solo se confirma el puesto', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.salida', 'rosario-vespertino')
    const llamadas = servidor({ ficha: { ...apuntado, salida: 'rosario-vespertino', solicitud: { ...SOLICITUD, puesto: 'Vela' } }, respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Vela', numTunicaAsignada: null, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByRole('button', { name: 'Confirmar el puesto' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'N.º de túnica' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar el puesto' }))
    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/entregar')[0].cuerpo).not.toHaveProperty('origenTunica')
    expect(llamadas.some((l) => l.url.includes('/mesa/personas/20?salida=rosario-vespertino'))).toBe(true)
  })
})

describe('MesaProcesionPage · Listado y teclado', () => {
  it('el listado es la hoja de siempre, con el punto de cada uno', async () => {
    localStorage.setItem('mesa.zona', 'listado')
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    const tabla = await screen.findByRole('table', { name: 'Apuntados' })
    const aaron = within(tabla).getByRole('row', { name: /Aaron/ })
    // La fecha de nacimiento y el teléfono están en la ficha, no en la tabla.
    expect(within(tabla).queryByRole('columnheader', { name: 'Nacimiento' })).not.toBeInTheDocument()
    expect(within(tabla).queryByRole('columnheader', { name: 'Teléfono' })).not.toBeInTheDocument()
    expect(within(aaron).queryByText('623577927')).not.toBeInTheDocument()
    expect(within(aaron).getByText(/1,45 m/)).toBeInTheDocument()
    expect(within(aaron).getByText('Propia')).toBeInTheDocument()
    expect(within(aaron).getByText('Recogida')).toBeInTheDocument()
    expect(within(tabla).getByText('Debe 20,00 €')).toBeInTheDocument()
    expect(screen.getByText(/2 apuntados, 1 con la ropa/)).toBeInTheDocument()
  })

  it('desde el listado se reimprime la papeleta de quien ya la recogió, sin abrir su ficha', async () => {
    localStorage.setItem('mesa.zona', 'listado')
    const user = userEvent.setup()
    const llamadas = servidor()
    renderWithProviders(<MesaProcesionPage />)
    const tabla = await screen.findByRole('table', { name: 'Apuntados' })
    const pestana = pestanaDeImpresion()

    await user.click(within(tabla).getByRole('button', { name: /Imprimir la papeleta de Aaron/ }))
    await waitFor(() => expect(pestana.location.href).toBe('blob:papeleta'))
    expect(llamadas.some((l) => l.url.endsWith('/procesion/admin/papeletas/1/pdf'))).toBe(true)
    expect(llamadas.some((l) => /\/mesa\/personas\/\d+$/.test(l.url.split('?')[0])), 'no abre la ficha').toBe(false)
    // Solo las recogidas se imprimen: la solicitud sin recoger no tiene botón.
    expect(within(tabla).getAllByRole('button', { name: /Imprimir la papeleta/ })).toHaveLength(1)
  })

  it('desde el listado, una solicitud sin recoger se corrige o se cancela', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.zona', 'listado')
    const llamadas = servidor({ ficha: { ...FICHA, solicitud: SOLICITUD, requisitos: AL_DIA } })
    renderWithProviders(<MesaProcesionPage />)
    await abrirEnElListado(user)

    expect(await screen.findByText(/Apuntado desde su área, sin recoger · al día/)).toBeInTheDocument()
    // El puesto se elige de la lista: no se escribe.
    await user.click(screen.getByRole('combobox', { name: 'Puesto' }))
    await user.click(await screen.findByRole('option', { name: 'Bocina' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PATCH' && l.url.includes('/admin/solicitudes/99'))).toBe(true))
    expect(llamadas.find((l) => l.url.includes('/admin/solicitudes/99'))?.cuerpo).toMatchObject({ puesto: 'Bocina' })

    await abrirEnElListado(user)
    await user.click(await screen.findByRole('button', { name: 'Cancelar solicitud' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar solicitud' }))
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'DELETE' && l.url.includes('/admin/solicitudes/99'))).toBe(true))
  })

  it('anular una papeleta no promete que la ropa vuelva al ropero: sigue a su nombre', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.zona', 'listado')
    const papeleta = {
      id: 5, year: 2027, puesto: 'Nazareno', puestoPedido: 'Nazareno', tramo: null, observaciones: null,
      numTunicaAsignada: '140-107', numCapiroteAsignado: null, numFaraonaAsignada: null, origenTunica: 'ROPERO' as const, cingulo: 'PRESTADO' as const,
      recibo: { id: 1, concepto: 'Papeleta de sitio 2027', importe: 0, estado: 'EXENTO' as const, metodoPago: null, tipo: 'PAPELETA_SITIO' },
    }
    servidor({ ficha: { ...FICHA, papeleta, requisitos: AL_DIA } })
    renderWithProviders(<MesaProcesionPage />)
    await abrirEnElListado(user)
    await user.click(await screen.findByRole('button', { name: 'Anular papeleta' }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByText(/La ropa sigue a su nombre hasta que la devuelva\./)).toBeInTheDocument()
    expect(within(dialogo).queryByText(/vuelve a estar libre/)).not.toBeInTheDocument()
  })

  it('«Le falta el cíngulo» filtra el listado, y desde la ficha se le da cuando lo haya', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.zona', 'listado')
    const papeleta = {
      id: 5, year: 2027, puesto: 'Nazareno', puestoPedido: 'Nazareno', tramo: null, observaciones: null,
      numTunicaAsignada: '140-107', numCapiroteAsignado: null, numFaraonaAsignada: null, origenTunica: 'ROPERO' as const, cingulo: 'DEBIDO' as const,
      recibo: { id: 1, concepto: 'Papeleta de sitio 2027', importe: 0, estado: 'EXENTO' as const, metodoPago: null, tipo: 'PAPELETA_SITIO' },
    }
    const llamadas = servidor({ apuntados: { ...APUNTADOS, faltanCingulos: 1 }, ficha: { ...FICHA, papeleta, requisitos: AL_DIA } })
    renderWithProviders(<MesaProcesionPage />)

    await user.click(await screen.findByRole('button', { name: 'Le falta el cíngulo · 1' }))
    await waitFor(() => expect(llamadas.some((l) => l.url.includes('/mesa/apuntados') && l.url.includes('faltaCingulo=1'))).toBe(true))

    await abrirEnElListado(user)
    expect(await screen.findByText(/Se le debe el cíngulo/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dárselo ahora' }))
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PATCH' && l.url.includes('/admin/papeletas/5'))).toBe(true))
    expect(llamadas.find((l) => l.url.includes('/admin/papeletas/5'))?.cuerpo).toEqual({ cingulo: 'PRESTADO' })
  })

  it('al corregir, la ropa que ya tiene la papeleta no se mira en el ropero; solo la que se cambia', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.zona', 'listado')
    const papeleta = {
      id: 5, year: 2027, puesto: 'Nazareno', puestoPedido: 'Nazareno', tramo: null, observaciones: null,
      numTunicaAsignada: '140-107', numCapiroteAsignado: null, numFaraonaAsignada: null, origenTunica: 'ROPERO' as const, cingulo: 'DEVUELTO' as const,
      recibo: { id: 1, concepto: 'Papeleta de sitio 2027', importe: 0, estado: 'EXENTO' as const, metodoPago: null, tipo: 'PAPELETA_SITIO' },
    }
    const otraPersona = { id: 3, numero: '140-107', talla: '140', estado: 'PRESTADA' as const, hermano: { id: 5, nombre: 'Lucía', apellidos: 'Rosillo Mansidao' } }
    const llamadas = servidor({
      ficha: { ...FICHA, papeleta, requisitos: AL_DIA },
      prendas: { '140-107': [otraPersona], '140-200': [{ ...otraPersona, numero: '140-200' }] },
    })
    renderWithProviders(<MesaProcesionPage />)
    await abrirEnElListado(user)

    // La salida pasó y la túnica ya la tiene otra persona: su papeleta se sigue pudiendo corregir.
    expect(await screen.findByText('Asignada en esta papeleta')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled()
    expect(llamadas.some((l) => l.url.includes('/mesa/prendas'))).toBe(false)

    const tunica = screen.getByRole('textbox', { name: 'N.º de túnica' })
    await user.clear(tunica)
    await user.type(tunica, '140-200')
    expect(await screen.findByText('La tiene Lucía Rosillo Mansidao')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled())
  })

  it('Alt+número cambia de zona, y cada ordenador la recuerda', async () => {
    const user = userEvent.setup()
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    await screen.findByRole('textbox', { name: 'Buscar en el censo' })
    await user.keyboard('{Alt>}3{/Alt}')
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
    expect(localStorage.getItem('mesa.zona')).toBe('tunicas')
  })
})

describe('MesaProcesionPage · Devolución', () => {
  beforeEach(() => localStorage.setItem('mesa.zona', 'devolucion'))
  const conRopa: FichaDeMesa = {
    ...FICHA, requisitos: AL_DIA,
    prendas: [
      { id: 1, tipo: 'TUNICA', numero: '140-107', talla: '140', fechaAsignacion: '2027-03-08T17:00:00.000Z' },
      { id: 2, tipo: 'CAPIROTE', numero: '150', talla: null, fechaAsignacion: '2027-03-08T17:00:00.000Z' },
    ],
    cingulosSinDevolver: [{ papeletaId: 77, year: 2027 }],
  }
  const lista: SinDevolver[] = [{
    hermano: { id: 20, nombre: 'Abel', apellidos: 'Reyes Díaz', fechaNacimiento: FICHA.fechaNacimiento, numeroHermano: 57, telefono: '622661532' },
    prendas: [{ id: 1, tipo: 'TUNICA', numero: '140-107', fechaAsignacion: null }, { id: 2, tipo: 'CAPIROTE', numero: '150', fechaAsignacion: null }],
    cingulos: [{ id: 77, year: 2027 }],
  }]

  it('la lista dice quién no ha devuelto y qué; lo devuelve todo, lo roto al taller', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: conRopa, sinDevolver: lista, respuestas: { '/mesa/devolver': { prendas: [], cingulos: 1, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)

    const pendientes = await screen.findByRole('region', { name: 'Sin devolver' })
    expect(await within(pendientes).findByText(/túnica 140-107, capirote 150 y cíngulo/)).toBeInTheDocument()
    await user.click(within(pendientes).getByRole('button', { name: /Abel Reyes Díaz/ }))

    expect(await screen.findByText(/al lavado/)).toBeInTheDocument()
    await user.click(screen.getAllByLabelText('Rota: al taller')[1])
    await user.click(screen.getByRole('button', { name: 'Lo devuelve todo' }))

    await waitFor(() => expect(post(llamadas, '/mesa/devolver')).toHaveLength(1))
    expect(post(llamadas, '/mesa/devolver')[0].cuerpo).toMatchObject({ hermanoId: 20, prendas: [{ id: 1 }, { id: 2, rota: true }], cingulos: [77] })
    expect(await screen.findByText(/Abel Reyes: lo ha devuelto todo/)).toBeInTheDocument()
  })

  it('si no trae algo, sigue a su nombre y lo dice', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: conRopa, respuestas: { '/mesa/devolver': { prendas: [], cingulos: 0, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await user.type(await screen.findByRole('textbox', { name: 'Buscar en el censo' }), 'Abel')
    await user.click(await screen.findByRole('button', { name: /Abel Reyes Díaz/ }))
    expect(llamadas.some((l) => l.url.includes('/mesa/personas?') && l.url.includes('zona=devolucion'))).toBe(true)

    await user.click(await screen.findByRole('checkbox', { name: 'Cíngulo' }))
    await user.click(screen.getByRole('button', { name: 'Devolver lo marcado' }))
    await waitFor(() => expect(post(llamadas, '/mesa/devolver')).toHaveLength(1))
    expect(post(llamadas, '/mesa/devolver')[0].cuerpo).toMatchObject({ cingulos: [] })
    expect(await screen.findByText(/Le falta: cíngulo/)).toBeInTheDocument()
  })

  it('en el Rosario no hay devolución: se va de traje', async () => {
    localStorage.setItem('mesa.salida', 'rosario-vespertino')
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    // La devolución guardada no existe en una salida de traje: abre en la primera que ve el cargo.
    expect(await screen.findByRole('tab', { name: 'Apuntar', selected: true })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Devolución' })).not.toBeInTheDocument()
  })
})

describe('MesaProcesionPage · Salidas', () => {
  it('con una sola salida sin ropa no hay selector, ni zonas de ropa', async () => {
    localStorage.setItem('mesa.zona', 'tesoreria')
    servidor({ salidas: [salidaRosario], apuntados: { ...APUNTADOS, salida: 'rosario-vespertino' } })
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByRole('tab', { name: 'Tesorería' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Salida' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Devolución' })).not.toBeInTheDocument()
    expect(await screen.findByText(/^Rosario vespertino 2027/)).toBeInTheDocument()
  })

  it('con dos salidas se elige, se recuerda y todo se pide de la elegida', async () => {
    const user = userEvent.setup()
    localStorage.setItem('mesa.zona', 'listado')
    const llamadas = servidor()
    renderWithProviders(<MesaProcesionPage />)
    await screen.findByRole('table', { name: 'Apuntados' })
    expect(llamadas.some((l) => l.url.includes('/mesa/apuntados?salida=sabado-de-pasion'))).toBe(true)
    await user.click(screen.getByRole('combobox', { name: 'Salida' }))
    await user.click(await screen.findByRole('option', { name: 'Rosario vespertino' }))
    await waitFor(() => expect(llamadas.some((l) => l.url.includes('/mesa/apuntados?salida=rosario-vespertino'))).toBe(true))
    expect(localStorage.getItem('mesa.salida')).toBe('rosario-vespertino')
  })

  it('sin salidas activas lo dice y, a Secretaría, la lleva a crearlas', async () => {
    como('SECRETARIA')
    servidor({ salidas: [] })
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByText(/no hay salidas activas/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Procesión → Salidas' })).toHaveAttribute('href', '/cms/procesion/salidas')
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('quien no puede crear salidas ve el aviso sin enlace', async () => {
    servidor({ salidas: [] })
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByText(/no hay salidas activas\. pídelas a secretaría\./i)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Procesión → Salidas' })).not.toBeInTheDocument()
  })

  it('si no se pueden cargar las salidas, lo dice como error', async () => {
    servidor({ salidas: 'error' })
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByText('No se han podido cargar las salidas.')).toBeInTheDocument()
    expect(screen.queryByText(/no hay salidas activas/i)).not.toBeInTheDocument()
  })
})
