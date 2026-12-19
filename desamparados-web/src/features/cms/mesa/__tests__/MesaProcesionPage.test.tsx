import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import { useAuthStore } from '../../../altas/auth/store'
import MesaProcesionPage from '../MesaProcesionPage'
import { CanalCmsProvider } from '../../../../app/canalCms'
import { instalarEventSourceFalso } from '../../../../test/eventSourceFalso'
import type { Apuntados, FichaDeMesa, PersonaEnLista, PrendaDelRopero, Requisitos, SinDevolver } from '../../../../lib/api/mesa'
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
  cuentaWeb: 'sin-cuenta', salidaAnterior: { anio: 2026, puesto: 'Nazareno' },
  // La cuota de 2027 ya está emitida (va en DEBE): no se ofrece otra.
  cuotaDelAnio: { year: 2027, edad: 13, tramo: 'MAYOR_DE_11', importe: null, emitida: true },
}

const SOLICITUD: NonNullable<FichaDeMesa['solicitud']> = {
  id: 99, puesto: 'Nazareno', observaciones: null, origen: 'WEB', donativo: null, pendiente: 0, cobrada: false, concepto: 'Papeleta de sitio 2027',
  cita: { fecha: '2027-03-08T00:00:00.000Z', horaInicio: '2027-03-08T17:00:00.000Z' },
}

const libre = (numero: string, talla: string | null = null): PrendaDelRopero => ({ id: 1, numero, talla, estado: 'DISPONIBLE', hermano: null })

interface Opciones {
  ficha?: FichaDeMesa
  apuntados?: Apuntados
  sinDevolver?: SinDevolver[]
  prendas?: Record<string, PrendaDelRopero[]>
  /** Respuestas de los POST, por el final de la ruta; `'red'` simula que la WiFi se ha caído. */
  respuestas?: Record<string, unknown | 'red'>
  /** Más fichas, por id, para tener a varios en el probador; las demás son `ficha`. */
  fichas?: Record<number, FichaDeMesa>
  /** Las salidas activas: las dos de siempre si no se dice otra cosa; `'error'` simula que no se pueden cargar. */
  salidas?: Salida[] | 'error'
  /** Las listas compartidas al empezar, por zona (el servidor las guarda y las cambian las órdenes). */
  listas?: Partial<Record<'INSCRIPCION' | 'TUNICAS', PersonaEnLista[]>>
  /** Los importes de la cuota de hermano (solo los lee Tesorería); los de siempre si no se dice otra cosa. */
  cuotas?: { mayorDe11: number | null; hasta11: number | null }
}

function servidor(opciones: Opciones = {}) {
  const llamadas: { url: string; metodo: string; cuerpo?: Record<string, unknown> }[] = []
  const ficha = opciones.ficha ?? FICHA
  // Las listas compartidas viven «en el servidor»: lo que se añade o se quita lo ve la lectura siguiente.
  const listas: Record<string, PersonaEnLista[]> = { INSCRIPCION: [...(opciones.listas?.INSCRIPCION ?? [])], TUNICAS: [...(opciones.listas?.TUNICAS ?? [])] }
  const fichaDe = (id: number) => [ficha, ...Object.values(opciones.fichas ?? {})].find((f) => f.id === id) ?? ficha
  vi.stubGlobal('fetch', vi.fn().mockImplementation((entrada: string, init: RequestInit = {}) => {
    const url = String(entrada)
    const metodo = init.method ?? 'GET'
    llamadas.push({ url, metodo, cuerpo: init.body ? JSON.parse(String(init.body)) : undefined })
    const ruta = url.split('?')[0]
    if (esListaDeSalidas(url)) return Promise.resolve(opciones.salidas === 'error' ? json({ error: 'Fallo' }, 500) : json(opciones.salidas ?? salidasDePrueba))
    if (ruta.endsWith('/mesa/lista') && metodo === 'GET') {
      const zona = new URL(url, 'http://x').searchParams.get('zona') ?? ''
      return Promise.resolve(json({ personas: listas[zona] ?? [] }))
    }
    if (metodo === 'POST' && /\/mesa\/lista(\/atender|\/quitar)?$/.test(ruta)) {
      const { zona, hermanoId } = JSON.parse(String(init.body)) as { zona: string; hermanoId: number }
      const yo = { id: 1, nombre: 'Mesa' }
      if (ruta.endsWith('/quitar')) listas[zona] = listas[zona].filter((p) => p.hermanoId !== hermanoId)
      else if (ruta.endsWith('/atender')) listas[zona] = listas[zona].map((p) => (p.hermanoId === hermanoId ? { ...p, atiende: yo } : p))
      else if (!listas[zona].some((p) => p.hermanoId === hermanoId)) {
        const f = fichaDe(hermanoId)
        listas[zona] = [...listas[zona], { hermanoId, nombre: f.nombre, apellidos: f.apellidos, atiende: yo, desde: '2027-03-08T17:00:00.000Z' }]
      }
      return Promise.resolve(json({}))
    }
    for (const [final, respuesta] of Object.entries(opciones.respuestas ?? {})) {
      if (metodo === 'POST' && ruta.endsWith(final)) {
        return respuesta === 'red' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(json(respuesta))
      }
    }
    if (url.includes('/cuotas-de-hermano')) return Promise.resolve(json(opciones.cuotas ?? { mayorDe11: 30, hasta11: 15 }))
    if (url.includes('/mesa/apuntados')) return Promise.resolve(json(opciones.apuntados ?? APUNTADOS))
    if (url.includes('/mesa/sin-devolver')) return Promise.resolve(json(opciones.sinDevolver ?? []))
    if (url.includes('/mesa/esperados')) return Promise.resolve(json([]))
    if (url.includes('/mesa/personas?')) {
      const todas = [ficha, ...Object.values(opciones.fichas ?? {})]
      return Promise.resolve(json(todas.map((f) => ({ id: f.id, nombre: f.nombre, apellidos: f.apellidos, fechaNacimiento: f.fechaNacimiento, numeroHermano: f.numeroHermano, situacion: 'activo', papeleta: null }))))
    }
    if (/\/mesa\/personas\/\d+$/.test(ruta)) return Promise.resolve(json(opciones.fichas?.[Number(ruta.split('/').pop())] ?? ficha))
    if (url.includes('/mesa/prendas')) {
      const q = new URL(url, 'http://x').searchParams.get('q') ?? ''
      return Promise.resolve(json(opciones.prendas?.[q] ?? [libre(q, q.includes('-') ? '140' : null)]))
    }
    return Promise.resolve(json({}))
  }))
  return Object.assign(llamadas, { listas })
}

const post = (llamadas: ReturnType<typeof servidor>, final: string) => llamadas.filter((l) => l.metodo === 'POST' && l.url.split('?')[0].endsWith(final))

/** En el listado no hay buscador del censo: la persona se abre pulsando su fila. */
async function abrirEnElListado(user: ReturnType<typeof userEvent.setup>) {
  const tabla = await screen.findByRole('table', { name: 'Apuntados' })
  await user.click(within(tabla).getByRole('row', { name: /Abel/ }))
}

async function buscar(user: ReturnType<typeof userEvent.setup>, nombre: RegExp) {
  await user.type(await screen.findByRole('textbox', { name: 'Buscar en el censo' }), 'ab')
  // En los resultados: el probador de al lado también puede tenerle.
  const resultados = await screen.findByRole('list', { name: 'Resultados de la búsqueda' })
  await user.click(await within(resultados).findByRole('button', { name: nombre }))
}
const buscarAbel = (user: ReturnType<typeof userEvent.setup>) => buscar(user, /Abel Reyes Díaz/)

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
  it('Secretaría, Tesorería y Albacería ven las cuatro, en el orden del reparto', async () => {
    for (const cargo of ['SECRETARIA', 'TESORERIA', 'ALBACERIA']) {
      como(cargo)
      servidor()
      const { unmount } = renderWithProviders(<MesaProcesionPage />)
      await screen.findByRole('tab', { name: 'Pagos' })
      expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Pagos', 'Túnicas', 'Listado', 'Devolución'])
      expect(screen.queryByRole('tab', { name: 'Apuntar' })).not.toBeInTheDocument()
      expect(screen.queryByRole('tab', { name: 'Tesorería' })).not.toBeInTheDocument()
      unmount()
    }
  })

  it('la zona recordada `apuntar` o `tesoreria` de antes abre Pagos', async () => {
    for (const antigua of ['apuntar', 'tesoreria']) {
      localStorage.setItem('mesa.zona', antigua)
      servidor()
      const { unmount } = renderWithProviders(<MesaProcesionPage />)
      expect(await screen.findByRole('tab', { name: 'Pagos', selected: true })).toBeInTheDocument()
      unmount()
    }
  })

  it('Alt+número cuenta sobre las pestañas que ve el cargo', async () => {
    como('SECRETARIA')
    const user = userEvent.setup()
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    await screen.findByRole('textbox', { name: 'Buscar en el censo' })
    await user.keyboard('{Alt>}2{/Alt}')
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
  })
})

// Quien no está apuntado trae la salida desmarcada: marcarla es lo que lo apunta.
const marcarSalida = async (user: ReturnType<typeof userEvent.setup>) => user.click(await screen.findByRole('checkbox', { name: /^Cobrar Apuntarlo: cuota de salida/ }))

describe('MesaProcesionPage · Pagos: hermano sin apuntar', () => {
  const RESPUESTA = { solicitudId: 99, puesto: null, requisitos: DEBE }
  const sinApuntar = SIN_CUOTA_DEL_ANIO
  const entero = { salidas: [conCuotaDeSalida, salidaRosario] }

  it('sin lateral: ni «Por cobrar», ni «Apuntados aquí hoy»', async () => {
    servidor()
    renderWithProviders(<MesaProcesionPage />)
    await screen.findByRole('textbox', { name: 'Buscar en el censo' })
    expect(screen.queryByRole('region', { name: 'Por cobrar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Apuntados aquí hoy' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Pagos' })).toBeInTheDocument()
  })

  it('muestra su estado y el contacto, y «Apuntar y cobrar» apunta y cobra, en ese orden, y pasa a Túnicas', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ...entero, ficha: sinApuntar, respuestas: { '/mesa/inscribir': RESPUESTA, '/mesa/cobrar': COBRADO_50 } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(llamadas.some((l) => l.url.includes('/mesa/personas?') && l.url.includes('zona=inscripcion'))).toBe(true)

    expect(await screen.findByText(/Sin cuenta en la web · En activo · No está apuntado · En 2026 salió de Nazareno/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Puesto' })).not.toBeInTheDocument()
    await marcarSalida(user)
    await user.click(screen.getByRole('button', { name: /^Apuntar y cobrar 50,00\s€ · pasa a Túnicas$/ }))

    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1)
    // Las órdenes de las listas compartidas (apuntarle en Pagos y pasarlo a Túnicas) van aparte.
    const orden = llamadas.filter((l) => l.metodo === 'POST' && !l.url.includes('/mesa/lista')).map((l) => l.url.split('?')[0].split('/').pop())
    expect(orden).toEqual(['inscribir', 'cobrar'])
    const inscribir = post(llamadas, '/mesa/inscribir')[0].cuerpo
    expect(inscribir).toMatchObject({ hermanoId: 20, salida: 'sabado-de-pasion' })
    expect(inscribir).not.toHaveProperty('puesto')
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({
      hermanoId: 20, reciboIds: [], solicitudes: [{ solicitudId: 99, importe: 20 }], cuotaDelAnio: { year: 2027, importe: 30 }, metodoPago: 'EFECTIVO',
    })
    expect(await screen.findByText(/Abel Reyes: apuntado y cobrado 50,00\s€ en efectivo \(cuota de hermano 2027, cuota de salida · Sábado de Pasión 2027\)\. Pasa a Túnicas\./)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
  })

  it('si el cobro falla tras apuntar, dice que ya está apuntado y el reintento solo cobra, con la misma clave', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ...entero, ficha: sinApuntar, respuestas: { '/mesa/inscribir': RESPUESTA, '/mesa/cobrar': 'red' } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await marcarSalida(user)
    await user.click(await screen.findByRole('button', { name: /^Apuntar y cobrar 50,00\s€ · pasa a Túnicas$/ }))

    expect(await screen.findByText(/Abel Reyes ya está apuntado, pero no se ha podido cobrar/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Cobrar 50,00\s€ · pasa a Túnicas$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(2))
    expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1)
    const [primero, segundo] = post(llamadas, '/mesa/cobrar')
    expect(segundo.cuerpo?.clave).toBe(primero.cuerpo?.clave)
    expect(segundo.cuerpo).toMatchObject({ solicitudes: [{ solicitudId: 99, importe: 20 }] })
  })

  it('el teléfono corregido va a la ficha antes de apuntar, y solo él', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ...entero, ficha: sinApuntar, respuestas: { '/mesa/inscribir': RESPUESTA, '/mesa/cobrar': COBRADO_50 } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await marcarSalida(user)
    const telefono = await screen.findByRole('textbox', { name: 'Teléfono' })
    await user.clear(telefono)
    await user.type(telefono, '600111222')
    await user.click(screen.getByRole('button', { name: /^Apuntar y cobrar .* · pasa a Túnicas$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1))
    const patch = llamadas.find((l) => l.metodo === 'PATCH')
    expect(patch?.url).toContain('/mesa/personas/20')
    expect(patch?.cuerpo).toEqual({ telefono: '600111222' })
  })

  it('el documento sale y se corrige con su tipo, igual que el teléfono', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ...entero, ficha: { ...sinApuntar, dni: 'X1234567L', tipoDocumento: 'NIE' }, respuestas: { '/mesa/inscribir': RESPUESTA, '/mesa/cobrar': COBRADO_50 } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await marcarSalida(user)
    expect(await screen.findByRole('textbox', { name: 'Número' })).toHaveValue('X1234567L')
    await user.click(screen.getByRole('combobox', { name: 'Documento' }))
    await user.click(await screen.findByRole('option', { name: 'DNI' }))
    const numero = screen.getByRole('textbox', { name: 'Número' })
    await user.clear(numero)
    await user.type(numero, '12345678z')
    await user.click(screen.getByRole('button', { name: /^Apuntar y cobrar .* · pasa a Túnicas$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1))
    expect(llamadas.find((l) => l.metodo === 'PATCH')?.cuerpo).toEqual({ tipoDocumento: 'DNI', dni: '12345678z' })
  })

  it('un número que no vale para su tipo se marca y no apunta', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ...entero, ficha: sinApuntar })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await marcarSalida(user)
    await user.type(await screen.findByRole('textbox', { name: 'Número' }), '1234')
    expect(screen.getByRole('textbox', { name: 'Número' })).toBeInvalid()
    expect(screen.getByRole('button', { name: /^Apuntar y cobrar/ })).toBeDisabled()
    expect(llamadas.some((l) => l.metodo === 'PATCH' || l.url.includes('/mesa/inscribir'))).toBe(false)
  })

  it('quien no está en activo: manda a Secretaría y no hay botón de apuntar', async () => {
    const user = userEvent.setup()
    servidor({ ficha: { ...sinApuntar, situacion: 'baja' } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    expect(await screen.findByText(/Para seguir, Secretaría tiene que ponerla en activo/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Apuntar y cobrar/ })).not.toBeInTheDocument()
  })
})

describe('MesaProcesionPage · Pagos: ya apuntada, cobrar', () => {
  it('solo cobra: ni puesto ni observaciones, y dice que ya está apuntada y de dónde viene', async () => {
    const user = userEvent.setup()
    servidor({ ficha: { ...SIN_CUOTA_DEL_ANIO, solicitud: { ...SOLICITUD, pendiente: 20 } }, salidas: [conCuotaDeSalida, salidaRosario] })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText('Ya apuntado')).toBeInTheDocument()
    expect(screen.getByText(/La pidió en su área/)).toHaveTextContent('En 2026 salió de Nazareno')
    expect(screen.getByText(/Lo que paga hoy, en efectivo/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Puesto' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Observaciones' })).not.toBeInTheDocument()
    // Ya está apuntada: ni teléfono que corregir.
    expect(screen.queryByRole('textbox', { name: 'Teléfono' })).not.toBeInTheDocument()
  })

  it('cobra la cuota de hermano del año y la de salida de una vez, en efectivo, y pasa a Túnicas', async () => {
    const user = userEvent.setup()
    const ficha = { ...SIN_CUOTA_DEL_ANIO, solicitud: { ...SOLICITUD, pendiente: 20 }, requisitos: { ...AL_DIA, salidaPagada: false, salidaPendiente: 20, totalPendiente: 20, puedeRecoger: false } }
    const llamadas = servidor({ salidas: [conCuotaDeSalida, salidaRosario], ficha, respuestas: { '/mesa/cobrar': COBRADO_50 } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    // Busca a quien aún no ha recogido, esté apuntado o no.
    expect(llamadas.some((l) => l.url.includes('/mesa/personas?') && l.url.includes('zona=inscripcion'))).toBe(true)

    expect(screen.getByText('Mayor de 11 años: tenía 13 el 1 de enero')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Importe de Cuota de hermano 2027' })).toHaveValue('30,00')
    expect(screen.getByRole('textbox', { name: 'Importe de Cuota de salida · Sábado de Pasión 2027' })).toHaveValue('20,00')
    await user.click(screen.getByRole('button', { name: /^Cobrar 50,00\s€ · pasa a Túnicas$/ }))

    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/inscribir')).toHaveLength(0)
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({
      hermanoId: 20, reciboIds: [], solicitudes: [{ solicitudId: 99, importe: 20 }], cuotaDelAnio: { year: 2027, importe: 30 }, metodoPago: 'EFECTIVO',
    })
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false)
    expect(await screen.findByText(/Abel Reyes: cobrado 50,00\s€ en efectivo \(cuota de hermano 2027, cuota de salida · Sábado de Pasión 2027\)\. Pasa a Túnicas\./)).toBeInTheDocument()
    // Cobrada, pasa a Túnicas.
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
  })

  it('«Cobrar … y listo» cobra lo marcado, no pasa a Túnicas y sale de la lista', async () => {
    const user = userEvent.setup()
    const ficha = { ...SIN_CUOTA_DEL_ANIO, solicitud: { ...SOLICITUD, pendiente: 20 }, requisitos: { ...AL_DIA, salidaPagada: false, salidaPendiente: 20, totalPendiente: 20, puedeRecoger: false } }
    const llamadas = servidor({ salidas: [conCuotaDeSalida, salidaRosario], ficha, respuestas: { '/mesa/cobrar': COBRADO_50 } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText(/«Y listo»: queda cobrado y apuntado/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Cobrar 50,00\s€ y listo$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(await screen.findByText(/Abel Reyes: cobrado 50,00\s€ en efectivo .*No pasa a Túnicas\./)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pagos' })).toHaveAttribute('aria-selected', 'true')
    expect(ordenesDeLista(llamadas).filter((o) => o.startsWith('TUNICAS'))).toEqual([])
    await waitFor(() => expect(llamadas.listas.INSCRIPCION).toHaveLength(0))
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
    await user.click(screen.getByRole('button', { name: /^Cobrar 30,00\s€ · pasa a Túnicas$/ }))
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
    await user.click(screen.getByRole('checkbox', { name: 'Cobrar Cuota de salida · Sábado de Pasión 2027' }))
    // La de 2027 ya emitida (20 €) y la de su edad (15 €).
    await user.click(screen.getByRole('button', { name: /^Cobrar 35,00\s€ · pasa a Túnicas$/ }))

    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({ reciboIds: [30], solicitudes: [], cuotaDelAnio: { year: 2027, importe: 15 } })
    expect(await screen.findByText(/Queda por cobrar: Cuota de salida · Sábado de Pasión 2027\./)).toBeInTheDocument()
  })

  it('con la salida pagada y la cuota del año desmarcada, pasa a Túnicas sin cobrar nada', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({
      ficha: { ...FICHA, solicitud: { ...SOLICITUD, cobrada: true }, requisitos: AL_DIA, cuotaDelAnio: { year: 2027, edad: 27, tramo: 'MAYOR_DE_11', importe: null, emitida: false } },
    })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    await user.click(await screen.findByRole('checkbox', { name: 'Cobrar Cuota de hermano 2027' }))
    await user.click(screen.getByRole('button', { name: 'Pasar a Túnicas' }))

    expect(await screen.findByText(/Sin cobrar hoy: Cuota de hermano 2027\. Pasa a Túnicas\./)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
    expect(post(llamadas, '/mesa/cobrar')).toHaveLength(0)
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
    await user.click(screen.getByRole('button', { name: /^Cobrar 3,00\s€ · pasa a Túnicas$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({ reciboIds: [], solicitudes: [{ solicitudId: 99, importe: 3 }] })
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).not.toHaveProperty('cuotaDelAnio')
    expect(await screen.findByText(/Pasa a Túnicas/)).toBeInTheDocument()
  })

  it('sin marcar la salida solo hay «Cobrar … y listo»: cobra la cuota del año sin apuntar y cierra', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: SIN_CUOTA_DEL_ANIO, respuestas: { '/mesa/cobrar': { cobrados: [], total: 30, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByRole('checkbox', { name: /^Cobrar Apuntarlo: cuota de salida/ })).not.toBeChecked()
    expect(screen.queryByRole('textbox', { name: 'Teléfono' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /pasa a Túnicas/ })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /^Cobrar 30,00\s€ y listo$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({
      hermanoId: 20, reciboIds: [], solicitudes: [], cuotaDelAnio: { year: 2027, importe: 30 }, metodoPago: 'EFECTIVO',
    })
    expect(post(llamadas, '/mesa/inscribir')).toHaveLength(0)
    expect(await screen.findByText(/Abel Reyes: cobrado 30,00\s€ en efectivo \(cuota de hermano 2027\)\. No pasa a Túnicas\./)).toBeInTheDocument()
  })

  it('al marcar la salida salen los dos botones y los campos de contacto; con «y listo» apunta y cobra sin pasar a Túnicas', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ salidas: [conCuotaDeSalida, salidaRosario], ficha: SIN_CUOTA_DEL_ANIO, respuestas: { '/mesa/inscribir': { solicitudId: 99, puesto: null, requisitos: DEBE }, '/mesa/cobrar': COBRADO_50 } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.click(await screen.findByRole('checkbox', { name: /^Cobrar Apuntarlo: cuota de salida/ }))

    expect(screen.getByRole('textbox', { name: 'Teléfono' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Apuntar y cobrar 50,00\s€ · pasa a Túnicas$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Apuntar y cobrar 50,00\s€ y listo$/ }))
    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/inscribir')).toHaveLength(1)
    expect(await screen.findByText(/Abel Reyes: apuntado y cobrado 50,00\s€ en efectivo .*No pasa a Túnicas\./)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pagos' })).toHaveAttribute('aria-selected', 'true')
  })

  it('sin marcar la salida y sin nada que cobrar, el botón dice «Nada que cobrar» y no cobra', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: { ...FICHA, cuotaDelAnio: { year: 2027, edad: 9, tramo: 'HASTA_11', importe: null, emitida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText(/Falta el importe/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nada que cobrar' })).toBeDisabled()
    expect(post(llamadas, '/mesa/cobrar')).toHaveLength(0)
  })

  it('si se cae la red al cobrar, lo dice, no pierde nada y el reintento lleva la misma clave', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ salidas: [conCuotaDeSalida, salidaRosario], ficha: { ...FICHA, solicitud: { ...SOLICITUD, pendiente: 20 } }, respuestas: { '/mesa/cobrar': 'red' } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    const cobrar = await screen.findByRole('button', { name: /^Cobrar 40,00\s€ · pasa a Túnicas$/ })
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


describe('MesaProcesionPage · Pagos: perdonar no es terminar', () => {
  const PERDONADA = { perdonadas: [{ id: 30, concepto: 'Cuota 2027' }], repetida: false }

  it('perdonar con algo suyo pendiente lo deja en la lista y en su ficha, con lo que queda', async () => {
    const user = userEvent.setup()
    // Sin apuntar: aún falta apuntarlo, además de la cuota perdonada.
    const llamadas = servidor({ respuestas: { '/mesa/perdonar': PERDONADA } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await marcarSalida(user)
    await user.click(await screen.findByRole('button', { name: 'Perdonar la cuota' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Perdonar' }))

    expect(await screen.findByText(/cuota perdonada.*Queda por cobrar: .*apuntarlo a la salida\. No pasa a Túnicas\./)).toBeInTheDocument()
    expect(await screen.findByRole('tab', { name: 'Pagos' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('textbox', { name: /buscar/i })).not.toBeInTheDocument()
    expect(ordenesDeLista(llamadas).filter((o) => o.startsWith('INSCRIPCION/quitar'))).toEqual([])
    expect(llamadas.listas.INSCRIPCION.map((p) => p.hermanoId)).toEqual([20])
  })

  it('perdonar lo último que debe lo pasa a Túnicas, como al cobrarlo todo', async () => {
    const user = userEvent.setup()
    const ficha = { ...FICHA, solicitud: { ...SOLICITUD, cobrada: true }, requisitos: DEBE }
    const llamadas = servidor({ ficha, respuestas: { '/mesa/perdonar': PERDONADA } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.click(await screen.findByRole('button', { name: 'Perdonar la cuota' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Perdonar' }))

    expect(await screen.findByText(/cuota perdonada.*Pasa a Túnicas\./)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(ordenesDeLista(llamadas)).toContain('INSCRIPCION/quitar/20'))
    expect(ordenesDeLista(llamadas)).toContain('TUNICAS/anadir/20')
  })
})


describe('MesaProcesionPage · Pagos: no es hermano', () => {
  it('«No es hermano: dar de alta» da de alta, apunta y cobra la cuota por su edad y la de salida, y pasa a Túnicas', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({
      salidas: [conCuotaDeSalida, salidaRosario],
      respuestas: {
        '/mesa/personas': { id: 7, numeroHermano: null, nombre: 'Lucía', apellidos: 'Vega', solicitud: { solicitudId: 55 } },
        '/mesa/cobrar': COBRADO_50,
      },
    })
    renderWithProviders(<MesaProcesionPage />)
    await user.click(await screen.findByRole('button', { name: 'No es hermano: dar de alta' }))
    expect(screen.getByRole('heading', { name: 'Dar de alta e inscribir' })).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: /^Nombre/ }), 'Lucía')
    await user.type(screen.getByRole('textbox', { name: /^Primer apellido/ }), 'Vega')
    fireEvent.change(screen.getByLabelText(/^Nacimiento/), { target: { value: '1990-03-01' } })
    await user.type(screen.getByRole('textbox', { name: /^Número/ }), '12345678z')
    await user.type(screen.getByRole('textbox', { name: /^Teléfono/ }), '600111222')
    await user.type(screen.getByRole('textbox', { name: /^Correo/ }), 'lucia@ejemplo.invalido')
    // La cuota de hermano por su edad el 1 de enero y la de la salida, y el total.
    expect(await screen.findByText('Mayor de 11 años: tenía 36 el 1 de enero')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Dar de alta, apuntar y cobrar 50,00\s€$/ }))

    await waitFor(() => expect(post(llamadas, '/mesa/cobrar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/personas')[0].cuerpo).toMatchObject({ salida: 'sabado-de-pasion' })
    expect(post(llamadas, '/mesa/cobrar')[0].cuerpo).toMatchObject({
      hermanoId: 7, solicitudes: [{ solicitudId: 55, importe: 20 }], cuotaDelAnio: { year: 2027, importe: 30 }, metodoPago: 'EFECTIVO',
    })
    expect(await screen.findByText(/Lucía Vega, dado de alta \(sin número: lo pone Secretaría\), apuntado y cobrado \(50,00\s€\)\. Pasa a Túnicas\./)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('MesaProcesionPage · el censo en la mesa', () => {
  it('Secretaría, Tesorería y Albacería dan de alta y buscan a trozos desde Pagos', async () => {
    for (const cargo of ['SECRETARIA', 'TESORERIA', 'ALBACERIA']) {
      como(cargo)
      servidor()
      const { unmount } = renderWithProviders(<MesaProcesionPage />)
      expect(await screen.findByRole('button', { name: 'No es hermano: dar de alta' })).toBeInTheDocument()
      expect(screen.queryByText(/El DNI, el teléfono o el correo, enteros/)).not.toBeInTheDocument()
      unmount()
    }
  })
})

describe('MesaProcesionPage · Túnicas', () => {
  beforeEach(() => localStorage.setItem('mesa.zona', 'tunicas'))
  const apuntado = { ...FICHA, solicitud: SOLICITUD, requisitos: AL_DIA }

  it('propone la ropa del año pasado y la da, con el puesto confirmado', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: apuntado, respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)

    await buscarAbel(user)

    expect(await screen.findByRole('combobox', { name: 'Puesto' })).toHaveTextContent('Nazareno')
    expect(screen.getByText(/En 2026: Nazareno · túnica 140-107 · capirote 150/)).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'N.º de túnica' })).toHaveValue('140-107')
    expect(await screen.findByText('Libre en el ropero · talla 140')).toBeInTheDocument()
    // El cíngulo va con la túnica del ropero, y se ve cuántos quedan.
    expect(screen.getByRole('combobox', { name: 'Cíngulo' })).toHaveTextContent('Se lo lleva')
    expect(screen.getByText('Quedan 7 en el ropero')).toBeInTheDocument()
    expect(screen.getByText('Al dar la ropa, su ficha queda con túnica 140-107 y capirote 150.')).toBeInTheDocument()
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

  it('la ficha apunta sola lo que se da: no hay campos de la ficha ni se mandan sus números', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({
      ficha: { ...apuntado, numeroTunica: 'M-23' },
      respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', repetida: false } },
    })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText(/Al dar la ropa, su ficha queda con túnica 140-107 y capirote 150\./)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Túnica de la ficha' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dar la ropa' }))

    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    const cuerpo = post(llamadas, '/mesa/entregar')[0].cuerpo as Record<string, unknown>
    expect(cuerpo).not.toHaveProperty('numeroTunica')
    expect(cuerpo).not.toHaveProperty('numeroTocado')
  })

  it('una túnica propia no apunta nada en la ficha, y la fila del tocado de un puesto sin él se abre a mano', async () => {
    const user = userEvent.setup()
    servidor({ ficha: apuntado })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    await user.click(await screen.findByRole('combobox', { name: 'Túnica' }))
    await user.click(await screen.findByRole('option', { name: 'Propia' }))
    expect(screen.queryByRole('combobox', { name: 'N.º de túnica' })).not.toBeInTheDocument()
    expect(screen.getByText(/Al dar la ropa, su ficha queda con capirote 150\./)).toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: 'Puesto' }))
    await user.click(await screen.findByRole('option', { name: 'Trono' }))
    expect(screen.queryByRole('combobox', { name: 'Capirote o faraona' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '+ Capirote o faraona' }))
    expect(screen.getByRole('combobox', { name: 'Capirote o faraona' })).toBeInTheDocument()
  })

  it('quien ya ocupa el puesto con cupo no cuenta dos veces: lo ve en su cupo, sin aviso', async () => {
    const user = userEvent.setup()
    servidor({ salidas: [conCupos, salidaRosario], apuntados: conNazareno, ficha: { ...apuntado, solicitud: { ...SOLICITUD, puesto: 'Nazareno' } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText('Cupo: 1 de 1')).toBeInTheDocument()
    expect(screen.queryByText(/Cupo lleno/)).not.toBeInTheDocument()
  })

  it('el puesto se elige de la lista; la talla al hombro solo en trono, y trono no lleva capirote ni faraona', async () => {
    const user = userEvent.setup()
    servidor({ ficha: apuntado })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    // Nazareno: capirote sí, hombro no.
    const puesto = await screen.findByRole('combobox', { name: 'Puesto' })
    expect(screen.getByRole('combobox', { name: 'Capirote o faraona' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Talla (hombro)' })).not.toBeInTheDocument()

    await user.click(puesto)
    await user.click(await screen.findByRole('option', { name: 'Trono' }))
    expect(screen.getByRole('textbox', { name: 'Talla (hombro)' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Capirote o faraona' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'N.º de capirote' })).not.toBeInTheDocument()
    // Y sin túnica ni cíngulo marcados aparte: el puesto manda al elegirlo.
  })

  it('sin cíngulos en el ropero se le debe; con túnica propia lleva el suyo', async () => {
    const user = userEvent.setup()
    const sinCingulos = { ...apuntado, cingulos: { total: 10, prestados: 10, enElRopero: 0, debidos: 2 } }
    const llamadas = servidor({ ficha: sinCingulos, respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', cingulo: 'DEBIDO', repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    const cingulo = await screen.findByRole('combobox', { name: 'Cíngulo' })
    expect(cingulo).toHaveTextContent('Se le debe')
    expect(screen.getByText(/No quedan cíngulos en el ropero/)).toBeInTheDocument()
    await user.click(cingulo)
    expect(await screen.findByRole('option', { name: 'Se lo lleva' })).toHaveAttribute('aria-disabled', 'true')
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('combobox', { name: 'Túnica' }))
    await user.click(await screen.findByRole('option', { name: 'Propia' }))
    expect(screen.getByRole('combobox', { name: 'Cíngulo' })).toHaveTextContent('Propio')
    await user.click(screen.getByRole('combobox', { name: 'Túnica' }))
    await user.click(await screen.findByRole('option', { name: 'Del ropero' }))
    expect(screen.getByRole('combobox', { name: 'Cíngulo' })).toHaveTextContent('Se le debe')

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

  it('sin pagar no sale la túnica: lo dice y no ofrece volver a Pagos', async () => {
    const user = userEvent.setup()
    servidor({ ficha: { ...apuntado, requisitos: DEBE } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)

    expect(await screen.findByText('La túnica no sale todavía.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dar la ropa' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Pagos/ })).not.toBeInTheDocument()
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
    expect(screen.queryByRole('combobox', { name: 'N.º de túnica' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar el puesto' }))
    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    expect(post(llamadas, '/mesa/entregar')[0].cuerpo).not.toHaveProperty('origenTunica')
    expect(llamadas.some((l) => l.url.includes('/mesa/personas/20?salida=rosario-vespertino'))).toBe(true)
  })
})

describe('MesaProcesionPage · En el probador', () => {
  beforeEach(() => localStorage.setItem('mesa.zona', 'tunicas'))
  const abel = { ...FICHA, solicitud: SOLICITUD, requisitos: AL_DIA }
  // Con la misma túnica propuesta que Abel: dos que se prueban la misma.
  const maria: FichaDeMesa = { ...abel, id: 21, nombre: 'María', primerApellido: 'Luna', segundoApellido: 'Gil', apellidos: 'Luna Gil', numeroHermano: 58, solicitud: { ...SOLICITUD, id: 100 } }
  const probador = () => screen.findByRole('region', { name: 'En el probador' })
  const tunica = () => screen.findByRole('combobox', { name: 'N.º de túnica' })

  it('quien se abre entra; al añadir a otro, el primero sigue con lo escrito y con el punto de sin guardar', async () => {
    const user = userEvent.setup()
    servidor({ ficha: abel, fichas: { 21: maria } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.clear(await tunica())
    await user.type(await tunica(), '150-01')

    await user.click(within(await probador()).getByRole('button', { name: 'Añadir' }))
    await buscar(user, /María Luna Gil/)
    expect(await screen.findByRole('heading', { name: /María Luna Gil/ })).toBeInTheDocument()
    const lista = await probador()
    expect(within(lista).getByRole('button', { name: /^Abel Reyes Díaz/ })).toHaveTextContent('(sin guardar)')
    expect(within(lista).getByRole('button', { name: /^María Luna Gil/ })).not.toHaveTextContent('(sin guardar)')
    expect(within(lista).getByRole('button', { name: /^María Luna Gil/ })).toHaveAttribute('aria-current', 'true')

    await user.click(within(lista).getByRole('button', { name: /^Abel Reyes Díaz/ }))
    await waitFor(async () => expect(await tunica()).toHaveValue('150-01'))
  })

  it('avisa si la túnica ya se le ha puesto a otro del probador, sin bloquear, y lo abre', async () => {
    const user = userEvent.setup()
    servidor({ ficha: abel, fichas: { 21: maria } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await tunica()
    fireEvent.keyDown(window, { key: 'F2' })
    await buscar(user, /María Luna Gil/)

    expect(await screen.findByText(/Túnica 140-107 y capirote 150: también se le han puesto a Abel Reyes Díaz/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Dar la ropa' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Abrir a Abel Reyes Díaz' }))
    expect(await screen.findByRole('heading', { name: /Abel Reyes Díaz/ })).toBeInTheDocument()
  })

  it('al dar la ropa sale del probador y se abre el siguiente; el probador sigue tras recargar', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: abel, fichas: { 21: maria }, respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', repetida: false } } })
    const { unmount } = renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await tunica()
    fireEvent.keyDown(window, { key: 'F2' })
    await buscar(user, /María Luna Gil/)
    await screen.findByRole('heading', { name: /María Luna Gil/ })

    await user.click(screen.getByRole('button', { name: 'Dar la ropa' }))
    await waitFor(() => expect(post(llamadas, '/mesa/entregar')).toHaveLength(1))
    expect(await screen.findByText(/Nazareno, túnica 140-107\. Recogida/)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: /Abel Reyes Díaz/ })).toBeInTheDocument()
    expect(within(await probador()).queryByRole('button', { name: /^María/ })).not.toBeInTheDocument()

    unmount()
    renderWithProviders(<MesaProcesionPage />)
    expect(await within(await probador()).findByRole('button', { name: /^Abel Reyes Díaz/ })).toBeInTheDocument()
  })

  it('la × pregunta si tiene cambios sin dar; sin cambios, lo quita sin más', async () => {
    const user = userEvent.setup()
    servidor({ ficha: abel, fichas: { 21: maria } })
    renderWithProviders(<MesaProcesionPage />)
    await buscarAbel(user)
    await user.clear(await tunica())
    await user.type(await tunica(), '150-01')
    fireEvent.keyDown(window, { key: 'F2' })
    await buscar(user, /María Luna Gil/)
    await screen.findByRole('heading', { name: /María Luna Gil/ })

    await user.click(screen.getByRole('button', { name: 'Quitar a Abel Reyes Díaz del probador' }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByText(/se pierde/)).toBeInTheDocument()
    await user.click(within(dialogo).getByRole('button', { name: 'Quitar' }))
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'En el probador' })).queryByRole('button', { name: /^Abel/ })).not.toBeInTheDocument())

    // María, la abierta y sin tocar: fuera sin preguntar, y se vuelve a buscar.
    await user.click(screen.getByRole('button', { name: 'Quitar a María Luna Gil del probador' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('textbox', { name: 'Buscar en el censo' })).toBeInTheDocument()
  })
})

/** Las órdenes de las listas compartidas, como `zona/accion/hermano`. */
const ordenesDeLista = (llamadas: ReturnType<typeof servidor>) => llamadas
  .filter((l) => l.metodo === 'POST' && /\/mesa\/lista/.test(l.url))
  .map((l) => `${l.cuerpo?.zona}/${l.url.split('?')[0].split('/').pop() === 'lista' ? 'anadir' : l.url.split('/').pop()}/${l.cuerpo?.hermanoId}`)

describe('MesaProcesionPage · listas compartidas', () => {
  const abel = { ...FICHA, solicitud: SOLICITUD, requisitos: AL_DIA }
  const enLista = (hermanoId: number, nombre: string, apellidos: string, atiende: PersonaEnLista['atiende'] = null): PersonaEnLista => (
    { hermanoId, nombre, apellidos, atiende, desde: '2027-03-08T16:00:00.000Z' }
  )

  describe('Túnicas', () => {
    beforeEach(() => localStorage.setItem('mesa.zona', 'tunicas'))

    it('«En el probador» sale de la lista del servidor, pidiéndola de la salida y la zona', async () => {
      const llamadas = servidor({ ficha: abel, listas: { TUNICAS: [enLista(21, 'María', 'Luna Gil')] } })
      renderWithProviders(<MesaProcesionPage />)
      const lista = await screen.findByRole('region', { name: 'En el probador' })
      expect(await within(lista).findByRole('button', { name: /^María Luna Gil/ })).toBeInTheDocument()
      expect(llamadas.some((l) => l.metodo === 'GET' && l.url.includes('/mesa/lista?salidaId=1&zona=TUNICAS'))).toBe(true)
    })

    it('abrir a alguien lo añade a la lista; ya atendido por uno mismo, no repite la orden', async () => {
      const user = userEvent.setup()
      const llamadas = servidor({ ficha: abel })
      renderWithProviders(<MesaProcesionPage />)
      await buscarAbel(user)
      await screen.findByRole('combobox', { name: 'N.º de túnica' })
      await waitFor(() => expect(ordenesDeLista(llamadas)).toEqual(['TUNICAS/anadir/20']))
      expect(llamadas.find((l) => l.metodo === 'POST' && l.url.endsWith('/mesa/lista'))?.cuerpo).toEqual({ salidaId: 1, zona: 'TUNICAS', hermanoId: 20 })
      expect(await within(await screen.findByRole('region', { name: 'En el probador' })).findByRole('button', { name: /^Abel Reyes Díaz/ })).toBeInTheDocument()
    })

    it('si lo atiende otro usuario lo dice, y al abrirlo pasa a atenderlo quien lo abre', async () => {
      const user = userEvent.setup()
      const llamadas = servidor({ ficha: abel, listas: { TUNICAS: [enLista(20, 'Abel', 'Reyes Díaz', { id: 7, nombre: 'Lola' })] } })
      renderWithProviders(<MesaProcesionPage />)
      const lista = await screen.findByRole('region', { name: 'En el probador' })
      expect(await within(lista).findByText('Atiende: Lola')).toBeInTheDocument()

      await user.click(within(lista).getByRole('button', { name: /^Abel Reyes Díaz/ }))
      await screen.findByRole('combobox', { name: 'N.º de túnica' })
      await waitFor(() => expect(ordenesDeLista(llamadas)).toEqual(['TUNICAS/atender/20']))
      await waitFor(() => expect(within(lista).queryByText(/Atiende:/)).not.toBeInTheDocument())
    })

    it('quien lo atiende uno mismo no lleva «Atiende:»', async () => {
      servidor({ ficha: abel, listas: { TUNICAS: [enLista(20, 'Abel', 'Reyes Díaz', { id: 1, nombre: 'Mesa' })] } })
      renderWithProviders(<MesaProcesionPage />)
      const lista = await screen.findByRole('region', { name: 'En el probador' })
      await within(lista).findByRole('button', { name: /^Abel Reyes Díaz/ })
      expect(within(lista).queryByText(/Atiende:/)).not.toBeInTheDocument()
    })

    it('la × y «Dar la ropa» lo quitan de la lista del servidor', async () => {
      const user = userEvent.setup()
      const maria: FichaDeMesa = { ...abel, id: 21, nombre: 'María', primerApellido: 'Luna', segundoApellido: 'Gil', apellidos: 'Luna Gil', solicitud: { ...SOLICITUD, id: 100 } }
      const llamadas = servidor({
        ficha: abel, fichas: { 21: maria },
        listas: { TUNICAS: [enLista(21, 'María', 'Luna Gil', { id: 1, nombre: 'Mesa' })] },
        respuestas: { '/mesa/entregar': { papeletaId: 99, puesto: 'Nazareno', numTunicaAsignada: '140-107', repetida: false } },
      })
      renderWithProviders(<MesaProcesionPage />)
      await buscarAbel(user)
      await screen.findByRole('combobox', { name: 'N.º de túnica' })

      await user.click(await screen.findByRole('button', { name: 'Quitar a María Luna Gil del probador' }))
      await waitFor(() => expect(ordenesDeLista(llamadas)).toContain('TUNICAS/quitar/21'))

      await user.click(screen.getByRole('button', { name: 'Dar la ropa' }))
      await waitFor(() => expect(ordenesDeLista(llamadas)).toContain('TUNICAS/quitar/20'))
      expect(llamadas.some((l) => l.metodo === 'POST' && l.url.includes('/mesa/entregar'))).toBe(true)
    })

    it('los borradores se quedan en este aparato, por salida, y no van al servidor', async () => {
      const user = userEvent.setup()
      const llamadas = servidor({ ficha: abel })
      renderWithProviders(<MesaProcesionPage />)
      await buscarAbel(user)
      await user.clear(await screen.findByRole('combobox', { name: 'N.º de túnica' }))
      await user.type(screen.getByRole('combobox', { name: 'N.º de túnica' }), '150-01')

      await waitFor(() => expect(JSON.parse(localStorage.getItem('mesa.borradores.sabado-de-pasion') ?? '{}')['20']?.datos.tunica).toBe('150-01'))
      expect(JSON.parse(localStorage.getItem('mesa.borradores.sabado-de-pasion')!)['20'].sucio).toBe(true)
      expect(llamadas.every((l) => !JSON.stringify(l.cuerpo ?? {}).includes('150-01'))).toBe(true)
      expect(within(await screen.findByRole('region', { name: 'En el probador' })).getByRole('button', { name: /^Abel Reyes Díaz/ })).toHaveTextContent('(sin guardar)')
    })

    it('un aviso del canal en vivo vuelve a leer la lista: lo que añade otro puesto aparece sin recargar', async () => {
      const canal = instalarEventSourceFalso()
      const llamadas = servidor({ ficha: abel })
      renderWithProviders(<CanalCmsProvider><MesaProcesionPage /></CanalCmsProvider>)
      const lista = await screen.findByRole('region', { name: 'En el probador' })
      expect(within(lista).queryByRole('button', { name: /^Lucía/ })).not.toBeInTheDocument()

      // Otro puesto añade a Lucía: el servidor ya la tiene y avisa.
      const lecturas = () => llamadas.filter((l) => l.url.includes('/mesa/lista?') && l.url.includes('TUNICAS')).length
      const antes = lecturas()
      llamadas.listas.TUNICAS.push(enLista(30, 'Lucía', 'Vega', { id: 7, nombre: 'Lola' }))
      act(() => canal.abiertos()[0].emitir({ tema: 'mesa', que: 'lista', zona: 'TUNICAS', salidaId: 1 }))
      expect(await within(lista).findByRole('button', { name: /^Lucía Vega/ })).toBeInTheDocument()
      expect(lecturas()).toBeGreaterThan(antes)
      expect(within(lista).getByText('Atiende: Lola')).toBeInTheDocument()
    })

    it('sin conexión con el canal, la mesa lo avisa; al volver, deja de avisar', async () => {
      const canal = instalarEventSourceFalso()
      servidor({ ficha: abel })
      renderWithProviders(<CanalCmsProvider><MesaProcesionPage /></CanalCmsProvider>)
      await screen.findByRole('region', { name: 'En el probador' })
      act(() => canal.abiertos()[0].caer())
      expect(await screen.findByText(/Sin conexión con el servidor/)).toBeInTheDocument()
      act(() => canal.abiertos()[0].abrir())
      await waitFor(() => expect(screen.queryByText(/Sin conexión con el servidor/)).not.toBeInTheDocument())
    })
  })

  describe('Pagos', () => {
    const sinApuntar = { ...FICHA, requisitos: AL_DIA, cuotaDelAnio: { year: 2027, edad: 13, tramo: 'MAYOR_DE_11' as const, importe: 30, emitida: false } }
    const entero = { salidas: [{ ...salidaPasion, importeCuota: 20 }, salidaRosario] }
    const COBRADO = { cobrados: [], total: 50, repetida: false }

    it('lleva «En Pagos» a la derecha, vacía al principio', async () => {
      const llamadas = servidor()
      renderWithProviders(<MesaProcesionPage />)
      const lista = await screen.findByRole('region', { name: 'En Pagos' })
      expect(within(lista).getByText(/Nadie todavía/)).toBeInTheDocument()
      expect(within(lista).getByRole('button', { name: 'Añadir' })).toBeInTheDocument()
      expect(llamadas.some((l) => l.url.includes('/mesa/lista?salidaId=1&zona=INSCRIPCION'))).toBe(true)
    })

    it('quien se busca entra en la lista y se queda hasta que se acaba con él', async () => {
      const user = userEvent.setup()
      const llamadas = servidor({ ...entero, ficha: sinApuntar })
      renderWithProviders(<MesaProcesionPage />)
      await buscarAbel(user)
      await screen.findByText(/No está apuntado/)
      await waitFor(() => expect(ordenesDeLista(llamadas)).toEqual(['INSCRIPCION/anadir/20']))
      const lista = screen.getByRole('region', { name: 'En Pagos' })
      expect(await within(lista).findByRole('button', { name: /^Abel Reyes Díaz/ })).toHaveAttribute('aria-current', 'true')
    })

    it('al cobrarlo todo sale de Pagos y entra en Túnicas, que se abre con él', async () => {
      const user = userEvent.setup()
      const llamadas = servidor({ ...entero, ficha: sinApuntar, respuestas: { '/mesa/inscribir': { solicitudId: 99, puesto: null, requisitos: AL_DIA }, '/mesa/cobrar': COBRADO } })
      renderWithProviders(<MesaProcesionPage />)
      await buscarAbel(user)
      await user.click(await screen.findByRole('checkbox', { name: /^Cobrar Apuntarlo: cuota de salida/ }))
      await user.click(await screen.findByRole('button', { name: /^Apuntar y cobrar 50,00\s€ · pasa a Túnicas$/ }))

      expect(await screen.findByText(/Pasa a Túnicas\./)).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: 'Túnicas' })).toHaveAttribute('aria-selected', 'true')
      await waitFor(() => expect(ordenesDeLista(llamadas)).toContain('INSCRIPCION/quitar/20'))
      expect(ordenesDeLista(llamadas)).toContain('TUNICAS/anadir/20')
      expect(llamadas.listas.INSCRIPCION).toHaveLength(0)
      expect(llamadas.listas.TUNICAS.map((p) => p.hermanoId)).toEqual([20])
    })

    it('«Cobrar … y listo» sin apuntar lo saca de la lista y no lo mete en Túnicas', async () => {
      const user = userEvent.setup()
      const llamadas = servidor({ ficha: sinApuntar, respuestas: { '/mesa/cobrar': { cobrados: [], total: 30, repetida: false } } })
      renderWithProviders(<MesaProcesionPage />)
      await buscarAbel(user)
      await user.click(await screen.findByRole('button', { name: /^Cobrar 30,00\s€ y listo$/ }))

      expect(await screen.findByText(/No pasa a Túnicas\./)).toBeInTheDocument()
      await waitFor(() => expect(llamadas.listas.INSCRIPCION).toHaveLength(0))
      expect(ordenesDeLista(llamadas).filter((o) => o.startsWith('TUNICAS'))).toEqual([])
    })

    it('la × lo quita de la lista, pregunta nada si no hay borrador y vuelve a buscar', async () => {
      const user = userEvent.setup()
      const llamadas = servidor({ ficha: sinApuntar, listas: { INSCRIPCION: [enLista(20, 'Abel', 'Reyes Díaz', { id: 1, nombre: 'Mesa' })] } })
      renderWithProviders(<MesaProcesionPage />)
      const lista = await screen.findByRole('region', { name: 'En Pagos' })
      await user.click(await within(lista).findByRole('button', { name: 'Quitar a Abel Reyes Díaz de Pagos' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await waitFor(() => expect(ordenesDeLista(llamadas)).toEqual(['INSCRIPCION/quitar/20']))
      await waitFor(() => expect(within(lista).queryByRole('button', { name: /^Abel/ })).not.toBeInTheDocument())
    })

    it('«Atiende: nombre» también en Pagos', async () => {
      servidor({ listas: { INSCRIPCION: [enLista(20, 'Abel', 'Reyes Díaz', { id: 7, nombre: 'Lola' })] } })
      renderWithProviders(<MesaProcesionPage />)
      expect(await within(await screen.findByRole('region', { name: 'En Pagos' })).findByText('Atiende: Lola')).toBeInTheDocument()
    })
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

    const tunica = screen.getByRole('combobox', { name: 'N.º de túnica' })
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
    await user.keyboard('{Alt>}2{/Alt}')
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

  it('la lista dice quién no ha devuelto y qué; lo devuelve todo, lo roto a arreglando', async () => {
    const user = userEvent.setup()
    const llamadas = servidor({ ficha: conRopa, sinDevolver: lista, respuestas: { '/mesa/devolver': { prendas: [], cingulos: 1, repetida: false } } })
    renderWithProviders(<MesaProcesionPage />)

    const pendientes = await screen.findByRole('region', { name: 'Sin devolver' })
    expect(await within(pendientes).findByText(/túnica 140-107, capirote 150 y cíngulo/)).toBeInTheDocument()
    await user.click(within(pendientes).getByRole('button', { name: /Abel Reyes Díaz/ }))

    await user.click(screen.getAllByLabelText('Rota: arreglando')[1])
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
    expect(await screen.findByRole('tab', { name: 'Pagos', selected: true })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Devolución' })).not.toBeInTheDocument()
  })
})

describe('MesaProcesionPage · Salidas', () => {
  it('con una sola salida sin ropa no hay selector, ni zonas de ropa', async () => {
    localStorage.setItem('mesa.zona', 'inscripcion')
    servidor({ salidas: [salidaRosario], apuntados: { ...APUNTADOS, salida: 'rosario-vespertino' } })
    renderWithProviders(<MesaProcesionPage />)
    expect(await screen.findByRole('tab', { name: 'Pagos' })).toBeInTheDocument()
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
