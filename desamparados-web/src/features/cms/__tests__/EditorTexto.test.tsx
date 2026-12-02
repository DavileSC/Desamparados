import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../test/test-utils'
import EditorTexto from '../EditorTexto'
import { ETIQUETAS_PERMITIDAS } from '../../../lib/limpiarHtml'

describe('EditorTexto', () => {
  it('pinta el contenido que recibe, ya maquetado y no como etiquetas sueltas', async () => {
    renderWithProviders(<EditorTexto valor="<h2>Besapiés</h2><p>El <strong>sábado</strong>.</p>" onCambio={() => {}} />)

    const cuerpo = await screen.findByRole('textbox', { name: /contenido/i })
    await waitFor(() => {
      expect(cuerpo.querySelector('h2')?.textContent).toBe('Besapiés')
      expect(cuerpo.querySelector('strong')?.textContent).toBe('sábado')
    })
    // Lo que se ve es el texto, no el marcado.
    expect(cuerpo.textContent).not.toContain('<strong>')
  })

  it('ofrece los botones de formato en vez de pedir etiquetas a mano', async () => {
    renderWithProviders(<EditorTexto valor="<p>Hola</p>" onCambio={() => {}} />)

    for (const boton of ['Negrita', 'Cursiva', 'Subrayado', 'Título de sección', 'Lista', 'Lista numerada', 'Cita', 'Enlace', 'Insertar foto']) {
      expect(await screen.findByRole('button', { name: boton })).toBeInTheDocument()
    }
  })

  it('escribir avisa con el HTML resultante', async () => {
    const user = userEvent.setup()
    const onCambio = vi.fn()
    renderWithProviders(<EditorTexto valor="<p></p>" onCambio={onCambio} />)

    const cuerpo = await screen.findByRole('textbox', { name: /contenido/i })
    await user.click(cuerpo)
    await user.keyboard('Cultos')

    await waitFor(() => {
      expect(onCambio).toHaveBeenCalled()
      expect(onCambio.mock.calls.at(-1)![0]).toContain('Cultos')
    })
  })

  it('solo produce etiquetas que el saneado del servidor deja pasar', async () => {
    const user = userEvent.setup()
    const onCambio = vi.fn()
    renderWithProviders(<EditorTexto valor="<p>Texto</p>" onCambio={onCambio} />)

    const cuerpo = await screen.findByRole('textbox', { name: /contenido/i })
    await user.click(cuerpo)
    await user.keyboard('{Control>}a{/Control}')
    await user.click(screen.getByRole('button', { name: /negrita/i }))

    await waitFor(() => expect(onCambio).toHaveBeenCalled())
    const html = onCambio.mock.calls.at(-1)![0] as string
    const etiquetas = [...html.matchAll(/<([a-z][a-z0-9]*)/gi)].map((m) => m[1].toLowerCase())
    expect(etiquetas.length).toBeGreaterThan(0)
    for (const etiqueta of etiquetas) {
      expect(ETIQUETAS_PERMITIDAS, `el editor ha producido <${etiqueta}>, que el servidor borraría`).toContain(etiqueta)
    }
  })
})

describe('vacío es vacío', () => {
  // Un editor sin nada escrito devuelve «<p></p>», que tiene longitud y pasaría
  // por contenido: se guardaría una noticia con el cuerpo en blanco sin que
  // ninguna validación protestara.
  it('borrar todo lo escrito avisa con una cadena vacía, no con un párrafo hueco', async () => {
    const user = userEvent.setup()
    const onCambio = vi.fn()
    renderWithProviders(<EditorTexto valor="<p>Texto</p>" onCambio={onCambio} />)

    const cuerpo = await screen.findByRole('textbox', { name: /contenido/i })
    await user.click(cuerpo)
    await user.keyboard('{Control>}a{/Control}{Backspace}')

    await waitFor(() => expect(onCambio).toHaveBeenCalled())
    expect(onCambio.mock.calls.at(-1)![0]).toBe('')
  })
})

describe('el editor completo de la noticia', () => {
  const VIDEO = '<figure data-video="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"><img src="/storage/public/portada.webp" alt="Traslado"><figcaption>Pie del vídeo</figcaption></figure>'
  const FOTO = '<figure><img src="/storage/public/foto.webp" alt="La Virgen"><figcaption>En su trono</figcaption></figure>'

  it('lleva la barra por grupos, sin colores, letras ni alineación', async () => {
    renderWithProviders(<EditorTexto valor="<p>Hola</p>" onCambio={() => {}} completo />)

    for (const boton of ['Deshacer', 'Negrita', 'Tachado', 'Lista', 'Cita', 'Enlace', 'Foto con pie', 'Vídeo', 'Tabla', 'Separador', 'Quitar formato', 'Buscar y reemplazar (Ctrl+F)', 'Pantalla completa']) {
      expect(await screen.findByRole('button', { name: boton })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Tipo de bloque: Párrafo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /color|alinear|tamaño/i })).toBeNull()
    // Se ve solo con sitio al lado del texto (una consulta de contenedor, que jsdom no calcula).
    expect(document.querySelector('nav[aria-label="Índice del texto"]')).not.toBeNull()
  })

  it('la ortografía es la del navegador, en español', async () => {
    renderWithProviders(<EditorTexto valor="<p>Hola</p>" onCambio={() => {}} completo />)
    const cuerpo = await screen.findByRole('textbox', { name: /contenido/i })
    expect(cuerpo).toHaveAttribute('spellcheck', 'true')
    expect(cuerpo).toHaveAttribute('lang', 'es')
  })

  it('el vídeo y la foto con pie salen tal como entraron, listos para el saneado', async () => {
    const user = userEvent.setup()
    const onCambio = vi.fn()
    renderWithProviders(<EditorTexto valor={`<p>Texto</p>${VIDEO}${FOTO}`} onCambio={onCambio} completo />)

    expect(await screen.findByText('YouTube · se carga al pulsar')).toBeInTheDocument()
    const cuerpo = screen.getByRole('textbox', { name: /contenido/i })
    await user.click(cuerpo.querySelector('p')!)
    await user.keyboard('!')

    await waitFor(() => expect(onCambio).toHaveBeenCalled())
    const html = onCambio.mock.calls.at(-1)![0] as string
    expect(html).toContain(VIDEO)
    expect(html).toContain(FOTO)
    for (const etiqueta of [...html.matchAll(/<([a-z][a-z0-9]*)/gi)].map((m) => m[1].toLowerCase())) {
      expect(ETIQUETAS_PERMITIDAS).toContain(etiqueta)
    }
  })

  it('«/» abre el menú de insertar y lo escrito detrás lo filtra', async () => {
    const user = userEvent.setup()
    const onCambio = vi.fn()
    renderWithProviders(<EditorTexto valor="<p></p>" onCambio={onCambio} completo />)

    const cuerpo = await screen.findByRole('textbox', { name: /contenido/i })
    await user.click(cuerpo)
    await user.keyboard('/tab')

    const menu = await screen.findByRole('listbox', { name: 'Insertar' })
    expect(within(menu).getAllByRole('option').map((o) => o.textContent)).toEqual([expect.stringContaining('Tabla')])
    await user.keyboard('{Enter}')

    await waitFor(() => expect(onCambio.mock.calls.at(-1)![0]).toContain('<table'))
    expect(onCambio.mock.calls.at(-1)![0]).not.toContain('<p>/tab')
  })

  it('cuenta las palabras y el tiempo de lectura', async () => {
    renderWithProviders(<EditorTexto valor="<h2>Horario</h2><p>Misa a las diez en la parroquia</p>" onCambio={() => {}} completo />)
    expect(await screen.findByText('8 palabras · 1 min de lectura · 1 título')).toBeInTheDocument()
    expect(document.querySelector('nav[aria-label="Índice del texto"]')?.textContent).toContain('Horario')
  })
})
