import { useState } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import CampoPrenda from '../CampoPrenda'
import type { PrendaDelRopero } from '../../../../lib/api/mesa'

const prenda = (numero: string, extra: Partial<PrendaDelRopero> = {}): PrendaDelRopero => ({ id: 1, numero, talla: numero.split('-')[0], estado: 'DISPONIBLE', hermano: null, ...extra })

/** El ropero de pruebas: responde a la búsqueda con lo que se le dé, sea cual sea el texto. */
function ropero(prendas: PrendaDelRopero[]) {
  const urls: string[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
    urls.push(String(url))
    return new Response(JSON.stringify(prendas), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  return urls
}

function Campo({ inicial = '', onBloqueo, ...resto }: { inicial?: string; onBloqueo?: (b: boolean) => void; asignada?: string | null}) {
  const [valor, setValor] = useState(inicial)
  return <CampoPrenda tipo="TUNICA" etiqueta="N.º de túnica" valor={valor} onCambiar={setValor} hermanoId={20} salida="sabado-de-pasion" onBloqueo={onBloqueo} {...resto} />
}

describe('CampoPrenda', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('al escribir ofrece las prendas con su estado, y solo deja elegir las libres y las suyas', async () => {
    const user = userEvent.setup()
    ropero([
      prenda('M-2'),
      prenda('M-20', { estado: 'PRESTADA', hermano: { id: 5, nombre: 'Lucía', apellidos: 'Rosillo' } }),
      prenda('M-21', { estado: 'ARREGLANDO' }),
      prenda('M-22', { enPapeleta: { id: 6, nombre: 'Álvaro', apellidos: 'Gómez' } }),
      prenda('M-23', { estado: 'PRESTADA', hermano: { id: 20, nombre: 'Abel', apellidos: 'Reyes' } }),
    ])
    renderWithProviders(<Campo />)
    await user.type(screen.getByRole('combobox', { name: 'N.º de túnica' }), 'M2')

    const libre = await screen.findByRole('option', { name: /M-2\s*Libre/ })
    expect(libre).not.toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('option', { name: /M-20.*Prestada · Lucía Rosillo/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('option', { name: /M-21.*Arreglando/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('option', { name: /M-22.*Va en la papeleta de Álvaro Gómez/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('option', { name: /M-23.*Ya la tiene esta persona/ })).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('elegir una opción la deja escrita y debajo dice que está libre', async () => {
    const user = userEvent.setup()
    ropero([prenda('M-2'), prenda('M-20')])
    renderWithProviders(<Campo />)
    await user.type(screen.getByRole('combobox', { name: 'N.º de túnica' }), 'M2')
    await user.click(await screen.findByRole('option', { name: /M-20/ }))

    expect(screen.getByRole('combobox', { name: 'N.º de túnica' })).toHaveValue('M-20')
    expect(await screen.findByText('Libre en el ropero · talla M')).toBeInTheDocument()
  })

  it('Intro elige la resaltada (la primera libre)', async () => {
    const user = userEvent.setup()
    ropero([prenda('M-2'), prenda('M-20')])
    renderWithProviders(<Campo />)
    await user.type(screen.getByRole('combobox', { name: 'N.º de túnica' }), 'M2')
    await screen.findByRole('option', { name: /M-2\s*Libre/ })
    await user.keyboard('{Enter}')
    expect(screen.getByRole('combobox', { name: 'N.º de túnica' })).toHaveValue('M-2')
  })

  it('un número que no está en el ropero bloquea y no ofrece darla de alta', async () => {
    const user = userEvent.setup()
    ropero([prenda('M-2')])
    const onBloqueo = vi.fn()
    renderWithProviders(<Campo inicial="M-99" onBloqueo={onBloqueo} />)
    expect(await screen.findByText('Elige una de la lista')).toBeInTheDocument()
    await waitFor(() => expect(onBloqueo).toHaveBeenLastCalledWith(true))
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'N.º de túnica' }))
  })

  it('el número asignado en la papeleta vale aunque no esté en el ropero, sin mirarlo', async () => {
    const urls = ropero([])
    const onBloqueo = vi.fn()
    renderWithProviders(<Campo inicial="M-5" asignada="M-5" onBloqueo={onBloqueo} />)
    expect(await screen.findByText('Asignada en esta papeleta')).toBeInTheDocument()
    expect(urls).toHaveLength(0)
    expect(onBloqueo).toHaveBeenLastCalledWith(false)
  })
})
