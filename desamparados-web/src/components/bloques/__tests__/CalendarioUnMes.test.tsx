import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import BloquesDePagina from '../BloquesDePagina'
import { ESPERA_MS, FUNDIDO_MS } from '../CalendarioUnMes'
import type { Bloque, MesDeCalendario } from '../../../lib/api/contenido'

/** `useReducedMotion` de framer-motion lee la consulta una sola vez por módulo: se simula directamente. */
const movimiento = vi.hoisted(() => ({ reducido: false }))
vi.mock('framer-motion', async (original) => ({ ...(await original<typeof import('framer-motion')>()), useReducedMotion: () => movimiento.reducido }))
const conMovimientoReducido = (reducido: boolean) => { movimiento.reducido = reducido }

const MES: MesDeCalendario = { titulo: '', texto: '', foto: '', fotoAlt: '', tono: 'normal' }
const bloque = (cambios: Record<number, Partial<MesDeCalendario>> = {}): Bloque => ({
  tipo: 'calendarioDePared', titulo: 'Un año en el Grupo', presentacion: { disposicion: 'unMes' },
  meses: Array.from({ length: 12 }, (_, i) => ({ ...MES, titulo: `Título ${i + 1}`, ...cambios[i] })),
})
const pintar = (b: Bloque = bloque()) => renderWithProviders(<BloquesDePagina bloques={[b]} />)
/** Pasa el tiempo y deja que React pinte lo que dependía de él (cada fundido es un reloj nuevo, tras pintar). */
const avanzar = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const mesVisible = () => screen.getByRole('heading', { level: 3 }).textContent
/** El fundido: el mes nuevo entra cuando el viejo ya se ha apagado. */
const pasarAMano = (nombre: string) => { fireEvent.click(screen.getByRole('button', { name: nombre })); avanzar(FUNDIDO_MS) }

beforeEach(() => { vi.useFakeTimers(); conMovimientoReducido(false) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); conMovimientoReducido(false) })

describe('el calendario, un mes cada vez', () => {
  it('empieza en enero con su título y pasa solo a los 8 segundos', () => {
    pintar()
    expect(mesVisible()).toBe('Enero')
    expect(screen.getByText('Título 1')).toBeInTheDocument()
    avanzar(ESPERA_MS - 1)
    expect(mesVisible()).toBe('Enero')
    avanzar(1); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Febrero')
    expect(screen.getByText('Título 2')).toBeInTheDocument()
  })

  it('«Pausa» detiene el reloj y «Seguir» lo reanuda', () => {
    pintar()
    const boton = screen.getByRole('button', { name: 'Pausa' })
    expect(boton).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(boton)
    expect(screen.getByRole('button', { name: 'Seguir' })).toHaveAttribute('aria-pressed', 'true')
    avanzar(ESPERA_MS * 3)
    expect(mesVisible()).toBe('Enero')
    fireEvent.click(screen.getByRole('button', { name: 'Seguir' }))
    avanzar(ESPERA_MS); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Febrero')
  })

  it('parado se anuncia con cortesía; pasando solo, no', () => {
    pintar()
    const zona = () => screen.getByRole('heading', { level: 3 }).parentElement!
    expect(zona()).toHaveAttribute('aria-live', 'off')
    fireEvent.click(screen.getByRole('button', { name: 'Pausa' }))
    expect(zona()).toHaveAttribute('aria-live', 'polite')
  })

  it('las flechas pasan de mes en círculo: de enero a diciembre y de diciembre a enero', () => {
    pintar()
    pasarAMano('Mes anterior')
    expect(mesVisible()).toBe('Diciembre')
    pasarAMano('Mes siguiente')
    expect(mesVisible()).toBe('Enero')
  })

  it('pasar a mano reinicia la espera', () => {
    pintar()
    avanzar(ESPERA_MS - 1000)
    pasarAMano('Mes siguiente')
    avanzar(ESPERA_MS - FUNDIDO_MS - 1)
    expect(mesVisible()).toBe('Febrero')
    avanzar(1); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Marzo')
  })

  /** jsdom no sabe si un foco vino del teclado: se le dice. */
  const focoDe = (teclado: boolean) => {
    const original = Element.prototype.matches
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === ':focus-visible' ? teclado : original.call(this, selector)
    })
  }

  it('se para con el foco del teclado dentro y sigue al sacarlo', () => {
    focoDe(true)
    pintar()
    const flecha = screen.getByRole('button', { name: 'Mes siguiente' })
    fireEvent.focus(flecha)
    avanzar(ESPERA_MS * 2)
    expect(mesVisible()).toBe('Enero')
    fireEvent.blur(flecha, { relatedTarget: document.body })
    avanzar(ESPERA_MS); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Febrero')
  })

  it('el foco de un clic con el ratón no lo para', () => {
    focoDe(false)
    pintar()
    fireEvent.focus(screen.getByRole('button', { name: 'Mes siguiente' }))
    avanzar(ESPERA_MS); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Febrero')
  })

  it('tras pulsar «Seguir» pasa de mes a los 8 segundos, aunque el botón tenga el foco', () => {
    focoDe(true)
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Pausa' }))
    const seguir = screen.getByRole('button', { name: 'Seguir' })
    fireEvent.focus(seguir)
    fireEvent.click(seguir)
    avanzar(ESPERA_MS); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Febrero')
  })

  it('se para con el ratón sobre la columna del texto, y no sobre la foto', () => {
    pintar()
    const texto = screen.getByRole('heading', { level: 3 }).parentElement!.parentElement!
    fireEvent.mouseEnter(texto)
    avanzar(ESPERA_MS * 2)
    expect(mesVisible()).toBe('Enero')
    fireEvent.mouseLeave(texto)
    avanzar(ESPERA_MS); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Febrero')
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Mes siguiente' }).parentElement!)
    avanzar(ESPERA_MS); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Marzo')
  })

  it('no avanza con la pestaña oculta', () => {
    pintar()
    const oculta = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    avanzar(ESPERA_MS * 2)
    expect(mesVisible()).toBe('Enero')
    oculta.mockReturnValue(false)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    avanzar(ESPERA_MS); avanzar(FUNDIDO_MS)
    expect(mesVisible()).toBe('Febrero')
  })

  it('con «reducir movimiento» no pasa solo, no ofrece la pausa y el cambio a mano es inmediato', () => {
    conMovimientoReducido(true)
    pintar()
    expect(screen.queryByRole('button', { name: /Pausa|Seguir/ })).toBeNull()
    avanzar(ESPERA_MS * 3)
    expect(mesVisible()).toBe('Enero')
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    avanzar(0)
    expect(mesVisible()).toBe('Febrero')
  })

  it('un mes sin foto enseña su nombre y su texto, sin imagen', () => {
    pintar(bloque({ 0: { texto: 'Misa de hermandad' } }))
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('Misa de hermandad')).toBeInTheDocument()
  })

  it('un mes con foto la enseña entera, con su descripción', () => {
    pintar(bloque({ 0: { foto: '/images/vida/enero.webp', fotoAlt: 'Los hermanos en la misa' } }))
    expect(screen.getByRole('img', { name: 'Los hermanos en la misa' })).toBeInTheDocument()
  })

  it('el relato sale en párrafos, uno por cada línea en blanco', () => {
    pintar(bloque({ 0: { relato: 'Primer párrafo.\n\nSegundo párrafo.\n\n\nTercero.' } }))
    for (const p of ['Primer párrafo.', 'Segundo párrafo.', 'Tercero.']) expect(screen.getByText(p).tagName).toBe('P')
  })
})
