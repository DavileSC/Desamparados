import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { renderWithProviders } from '../../../../test/test-utils'
import MarcoAreaHermano from '../../../../app/MarcoAreaHermano'
import { useAuthStore } from '../../../altas/auth/store'
import { calcularAviso, fraseDeLaFranja, hayPlazoAbierto } from '../useAvisoPapeletas'
import type { FichaEnLaProcesion, FichaEnUnaSalida, MiProcesion, SalidaDelHermano } from '../../../../lib/api/procesion'

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const vacia: FichaEnUnaSalida = { solicitud: null, papeleta: null, ultima: null, cuotaDelAnio: null, puestoQueSigue: null }
const pedida = { solicitud: { id: 1 } } as unknown as Partial<FichaEnUnaSalida>

const ficha = (id: number, nombre: string, esTitular: boolean, porSalida: Record<string, Partial<FichaEnUnaSalida>> = {}, activo = true): FichaEnLaProcesion => ({
  id, nombre, apellidos: 'Benítez', esTitular, parentesco: esTitular ? null : 'HIJO', activo, tieneTunicaPropia: true, numeroHermano: null,
  cuotasPendientes: [], cuotasEnElBanco: 0,
  porSalida: Object.fromEntries(Object.entries(porSalida).map(([k, v]) => [k, { ...vacia, ...v }])),
})
const salida = (slug: string, abierto: boolean, year = 2027): SalidaDelHermano => ({
  salida: slug, salidaId: 1, nombre: slug, conRopa: true, cobro: 'CUOTA', cuotaSalida: 0, indicaciones: null, abierto, year,
  evento: { fechaSalida: '', horaSalida: '', accesoPuerta: '' }, dias: [], qrFamilia: null,
})
const estado = (salidas: SalidaDelHermano[], fichas: FichaEnLaProcesion[]): MiProcesion => ({ salidas, pagoEnLinea: false, pago: null, fichas })

describe('calcularAviso', () => {
  it('deja fuera las fichas inactivas', () => {
    const e = estado([salida('a', true)], [ficha(1, 'Ana', true, { a: pedida }), ficha(2, 'Pablo', false, { a: {} }, false)])
    expect(calcularAviso(e)).toBeNull()
  })
  it('una ficha sin solicitud ni papeleta (cancelada incluida) cuenta como sin pedir', () => {
    const a = calcularAviso(estado([salida('a', true)], [ficha(1, 'Ana', true, { a: {} }), ficha(2, 'Pablo', false, { a: pedida })]))
    expect(a?.sinPedir.map((f) => f.nombre)).toEqual(['Ana'])
  })
  it('con papeleta recogida cuenta como pedida', () => {
    const e = estado([salida('a', true)], [ficha(1, 'Ana', true, { a: { papeleta: { id: 1 } } as unknown as Partial<FichaEnUnaSalida> })])
    expect(calcularAviso(e)).toBeNull()
  })
  it('con el plazo cerrado no avisa', () => {
    expect(calcularAviso(estado([salida('a', false)], [ficha(1, 'Ana', true, { a: {} })]))).toBeNull()
  })
  it('con varias salidas abiertas usa la primera con alguien sin pedir', () => {
    const e = estado([salida('a', true, 2026), salida('b', true, 2027)], [ficha(1, 'Ana', true, { a: pedida, b: {} })])
    expect(calcularAviso(e)).toMatchObject({ salida: 'b', year: 2027 })
  })
  it('hayPlazoAbierto no depende de lo pedido', () => {
    expect(hayPlazoAbierto(estado([salida('a', true)], [ficha(1, 'Ana', true, { a: pedida })]))).toBe(true)
    expect(hayPlazoAbierto(estado([salida('a', false)], []))).toBe(false)
  })
})

describe('la frase de la franja', () => {
  const t = ficha(1, 'Ana', true), p = ficha(2, 'Pablo', false), l = ficha(3, 'Lucía', false)
  it.each([
    [[t], 'Falta por pedir la tuya.'],
    [[t, p], 'Falta por pedir la tuya y la de Pablo.'],
    [[p, l], 'Falta por pedir la de Pablo y la de Lucía.'],
    [[t, p, l], 'Falta por pedir la tuya, la de Pablo y la de Lucía.'],
  ])('%#', (fichas, frase) => expect(fraseDeLaFranja(fichas)).toBe(frase))
})

function servidor(e: MiProcesion) {
  vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => Promise.resolve(
    String(url).includes('/procesion/mi-estado') ? json(e) : json({ data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 1 } }),
  )))
}
const abierta = () => estado([salida('a', true)], [ficha(1, 'Ana', true, { a: {} }), ficha(2, 'Pablo', false, { a: {} })])

function pintar(ruta = '/area-hermano/perfil', modulos = ['area-hermanos', 'procesion']) {
  return renderWithProviders(
    <Routes><Route path="/area-hermano" element={<MarcoAreaHermano />}><Route path="*" element={<p>contenido</p>} /></Route></Routes>,
    { ruta, modulos },
  )
}

describe('el aviso en el marco del área', () => {
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear()
    useAuthStore.setState({ status: 'listo', cms: null, hermano: { id: 7, email: 'h@ejemplo.es', role: 'USER', perfiles: [], origen: 'hermanos' } })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('sale la franja y la ventana, con la lista de fichas', async () => {
    servidor(abierta()); pintar()
    expect(await screen.findByText(/Falta por pedir la tuya y la de Pablo\./)).toBeInTheDocument()
    const ventana = await screen.findByRole('dialog')
    expect(within(ventana).getByText('Ya puedes pedir tu papeleta de sitio')).toBeInTheDocument()
    expect(within(ventana).getByText('Procesión 2027')).toBeInTheDocument()
    expect(within(ventana).getByText('Ana (tú)')).toBeInTheDocument()
    expect(within(ventana).getAllByText('Sin pedir')).toHaveLength(2)
  })

  it('«Ahora no» no vuelve a salir en la sesión; la franja se queda', async () => {
    servidor(abierta())
    const { unmount } = pintar()
    await userEvent.click(await screen.findByRole('button', { name: 'Ahora no' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(localStorage.length).toBe(0)
    unmount(); pintar()
    await screen.findByText(/Falta por pedir/)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('la casilla guarda la clave por cuenta, salida y año y no vuelve ni en otra sesión', async () => {
    servidor(abierta())
    const { unmount } = pintar()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'No volver a mostrar este año' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(localStorage.getItem('aviso-papeletas:7:a:2027')).not.toBeNull()
    unmount(); sessionStorage.clear(); pintar()
    await screen.findByText(/Falta por pedir/)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('«Pedir las papeletas» cierra y lleva a Procesión, donde no sale nada', async () => {
    servidor(abierta()); pintar()
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir las papeletas' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByText(/Falta por pedir/)).toBeNull()
  })

  it('en la página de Procesión no hay franja ni ventana', async () => {
    servidor(abierta()); pintar('/area-hermano/procesion')
    await screen.findAllByText(/Plazo abierto/)
    expect(screen.queryByText(/Falta por pedir/)).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('con todo pedido no hay franja ni ventana, pero el menú dice «Plazo abierto»', async () => {
    servidor(estado([salida('a', true)], [ficha(1, 'Ana', true, { a: pedida })])); pintar()
    expect((await screen.findAllByText('Plazo abierto')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Falta por pedir/)).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: /Plazo de papeletas abierto/ })).toBeInTheDocument()
  })

  it('con el módulo procesion apagado no pide ni avisa nada', async () => {
    servidor(abierta()); pintar('/area-hermano/perfil', ['area-hermanos'])
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText(/Falta por pedir/)).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('Plazo abierto')).toBeNull()
    expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).includes('mi-estado'))).toBe(false)
  })
})
