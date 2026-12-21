import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../test/test-utils'
import { useAuthStore } from '../../altas/auth/store'
import type { ResumenDeVisitas } from '../../../lib/api/estadisticas'
import EstadisticasDeVisitasPage from '../EstadisticasDeVisitasPage'

const semana: ResumenDeVisitas = {
  actualizado: new Date().toISOString(),
  periodo: 'semana',
  anio: 2026,
  aniosConDatos: [2026],
  personas: 343,
  personasAntes: 285,
  paginas: 1210,
  diaConMas: { fecha: '2026-12-24', personas: 82 }, // jueves
  movil: 0.78,
  origenes: [{ nombre: 'Instagram', personas: 140 }, { nombre: 'Google', personas: 82 }, { nombre: 'WhatsApp', personas: 58 }, { nombre: 'Directamente', personas: 63 }],
  loMasVisto: [{ nombre: 'Inicio', ruta: '/', personas: 190 }, { nombre: 'Noticias', ruta: '/noticias', personas: 74 }],
  dias: [
    { fecha: '2026-12-21', personas: 38 }, { fecha: '2026-12-22', personas: 41 }, { fecha: '2026-12-23', personas: 45 },
    { fecha: '2026-12-24', personas: 82 }, { fecha: '2026-12-25', personas: 52 }, { fecha: '2026-12-26', personas: 44 }, { fecha: '2026-12-27', personas: 41 },
  ],
  meses: [],
}

const anio: ResumenDeVisitas = {
  ...semana,
  periodo: 'anio',
  personas: 9800,
  personasAntes: null,
  paginas: 31400,
  dias: [],
  meses: Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1,
    personas: i === 2 ? 1940 : 400,
    paginas: 1000,
    hito: i === 2 ? 'Papeletas' : null,
  })),
}

const responder = (por: (url: string) => unknown) => vi.fn((url: string) => Promise.resolve(
  new Response(JSON.stringify(por(String(url))), { status: 200, headers: { 'Content-Type': 'application/json' } }),
))

const ponerRol = (role: 'ADMIN' | 'HERMANO_MAYOR') =>
  useAuthStore.setState({ status: 'listo', cms: { id: 1, email: 'a@ejemplo.es', role, perfiles: [], origen: 'cms' }, hermano: null })

const parrafo = (texto: string) => screen.findByText((_, el) => el?.tagName === 'P' && el.textContent === texto)

beforeEach(() => ponerRol('ADMIN'))
afterEach(() => { vi.unstubAllGlobals() })

describe('Estadísticas de visitas', () => {
  it('dice la semana en una frase, con «unas» y la comparación con la pasada', async () => {
    vi.stubGlobal('fetch', responder(() => semana))
    renderWithProviders(<EstadisticasDeVisitasPage />, { modulos: ['estadisticas-de-visitas'] })
    expect(await parrafo('Esta semana han entrado en la web unas 340 personas, 58 más que la semana pasada.')).toBeInTheDocument()
    expect(await parrafo('Entre todas han abierto 1.210 páginas, unas 3 o 4 cada una. El día con más gente fue el jueves.')).toBeInTheDocument()
    expect(screen.getByText('8 de cada 10')).toBeInTheDocument()
    expect(screen.getByText('4 de cada 10. Después, Google y WhatsApp.')).toBeInTheDocument()
    expect(screen.getByText('La abrieron 190 personas.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Personas cada día de la semana: lunes 38,.*jueves 82/ })).toBeInTheDocument()
  })

  it('con menos de cien personas, la cifra exacta y sin «unas»; sin datos de antes, sin comparación', async () => {
    vi.stubGlobal('fetch', responder(() => ({ ...semana, personas: 37, personasAntes: null })))
    renderWithProviders(<EstadisticasDeVisitasPage />, { modulos: ['estadisticas-de-visitas'] })
    expect(await parrafo('Esta semana han entrado en la web 37 personas.')).toBeInTheDocument()
  })

  it('si la semana baja, dice «menos»', async () => {
    vi.stubGlobal('fetch', responder(() => ({ ...semana, personas: 200, personasAntes: 230 })))
    renderWithProviders(<EstadisticasDeVisitasPage />, { modulos: ['estadisticas-de-visitas'] })
    expect(await parrafo('Esta semana han entrado en la web unas 200 personas, 30 menos que la semana pasada.')).toBeInTheDocument()
  })

  it('sin visitas apuntadas, un aviso llano y no un error', async () => {
    vi.stubGlobal('fetch', responder(() => ({ ...semana, actualizado: null, personas: 0, personasAntes: null, paginas: 0, diaConMas: null, origenes: [], loMasVisto: [], dias: [], aniosConDatos: [] })))
    renderWithProviders(<EstadisticasDeVisitasPage />, { modulos: ['estadisticas-de-visitas'] })
    expect(await screen.findByText('Aún no hay visitas apuntadas.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Este mes' })).not.toBeInTheDocument()
  })

  it('el informe técnico lo ve Administración y nadie más', async () => {
    vi.stubGlobal('fetch', responder(() => semana))
    const { unmount } = renderWithProviders(<EstadisticasDeVisitasPage />, { modulos: ['estadisticas-de-visitas'] })
    const enlace = await screen.findByRole('link', { name: 'Ver el informe técnico' })
    expect(enlace).toHaveAttribute('href', '/api/estadisticas-de-visitas/informe')
    expect(enlace).toHaveAttribute('target', '_blank')
    unmount()

    ponerRol('HERMANO_MAYOR')
    renderWithProviders(<EstadisticasDeVisitasPage />, { modulos: ['estadisticas-de-visitas'] })
    await parrafo('Esta semana han entrado en la web unas 340 personas, 58 más que la semana pasada.')
    expect(screen.queryByRole('link', { name: 'Ver el informe técnico' })).not.toBeInTheDocument()
  })

  it('«Este año» enseña la gráfica de meses con el acto de la agenda en los meses fuertes', async () => {
    const pedidas: string[] = []
    vi.stubGlobal('fetch', responder((url) => { pedidas.push(url); return url.includes('periodo=anio') ? anio : semana }))
    renderWithProviders(<EstadisticasDeVisitasPage />, { modulos: ['estadisticas-de-visitas'] })
    await parrafo('Esta semana han entrado en la web unas 340 personas, 58 más que la semana pasada.')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Este año' }))
    expect(await parrafo('En 2026 han entrado en la web unas 9.800 personas.')).toBeInTheDocument()
    expect(screen.getByText('Papeletas')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Personas cada mes de 2026: enero 400, febrero 400, marzo 1940 \(Papeletas\)/ })).toBeInTheDocument()
    expect(screen.getByText(/Los nombres en granate son de la agenda de la web/)).toBeInTheDocument()
    expect(await parrafo('Entre todas han abierto 31.400 páginas, unas 3 cada una. El mes con más gente fue marzo.')).toBeInTheDocument()
    expect(pedidas.some((u) => u.includes('/estadisticas-de-visitas/resumen?periodo=anio'))).toBe(true)
  })
})
