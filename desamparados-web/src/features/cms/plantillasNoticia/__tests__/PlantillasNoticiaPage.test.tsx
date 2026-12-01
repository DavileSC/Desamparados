import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TemaCmsProvider } from '../../../../app/temaCms'
import PlantillasNoticiaPage from '../PlantillasNoticiaPage'
import type { PlantillaNoticia } from '../../../../lib/api/plantillasNoticia'

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const agenda: PlantillaNoticia = {
  id: 1, nombre: 'Agenda', etiqueta: '📆 AGENDA', uso: 'Cultos y actos', orden: 1, igActiva: true, xActiva: true,
  webTitulo: '[Acto] el [día]', webExtracto: '[Cuándo].', webContenido: '<p>En [lugar].</p>',
  igTexto: '[Qué], [cuándo].', igHashtags: [], xTexto: '[Qué].', xHashtags: [],
}
const comunicado: PlantillaNoticia = { ...agenda, id: 2, nombre: 'Comunicado oficial', etiqueta: 'ℹ️ COMUNICADO OFICIAL', orden: 2, xActiva: false }

interface Llamada { url: string; metodo: string; cuerpo: Record<string, unknown> | undefined }

afterEach(() => { vi.unstubAllGlobals() })

function montar() {
  const plantillas = [structuredClone(agenda), structuredClone(comunicado)]
  let listas = { hashtags: ['#Uno'], emojis: ['📆'] }
  const llamadas: Llamada[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url)
    const metodo = init?.method ?? 'GET'
    const cuerpo = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined
    llamadas.push({ url: u, metodo, cuerpo })
    if (u.endsWith('/redes/listas')) {
      if (metodo === 'PUT') listas = cuerpo as typeof listas
      return Promise.resolve(json(listas))
    }
    if (u.endsWith('/plantillas-noticia') && metodo === 'GET') return Promise.resolve(json(plantillas))
    if (u.endsWith('/plantillas-noticia') && metodo === 'POST') {
      const nueva = { ...cuerpo, id: 3, orden: 3 } as unknown as PlantillaNoticia
      plantillas.push(nueva)
      return Promise.resolve(json(nueva, 201))
    }
    const una = u.match(/\/plantillas-noticia\/(\d+)$/)
    if (una && metodo === 'PUT') {
      const p = plantillas.find((x) => x.id === Number(una[1]))!
      Object.assign(p, cuerpo)
      return Promise.resolve(json(p))
    }
    return Promise.resolve(json({ error: 'No encontrado' }, 404))
  }))
  const router = createMemoryRouter([{ path: '/cms/plantillas-noticia', element: <PlantillasNoticiaPage /> }], { initialEntries: ['/cms/plantillas-noticia'] })
  render(<QueryClientProvider client={new QueryClient()}><HelmetProvider><TemaCmsProvider><RouterProvider router={router} /></TemaCmsProvider></HelmetProvider></QueryClientProvider>)
  return { llamadas, ultima: (f: (l: Llamada) => boolean) => llamadas.filter(f).at(-1) }
}

describe('Plantillas de noticias', () => {
  it('abre la primera y guarda lo cambiado', async () => {
    const user = userEvent.setup()
    const { ultima } = montar()
    const nombre = await screen.findByRole('textbox', { name: 'Nombre' })
    expect(nombre).toHaveValue('Agenda')
    expect(screen.getByRole('button', { name: 'Guardar la plantilla' })).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: 'X' }))
    const etiqueta = screen.getByRole('textbox', { name: 'Etiqueta de redes' })
    await user.clear(etiqueta)
    await user.type(etiqueta, '📆 CULTOS')
    expect(screen.getByText('Delante va «📆 CULTOS | ». El enlace a la noticia se añade solo al final.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar la plantilla' }))

    expect(await screen.findByText(/Plantilla «Agenda» guardada/)).toBeInTheDocument()
    expect(ultima((l) => l.metodo === 'PUT' && l.url.endsWith('/plantillas-noticia/1'))?.cuerpo).toMatchObject({ etiqueta: '📆 CULTOS', xActiva: false, igTexto: '[Qué], [cuándo].' })
  })

  it('cambiar de plantilla con cambios sin guardar pregunta antes', async () => {
    const user = userEvent.setup()
    montar()
    await user.type(await screen.findByRole('textbox', { name: 'Para qué sirve' }), ' y más')
    await user.click(screen.getByRole('button', { name: /Comunicado oficial/ }))
    const dialogo = await screen.findByRole('dialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Cambiar sin guardar' }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Comunicado oficial'))
  })

  it('una nueva se crea con su nombre', async () => {
    const user = userEvent.setup()
    const { ultima } = montar()
    await user.click(await screen.findByRole('button', { name: '+ Nueva plantilla' }))
    await user.type(screen.getByRole('textbox', { name: 'Nombre' }), 'Necrológica')
    await user.click(screen.getByRole('button', { name: 'Guardar la plantilla' }))
    expect(await screen.findByText(/Plantilla «Necrológica» guardada/)).toBeInTheDocument()
    expect(ultima((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({ nombre: 'Necrológica', igActiva: true, xActiva: true, igHashtags: [] })
  })

  it('los hashtags de siempre se añaden limpios y se quitan, y se guardan al momento', async () => {
    const user = userEvent.setup()
    const { ultima } = montar()
    await user.type(await screen.findByRole('textbox', { name: 'Añadir un hashtag de siempre' }), 'Semana Santa{Enter}')
    await waitFor(() => expect(ultima((l) => l.metodo === 'PUT' && l.url.endsWith('/redes/listas'))?.cuerpo).toEqual({ hashtags: ['#Uno', '#SemanaSanta'], emojis: ['📆'] }))
    const ficha = (await screen.findAllByText('#Uno')).find((el) => el.closest('[aria-labelledby="hashtags-del-grupo"]'))!.closest('.MuiChip-root') as HTMLElement
    await user.click(within(ficha).getByTestId('CancelIcon'))
    await waitFor(() => expect(ultima((l) => l.metodo === 'PUT' && l.url.endsWith('/redes/listas'))?.cuerpo).toEqual({ hashtags: ['#SemanaSanta'], emojis: ['📆'] }))
  })
})
