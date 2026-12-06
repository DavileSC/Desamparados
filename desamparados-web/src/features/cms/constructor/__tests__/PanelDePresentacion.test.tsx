import { describe, it, expect } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../../../test/test-utils'
import PanelDePresentacion from '../PanelDePresentacion'
import type { Bloque } from '../../../../lib/api/contenido'

const FOTO = { tipo: 'foto' as const, url: '/storage/public/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp', portada: '', alt: 'Una foto', pie: '' }
const VIDEO = { ...FOTO, tipo: 'video' as const, url: '/storage/public/0123456789abcdef0123456789abcdef.mp4', portada: FOTO.url, alt: 'Un vídeo' }

const galeria = (medios: (typeof FOTO | typeof VIDEO)[]) => ({ tipo: 'galeria', titulo: '', medios }) as unknown as Bloque
const pintar = (bloque: Bloque) => renderWithProviders(<PanelDePresentacion bloque={bloque} ruta="/historia" onCambio={() => {}} />)

describe('la presentación de una galería', () => {
  it('con fotos, aunque lleve vídeos, se elige disposición, columnas y fondo, como siempre', () => {
    pintar(galeria([FOTO, VIDEO]))
    expect(screen.getByText('Disposición')).toBeInTheDocument()
    expect(screen.getByText('Columnas')).toBeInTheDocument()
    expect(screen.getByText('Fondo')).toBeInTheDocument()
    expect(screen.queryByText(/solo vídeos se ve siempre en pase/i)).not.toBeInTheDocument()
  })

  it('con solo vídeos no salen esas opciones, y se explica por qué', () => {
    pintar(galeria([VIDEO]))
    expect(screen.getByText(/una galería de solo vídeos se ve siempre en pase/i)).toBeInTheDocument()
    expect(screen.queryByText('Disposición')).not.toBeInTheDocument()
    expect(screen.queryByText('Columnas')).not.toBeInTheDocument()
    expect(screen.queryByText('Fondo')).not.toBeInTheDocument()
    // Lo demás de la franja sigue.
    expect(screen.getByText('Ancho')).toBeInTheDocument()
  })
})

describe('las opciones que no harían nada', () => {
  const listado = (fuente: string, presentacion?: Record<string, string>) => ({ tipo: 'listado', titulo: 'Noticias', fuente, presentacion }) as unknown as Bloque

  // Desde el 24-11-2026 va siempre igual: la principal y dos columnas de filas.
  it('el archivo de noticias no ofrece cuántos, ni en lista, ni columnas', () => {
    pintar(listado('noticias'))
    expect(screen.queryByText('Cuántos')).not.toBeInTheDocument()
    expect(screen.queryByText('Disposición')).not.toBeInTheDocument()
    expect(screen.queryByText('Columnas')).not.toBeInTheDocument()
    // Pinta su propio título y no lo centra, y su ancho es el de la página.
    expect(screen.queryByText('Título')).not.toBeInTheDocument()
    expect(screen.queryByText('Ancho')).not.toBeInTheDocument()
  })

  it('las últimas noticias en lista no ofrecen columnas', () => {
    pintar(listado('noticias-recientes', { disposicion: 'lista' }))
    expect(screen.getByText('Cuántos')).toBeInTheDocument()
    expect(screen.queryByText('Columnas')).not.toBeInTheDocument()
  })

  it('una foto de lado a lado no ofrece marco, y los tamaños van de menor a mayor', () => {
    pintar({ tipo: 'foto', titulo: '', url: '', alt: '', pie: '', presentacion: { tamano: 'completa' } } as unknown as Bloque)
    expect(screen.queryByText('Marco')).not.toBeInTheDocument()
    const tamanos = screen.getByRole('group', { name: 'Tamaño' })
    expect([...tamanos.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Pequeña', 'Mediana', 'Grande', 'Ancha, como los demás bloques', 'De lado a lado'])
  })

  // Sus colores oscuros son fijos: sobre papel el texto se oscurecía y no se leía.
  it('un bloque de colores oscuros fijos no ofrece el fondo Papel, y si lo tenía guardado no lo marca', () => {
    pintar({ tipo: 'cronologia', titulo: '', hitos: [], presentacion: { fondo: 'papel' } } as unknown as Bloque)
    const fondos = screen.getByRole('group', { name: 'Fondo' })
    expect(within(fondos).queryByRole('button', { name: 'Papel' })).not.toBeInTheDocument()
    expect(within(fondos).getByRole('button', { name: 'Ninguno' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('las tarjetas solo pierden el Papel en los estilos de recuadro oscuro', () => {
    const tarjetas = (estilo: string) => ({ tipo: 'tarjetas', titulo: '', tarjetas: [], presentacion: { estilo } }) as unknown as Bloque
    const { unmount } = pintar(tarjetas('redondeadas'))
    expect(within(screen.getByRole('group', { name: 'Fondo' })).queryByRole('button', { name: 'Papel' })).not.toBeInTheDocument()
    unmount()
    pintar(tarjetas('cristal'))
    expect(within(screen.getByRole('group', { name: 'Fondo' })).getByRole('button', { name: 'Papel' })).toBeInTheDocument()
  })
})
