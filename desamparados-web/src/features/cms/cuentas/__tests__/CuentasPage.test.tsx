import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import CuentasPage from '../CuentasPage'
import { dia } from '../../contabilidad/filtros'
import type { ResumenDeCuentas } from '../../../../lib/api/cuentas'

afterEach(() => { vi.unstubAllGlobals() })

// «Hoy» se calcula con el reloj: con la fecha escrita a mano, la prueba caducaba al día siguiente.
const HOY = dia(new Date())
const limpio = (texto: string | null) => (texto ?? '').replace(/\u00a0/g, ' ')

const RESUMEN: ResumenDeCuentas = {
  anio: 2026,
  saldos: { total: '1250.00', caja: '300.00', banco: '950.00' },
  delAnio: { entrado: '4200.00', salido: '2950.00' },
  deben: {
    hermanos: 4, importe: '210.00',
    primeros: [
      { hermanoId: 1, nombre: 'Ana Pérez', que: 'Cuotas de 2024 y 2025', importe: '72.00' },
      { hermanoId: 2, nombre: 'Luis Gil', que: 'Cuota de 2025', importe: '36.00' },
    ],
  },
  movimientos: [
    { clave: 'apunte-12', id: 12, clase: 'apunte', tipo: 'GASTO', fecha: HOY, concepto: 'Flores y exorno', detalle: 'Flores y exorno', hermano: null, donde: 'CAJA', importe: '85.00', deshacer: 'apunte' },
    { clave: 'apunte-11', id: 11, clase: 'apunte', tipo: 'INGRESO', fecha: HOY, concepto: 'Cuota de hermano 2027', detalle: 'María López Ruiz · cobro de recibo', hermano: 'María López Ruiz', donde: 'CAJA', importe: '30.00', deshacer: 'cobro' },
    { clave: 'traspaso-3', id: 3, clase: 'traspaso', tipo: 'TRASPASO', fecha: '2026-12-16', concepto: 'Efectivo llevado al banco', detalle: '', hermano: null, donde: 'CAJA_A_BANCO', importe: '200.00', deshacer: null },
  ],
}
const CATEGORIAS = [
  { id: 6, nombre: 'Flores y exorno', tipo: 'GASTO', activa: true },
  { id: 7, nombre: 'Cera', tipo: 'GASTO', activa: true },
]

function servir(resumen: ResumenDeCuentas | 'error' = RESUMEN) {
  const simulado = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const ruta = String(url)
    const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } }))
    if (ruta.includes('/cuentas/resumen')) return resumen === 'error' ? json({ error: 'La base no responde.' }, 500) : json(resumen)
    if (ruta.includes('/transacciones/categorias')) return json(CATEGORIAS)
    if (init?.method === 'POST' && ruta.endsWith('/transacciones')) return json({ message: 'ok', data: { id: 99 } }, 201)
    if (init?.method === 'POST' && ruta.includes('/deshacer')) return json({ id: 11, deshecho: 'cobro' })
    return json({})
  })
  vi.stubGlobal('fetch', simulado)
  return simulado
}

const escrituras = (simulado: ReturnType<typeof servir>) => simulado.mock.calls
  .filter(([, init]) => init?.method && init.method !== 'GET')
  .map(([url, init]) => ({ url: String(url), metodo: String((init as RequestInit).method), cuerpo: (init as RequestInit).body ? JSON.parse(String((init as RequestInit).body)) : null }))

describe('CuentasPage', () => {
  it('pinta el título, las tres cifras, quién debe y lo que va de año', async () => {
    servir()
    renderWithProviders(<CuentasPage />)
    const total = await screen.findByRole('region', { name: 'Tenemos en total' })
    expect(screen.getByRole('heading', { name: 'Cuentas de 2026' })).toBeInTheDocument()
    expect(limpio(total.textContent)).toContain('1.250,00 €')
    expect(limpio(screen.getByRole('region', { name: 'En la caja (efectivo)' }).textContent)).toContain('300,00 €')
    expect(limpio(screen.getByRole('region', { name: 'En el banco' }).textContent)).toContain('950,00 €')
    expect(screen.getByRole('link', { name: 'Para el asesor: partida doble, Modelo 182' })).toHaveAttribute('href', '/cms/contabilidad')

    const debe = screen.getByRole('region', { name: 'Quién debe' })
    expect(limpio(debe.textContent)).toContain('4 hermanos · 210,00 €')
    expect(within(debe).getByText('Ana Pérez')).toBeInTheDocument()
    expect(within(debe).getByRole('link', { name: 'Ver los 4' })).toHaveAttribute('href', '/cms/tesoreria?vista=impagos')

    const anio = screen.getByRole('region', { name: 'En lo que va de año' })
    expect(limpio(anio.textContent)).toContain('Diferencia1.250,00 €')
  })

  it('«Deshacer» solo sale en lo que se puede, con el día y el signo de cada fila', async () => {
    servir()
    renderWithProviders(<CuentasPage />)
    const lista = await screen.findByRole('region', { name: 'Últimos movimientos' })
    const botones = within(lista).getAllByRole('button', { name: /^Deshacer/ })
    expect(botones.map((b) => b.getAttribute('aria-label'))).toEqual(['Deshacer: Flores y exorno', 'Deshacer: Cuota de hermano 2027'])
    expect(within(lista).getAllByText('Hoy')).toHaveLength(2)
    expect(within(lista).getByText('16 dic')).toBeInTheDocument()
    expect(limpio(lista.textContent)).toContain('−85,00 €')
    expect(limpio(lista.textContent)).toContain('+30,00 €')
    expect(within(lista).getByText('Caja → Banco')).toBeInTheDocument()
    expect(within(lista).getByRole('link', { name: 'Ver todos' })).toHaveAttribute('href', '/cms/contabilidad')
  })

  it('deshacer un cobro pide confirmar, dice qué pasa y llama a la API', async () => {
    const simulado = servir()
    const usuario = userEvent.setup()
    renderWithProviders(<CuentasPage />)
    await usuario.click(await screen.findByRole('button', { name: 'Deshacer: Cuota de hermano 2027' }))
    const dialogo = await screen.findByRole('dialog', { name: '¿Deshacer este cobro?' })
    expect(limpio(dialogo.textContent)).toContain('Cuota de hermano 2027 de María López Ruiz, 30,00 € en la caja.')
    expect(dialogo.textContent).toContain('la cuota vuelve a quedar por cobrar')
    expect(escrituras(simulado)).toEqual([])
    await usuario.click(within(dialogo).getByRole('button', { name: 'Deshacer el cobro' }))
    await waitFor(() => expect(escrituras(simulado)).toEqual([{ url: expect.stringContaining('/cuentas/apuntes/11/deshacer'), metodo: 'POST', cuerpo: null }]))
    expect(await screen.findByText('Deshecho.')).toBeInTheDocument()
  })

  it('la frase del botón de apuntar cambia con el importe y con caja o banco, y guarda efectivo o transferencia', async () => {
    const simulado = servir()
    const usuario = userEvent.setup()
    renderWithProviders(<CuentasPage />)
    await usuario.click(await screen.findByRole('button', { name: 'Apuntar un gasto' }))
    const ventana = await screen.findByRole('dialog', { name: 'Apuntar un gasto' })
    expect(within(ventana).getByRole('button', { name: 'Apuntar el gasto' })).toBeDisabled()

    await usuario.type(within(ventana).getByLabelText('¿Cuánto?'), '85')
    await usuario.click(await within(ventana).findByRole('button', { name: 'Flores y exorno' }))
    // Con el importe puesto, cada sitio dice cuánto quedaría.
    const caja = within(ventana).getByRole('button', { name: /De la caja/ })
    expect(limpio(caja.textContent)).toContain('quedan 215,00 €')
    await usuario.click(caja)
    expect(limpio(within(ventana).getByRole('button', { name: /^Apuntar/ }).textContent)).toBe('Apuntar 85,00 € de la caja')
    await usuario.click(within(ventana).getByRole('button', { name: /Del banco/ }))
    expect(limpio(within(ventana).getByRole('button', { name: /^Apuntar/ }).textContent)).toBe('Apuntar 85,00 € del banco')

    await usuario.click(within(ventana).getByRole('button', { name: /^Apuntar 85/ }))
    await waitFor(() => expect(escrituras(simulado)).toHaveLength(1))
    expect(escrituras(simulado)[0].cuerpo).toMatchObject({ tipo: 'GASTO', categoriaId: 6, concepto: 'Flores y exorno', importe: 85, metodoPago: 'TRANSFERENCIA' })
    expect(limpio((await screen.findByText(/^Apuntado:/)).textContent)).toBe('Apuntado: Flores y exorno, 85,00 € del banco.')
  })

  it('sin movimientos dice que aún no hay nada apuntado', async () => {
    servir({ ...RESUMEN, movimientos: [] })
    renderWithProviders(<CuentasPage />)
    expect(await screen.findByText('Aún no hay nada apuntado.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apuntar un gasto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Llevar efectivo al banco' })).toBeInTheDocument()
  })

  it('si falla la carga, lo dice y deja reintentar', async () => {
    const simulado = servir('error')
    const usuario = userEvent.setup()
    renderWithProviders(<CuentasPage />)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain('No se han podido cargar las cuentas')
    const antes = simulado.mock.calls.length
    await usuario.click(within(aviso).getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(simulado.mock.calls.length).toBeGreaterThan(antes))
  })
})
