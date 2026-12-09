import { describe, it, expect } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import BloquesDePagina from '../BloquesDePagina'
import type { Bloque, MesDeCalendario } from '../../../lib/api/contenido'

const MES: MesDeCalendario = { titulo: '', texto: '', foto: '', fotoAlt: '', tono: 'normal' }

describe('el calendario de pared', () => {
  it('pinta los doce meses en orden, con su nombre puesto por la posición', () => {
    const meses = Array.from({ length: 12 }, () => MES)
    meses[2] = { ...MES, titulo: 'Sábado de Pasión', texto: 'La Virgen sale por el barrio', tono: 'destacado' }
    const bloque: Bloque = { tipo: 'calendarioDePared', titulo: 'Un año en el Grupo', meses }
    renderWithProviders(<BloquesDePagina bloques={[bloque]} />)
    const casillas = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(casillas).toHaveLength(12)
    expect(within(casillas[0]).getByRole('heading', { name: 'Enero' })).toBeInTheDocument()
    expect(within(casillas[2]).getByText('Sábado de Pasión')).toBeInTheDocument()
    expect(within(casillas[11]).getByRole('heading', { name: 'Diciembre' })).toBeInTheDocument()
  })

  describe('en dos lados', () => {
    const dosLados = (cambios: Record<number, Partial<MesDeCalendario>> = {}): Bloque => ({
      tipo: 'calendarioDePared', titulo: 'Un año en el Grupo', presentacion: { disposicion: 'dosLados' },
      meses: Array.from({ length: 12 }, (_, i) => ({ ...MES, texto: `Texto ${i + 1}`, ...cambios[i] })),
    })

    it('pone enero-junio en una lista y julio-diciembre en otra, sin números de mes', () => {
      renderWithProviders(<BloquesDePagina bloques={[dosLados()]} />)
      const listas = screen.getAllByRole('list')
      expect(listas).toHaveLength(2)
      const izquierda = within(listas[0]).getAllByRole('listitem')
      const derecha = within(listas[1]).getAllByRole('listitem')
      expect(izquierda).toHaveLength(6)
      expect(derecha).toHaveLength(6)
      expect(within(izquierda[0]).getByRole('heading', { name: 'Enero' })).toBeInTheDocument()
      expect(within(izquierda[5]).getByRole('heading', { name: 'Junio' })).toBeInTheDocument()
      expect(within(derecha[0]).getByRole('heading', { name: 'Julio' })).toBeInTheDocument()
      expect(within(derecha[5]).getByRole('heading', { name: 'Diciembre' })).toBeInTheDocument()
      // La disposición de pared llevaba «01», «02»…: aquí no.
      expect(screen.queryByText(/^\d{2}$/)).toBeNull()
    })

    it('un mes sin foto sale solo con texto, y uno con foto la lleva con su descripción', () => {
      const foto = { foto: '/images/cabeceras/trono-en-la-calle-1000.webp', fotoAlt: 'El trono por el barrio', titulo: 'Sábado de Pasión', tono: 'destacado' as const }
      renderWithProviders(<BloquesDePagina bloques={[dosLados({ 2: foto })]} />)
      const casillas = screen.getAllByRole('listitem')
      expect(within(casillas[2]).getByRole('img', { name: 'El trono por el barrio' })).toBeInTheDocument()
      expect(within(casillas[2]).getByText('Sábado de Pasión')).toBeInTheDocument()
      expect(within(casillas[0]).queryByRole('img')).toBeNull()
      // Sin título propio, la línea de texto hace de título.
      expect(within(casillas[0]).getByText('Texto 1')).toBeInTheDocument()
    })

    it('sin la opción, sigue la pared de doce casillas en una sola lista', () => {
      const pared = dosLados()
      delete (pared as { presentacion?: unknown }).presentacion
      renderWithProviders(<BloquesDePagina bloques={[pared]} />)
      expect(screen.getAllByRole('list')).toHaveLength(1)
    })
  })
})
