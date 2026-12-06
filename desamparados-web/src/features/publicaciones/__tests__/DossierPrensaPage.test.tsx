import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import DossierPrensaPage from '../DossierPrensaPage'
import { precargarBloques } from '../../../test/bloques'
import { stubFetchPublico } from '../../../test/fetchPublico'

// La página es de bloques y el listado se descarga aparte: aquí se mira lo que pinta.
beforeAll(async () => { await precargarBloques() })

const dossier = {
  id: 9, titulo: 'Dossier de prensa 2026', descripcion: 'Apariciones en medios locales.', imagenUrl: null,
  archivoUrl: '/storage/dossier-2026.pdf', fecha: '2026-02-10T00:00:00.000Z',
  categoria: 'dossier', visible: true,
}

function responder(data: unknown[], meta: Record<string, number>) {
  const simulado = vi.fn().mockImplementation(() => Promise.resolve(new Response(
    JSON.stringify({ data, meta }), { status: 200, headers: { 'Content-Type': 'application/json' } },
  )))
  stubFetchPublico(simulado)
  return simulado
}

afterEach(() => { vi.unstubAllGlobals() })

describe('DossierPrensaPage', () => {
  it('pinta los dossieres que llegan en data y ofrece pasar de página', async () => {
    const simulado = responder([dossier], { total: 45, page: 1, limit: 20, totalPages: 3 })
    renderWithProviders(<DossierPrensaPage />)

    expect(await screen.findByRole('heading', { name: 'Dossier de prensa 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /ir a la página 2/i })).toBeInTheDocument()
    // La categoría no puede perderse al paginar, o la pantalla listaría de todo.
    expect(String(simulado.mock.calls[0]?.[0])).toContain('/publications/category/dossier?')
  })

  it('marca el último dossier y escribe cada año una sola vez', async () => {
    const otroDe2026 = { ...dossier, id: 8, titulo: 'Cuaresma 2026', fecha: '2026-01-15T00:00:00.000Z' }
    const de2025 = { ...dossier, id: 7, titulo: 'Dossier de prensa 2025', fecha: '2025-02-10T00:00:00.000Z' }
    responder([dossier, otroDe2026, de2025], { total: 3, page: 1, limit: 20, totalPages: 1 })
    renderWithProviders(<DossierPrensaPage />)

    expect(await screen.findByRole('heading', { name: 'Dossier de prensa 2026' })).toBeInTheDocument()
    expect(screen.getAllByText('Último dossier')).toHaveLength(1)
    // La tapa también lleva el año: se miran solo las casillas del año de cada fila.
    expect(screen.getAllByTestId('anio-de-fila').map((casilla) => casilla.textContent)).toEqual(['2026', '', '2025'])
    expect(screen.getByRole('link', { name: /descargar el pdf de cuaresma 2026/i })).toHaveAttribute('href', '/storage/dossier-2026.pdf')
  })
})
