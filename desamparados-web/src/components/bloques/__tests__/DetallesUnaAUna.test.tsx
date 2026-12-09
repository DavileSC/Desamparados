import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import BloquesDePagina from '../BloquesDePagina'
import { TEXTO_DEL_VELO, VELO } from '../DetallesUnaAUna'
import type { Bloque } from '../../../lib/api/contenido'

const pieza = (titulo: string, texto: string) => ({ titulo, texto, foto: { url: `/images/ajuar/${titulo}.webp`, alt: `Foto de ${titulo}` } })
const bloque: Bloque = {
  tipo: 'detalles', titulo: '', presentacion: { tamano: 'unaAUna' },
  detalles: [pieza('El rostro', 'Tallado en cedro.\n\nSegundo párrafo.'), pieza('La saya', 'Bordada en oro.'), pieza('El manto', '')],
}

/** jsdom no tiene pantalla: el ancho de escritorio se simula respondiendo a la consulta de md. */
function conPantalla(escritorio: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((consulta: string) => ({
    matches: escritorio && consulta.includes('min-width'), media: consulta, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList)
}
const pintar = (b: Bloque = bloque) => renderWithProviders(<BloquesDePagina bloques={[b]} />)
afterEach(() => vi.restoreAllMocks())

describe('el ajuar una a una, en escritorio', () => {
  it('sin `acercar` la foto se ve entera, sin colocarla a mano', () => {
    conPantalla(true); pintar()
    const foto = screen.getByRole('img', { name: 'Foto de El rostro' })
    expect(foto).toHaveStyle({ objectFit: 'contain', width: '100%', height: '100%' })
    expect(foto.style.left).toBe('')
  })

  it('enseña una pieza con su título y «Leer», y las vecinas al lado', () => {
    conPantalla(true); pintar()
    expect(screen.getByRole('heading', { level: 2, name: 'El rostro' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leer' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Siguiente: La saya' })).toBeInTheDocument()
    // En círculo: la primera ya tiene a la última a su izquierda.
    expect(screen.getByRole('button', { name: 'Anterior: El manto' })).toBeInTheDocument()
    // Sin contador «01 / 07»: las flechas van a los lados de la foto.
    expect(screen.queryByText(/\/ 0\d/)).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Pieza anterior' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Pieza anterior' })).toBeEnabled()
  })

  it('da la vuelta: de la primera hacia atrás va a la última y de la última hacia delante, a la primera', async () => {
    conPantalla(true); pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Pieza anterior' }))
    expect(await screen.findByRole('heading', { name: 'El manto' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pieza siguiente' }))
    expect(await screen.findByRole('heading', { name: 'El rostro' })).toBeInTheDocument()
  })

  it('pasa con las flechas, con el índice de nombres y con el teclado', async () => {
    conPantalla(true); pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Pieza siguiente' }))
    expect(await screen.findByRole('heading', { name: 'La saya' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'El manto' }))
    expect(await screen.findByRole('heading', { name: 'El manto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'El manto' })).toHaveAttribute('aria-current', 'step')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Pieza anterior' }), { key: 'ArrowLeft' })
    await waitFor(() => expect(screen.getByRole('heading', { name: 'La saya' })).toBeInTheDocument())
  })

  it('no ofrece «Leer» en una pieza sin texto', async () => {
    conPantalla(true); pintar()
    fireEvent.click(screen.getByRole('button', { name: 'El manto' }))
    await screen.findByRole('heading', { name: 'El manto' })
    expect(screen.queryByRole('button', { name: 'Leer' })).not.toBeInTheDocument()
  })

  it('el velo sigue abierto al pasar de pieza, se cierra con Escape y devuelve el foco a «Leer»', async () => {
    conPantalla(true); pintar()
    const velo = () => screen.getByRole('region', { hidden: true })
    expect(velo()).toHaveAttribute('inert')
    fireEvent.click(screen.getByRole('button', { name: 'Leer' }))
    await waitFor(() => expect(velo()).not.toHaveAttribute('inert'))
    expect(screen.getByText('Segundo párrafo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leer' })).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(velo().querySelector('p[tabindex="-1"]')).toHaveFocus())

    fireEvent.click(screen.getByRole('button', { name: 'Pieza siguiente' }))
    await waitFor(() => expect(within(velo()).getByText('Bordada en oro.')).toBeInTheDocument())
    expect(velo()).not.toHaveAttribute('inert')

    fireEvent.keyDown(velo(), { key: 'Escape' })
    await waitFor(() => expect(velo()).toHaveAttribute('inert'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Leer' })).toHaveFocus())
  })

  it('con la foto rota enseña el texto directamente, sin velo ni «Leer»', async () => {
    conPantalla(true); pintar()
    fireEvent.error(screen.getByRole('img', { name: 'Foto de El rostro' }))
    expect(await screen.findByText('Segundo párrafo.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leer' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'El rostro' })).toBeInTheDocument()
  })
})

describe('la foto ampliada', () => {
  const abrir = () => fireEvent.click(screen.getByRole('button', { name: 'Ver la foto ampliada: El rostro' }))

  it('un clic abre la foto original, sin acercar, sin flechas; Esc y ✕ la cierran y el foco vuelve', async () => {
    conPantalla(true)
    pintar({ ...bloque, detalles: [{ ...pieza('El rostro', 'x'), encuadre: { x: 50, y: 50, acercar: 200 } }, ...bloque.detalles.slice(1)] })
    const boton = screen.getByRole('button', { name: 'Ver la foto ampliada: El rostro' })
    boton.focus()
    abrir()
    const dialogo = await screen.findByRole('dialog')
    const foto = within(dialogo).getByRole('img', { name: 'Foto de El rostro' })
    expect(foto).toHaveAttribute('src', '/images/ajuar/El rostro.webp')
    expect(foto.style.width).toBe('')
    expect(within(dialogo).queryByRole('button', { name: /Pieza/ })).toBeNull()

    fireEvent.keyDown(within(dialogo).getByRole('button', { name: 'Cerrar' }), { key: 'ArrowRight' })
    // Con el diálogo abierto el resto de la página queda oculto a los lectores: de ahí `hidden`.
    expect(screen.getByRole('heading', { name: 'El rostro', hidden: true })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'La saya', hidden: true })).toBeNull()

    fireEvent.keyDown(within(dialogo).getByRole('button', { name: 'Cerrar' }), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(boton).toHaveFocus())

    abrir()
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(boton).toHaveFocus())
    expect(screen.getByRole('heading', { name: 'El rostro' })).toBeInTheDocument()
  })

  it('un deslizamiento de más de 50 px pasa de pieza y no abre la foto; uno corto, sí', async () => {
    conPantalla(false); pintar()
    const boton = screen.getByRole('button', { name: 'Ver la foto ampliada: El rostro' })
    fireEvent.pointerDown(boton, { pointerType: 'touch', clientX: 200 })
    fireEvent.pointerUp(boton, { pointerType: 'touch', clientX: 100 })
    fireEvent.click(boton)
    expect(await screen.findByRole('heading', { name: 'La saya' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()

    const otro = screen.getByRole('button', { name: 'Ver la foto ampliada: La saya' })
    fireEvent.pointerDown(otro, { pointerType: 'touch', clientX: 200 })
    fireEvent.pointerUp(otro, { pointerType: 'touch', clientX: 190 })
    fireEvent.click(otro)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})

describe('el ajuar una a una, en el móvil', () => {
  it('sin el índice de nombres, y «Leer» abre el texto a pantalla completa', async () => {
    conPantalla(false); pintar()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Leer' }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByRole('heading', { name: 'El rostro' })).toBeInTheDocument()
    expect(within(dialogo).getByText('Segundo párrafo.')).toBeInTheDocument()
    expect(within(dialogo).queryByText(/\/ 0\d/)).toBeNull()

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Pieza siguiente' }))
    expect(await within(dialogo).findByText('Bordada en oro.')).toBeInTheDocument()
    expect(within(dialogo).getByRole('heading', { name: 'La saya' })).toBeInTheDocument()
    // Una pieza sin texto no cierra el diálogo: se ve su título y se sigue pasando.
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Pieza siguiente' }))
    expect(await within(dialogo).findByRole('heading', { name: 'El manto' })).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Pieza anterior' }))
    await within(dialogo).findByText('Bordada en oro.')

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cerrar el texto' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Leer' })).toHaveFocus())
  })
})

describe('el contraste del texto sobre el velo', () => {
  const luz = (c: number[]) => {
    const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  it('pasa de 4,5:1 aunque la foto de debajo sea blanca', () => {
    const [r, g, b, a] = VELO.match(/[\d.]+/g)!.map(Number)
    const fondo = [r, g, b].map((v) => v * a + 255 * (1 - a))
    const texto = [1, 3, 5].map((i) => parseInt(TEXTO_DEL_VELO.slice(i, i + 2), 16))
    const [claro, oscuro] = [luz(texto), luz(fondo)]
    expect((claro + 0.05) / (oscuro + 0.05)).toBeGreaterThan(4.5)
  })
})
