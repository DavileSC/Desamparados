import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../test/test-utils'
import VentanaCitasDelDia from './VentanaCitasDelDia'
import type { CitaDelDia, TurnoDeReparto } from '../../../lib/api/procesion'

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const TURNO: TurnoDeReparto = {
  id: 5, salidaId: 1, fecha: '2031-03-14T00:00:00.000Z', horaInicio: '2031-03-14T18:00:00.000Z', horaFin: '2031-03-14T20:30:00.000Z',
  capacidadEstimada: null, activo: true, citas: 3, vinieron: 1,
}
// Un día después de terminar el turno de ejemplo no sirve: aquí es el día antes, para que lo pendiente sea «por venir».
const AHORA = new Date('2031-03-10T10:00:00.000Z').getTime()

const CITAS: CitaDelDia[] = [
  { id: 1, nombre: 'María González Pérez', puesto: 'Cirio', origen: 'WEB', apuntadaEl: '2031-02-14T10:00:00.000Z', estado: 'RESERVADA' },
  { id: 2, nombre: 'José Ñandú Ruiz', puesto: null, origen: 'MESA', apuntadaEl: '2031-02-15T10:00:00.000Z', estado: 'ATENDIDA' },
  { id: 3, nombre: 'Lucía Anulada Gil', puesto: null, origen: null, apuntadaEl: '2031-02-16T10:00:00.000Z', estado: 'CANCELADA' },
]

function servidor(citas: CitaDelDia[] = CITAS) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(citas)))
}
afterEach(() => vi.unstubAllGlobals())

describe('VentanaCitasDelDia', () => {
  it('resume y cuenta solo las no anuladas; las anuladas esperan a la casilla', async () => {
    const user = userEvent.setup()
    servidor()
    renderWithProviders(<VentanaCitasDelDia turno={TURNO} ahora={AHORA} onCerrar={() => {}} />)
    expect(await screen.findByText('María González Pérez')).toBeInTheDocument()
    expect(screen.getByText('1 vino, 1 por venir.')).toBeInTheDocument()
    expect(screen.getByText(/De \d\d:\d\d a \d\d:\d\d · 2 citas/)).toBeInTheDocument()
    expect(screen.queryByText('Lucía Anulada Gil')).toBeNull()

    await user.click(screen.getByRole('checkbox', { name: 'Ver anuladas (1)' }))
    expect(screen.getByText('Lucía Anulada Gil')).toBeInTheDocument()
    expect(screen.getByText('Anuló')).toBeInTheDocument()
  })

  it('busca sin distinguir tildes ni mayúsculas, y avisa cuando no hay nadie', async () => {
    const user = userEvent.setup()
    servidor()
    renderWithProviders(<VentanaCitasDelDia turno={TURNO} ahora={AHORA} onCerrar={() => {}} />)
    await screen.findByText('María González Pérez')

    await user.type(screen.getByLabelText('Buscar en este día'), 'gonzalez')
    expect(screen.getByText('María González Pérez')).toBeInTheDocument()
    expect(screen.queryByText('José Ñandú Ruiz')).toBeNull()

    await user.clear(screen.getByLabelText('Buscar en este día'))
    await user.type(screen.getByLabelText('Buscar en este día'), 'JOSE')
    expect(screen.getByText('José Ñandú Ruiz')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Buscar en este día'))
    await user.type(screen.getByLabelText('Buscar en este día'), 'zzz')
    expect(screen.getByText('Nadie con ese nombre este día.')).toBeInTheDocument()
  })

  it('un día sin citas no tiene resumen y lo dice', async () => {
    servidor([])
    renderWithProviders(<VentanaCitasDelDia turno={TURNO} ahora={AHORA} onCerrar={() => {}} />)
    expect(await screen.findByText('Nadie ha elegido este día todavía.')).toBeInTheDocument()
    expect(screen.queryByText(/por venir/)).toBeNull()
    expect(screen.getByText(/· 0 citas/)).toBeInTheDocument()
  })

  it('enseña el puesto, o «Sin puesto», y cómo se apuntó', async () => {
    servidor()
    renderWithProviders(<VentanaCitasDelDia turno={TURNO} ahora={AHORA} onCerrar={() => {}} />)
    const fila = (await screen.findByText('José Ñandú Ruiz')).closest('tr')!
    expect(within(fila).getByText('Sin puesto')).toBeInTheDocument()
    expect(within(fila).getByText('En la mesa')).toBeInTheDocument()
    expect(within(fila).getByText('Vino')).toBeInTheDocument()
  })

  it('un fallo de la API se ve', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ message: 'Día de reparto no encontrado.' }, 404)))
    renderWithProviders(<VentanaCitasDelDia turno={TURNO} ahora={AHORA} onCerrar={() => {}} />)
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  })
})
