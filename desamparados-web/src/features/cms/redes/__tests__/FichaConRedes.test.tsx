import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TemaCmsProvider } from '../../../../app/temaCms'
import NoticiaEditPage from '../../NoticiaEditPage'
import type { NoticiaDeLaApi } from '../../../../lib/api/noticias'
import type { EstadoX } from '../../../../lib/api/x'
import type { PlantillaNoticia } from '../../../../lib/api/plantillasNoticia'

const FOTO = '/storage/public/0123456789abcdef0123456789abcdef.webp'

const borrador: NoticiaDeLaApi = {
  id: 9, slug: 'besamanos-2026', titulo: 'Besamanos de la Virgen', extracto: 'El domingo, todo el día.',
  contenido: '<p>Texto</p>', imagenUrl: FOTO, encuadreX: null, encuadreY: null,
  visible: false, fijada: false, fecha: '2026-12-01T00:00:00.000Z',
  igActiva: true, xActiva: true,
}
const publicadaYMandada: NoticiaDeLaApi = {
  ...borrador, id: 7, slug: 'cultos-2026', titulo: 'Cultos de diciembre', visible: true,
  instagramId: '1', instagramEnlace: 'https://www.instagram.com/p/abc/', instagramEl: '2026-11-30T10:00:00.000Z',
}

const conectada = { conectada: true, usuario: 'grupo_ig', caducaEl: null, conectadoEl: '2026-11-03T00:00:00.000Z', errorAlRenovar: null }
const conectadaX = { conectada: true, usuario: 'grupo_x', conectadoEl: '2026-11-08T00:00:00.000Z', errorDeClaves: null }
const sinCuentaX: EstadoX = { conectada: false, usuario: null, conectadoEl: null, errorDeClaves: null }

const PLANTILLAS: PlantillaNoticia[] = [{
  id: 1, nombre: 'Agenda', etiqueta: '📆 AGENDA', uso: 'Cultos y actos', orden: 1, igActiva: true, xActiva: false,
  webTitulo: '[Acto] el [día]', webExtracto: '[Cuándo].', webContenido: '<p>En [lugar].</p>',
  igTexto: '[Qué], [cuándo].', igHashtags: ['#Málaga'], xTexto: '[Qué].', xHashtags: [],
}]

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => { vi.unstubAllGlobals() })

function Listado() {
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso
  return <><h1>Archivo editorial</h1>{aviso && <p>{aviso}</p>}</>
}

interface Llamada { url: string; metodo: string; cuerpo: Record<string, unknown> | undefined }

/**
 * Un servidor que recuerda lo que se guarda, como el de verdad: tras publicar,
 * la ficha se vuelve a leer y tiene que verse ya publicada y mandada.
 */
function montar(ruta: string, { cuentaX = conectadaX as EstadoX, falloInstagram = null as string | null, hashtags = ['#Málaga'] } = {}) {
  const noticias = new Map([borrador, publicadaYMandada].map((n) => [n.id, structuredClone(n)]))
  const llamadas: Llamada[] = []
  const listas = { hashtags: [...hashtags], emojis: [] as string[] }
  vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url)
    const metodo = init?.method ?? 'GET'
    const cuerpo = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined
    llamadas.push({ url: u, metodo, cuerpo })
    const responder = (r: Response) => Promise.resolve(r)
    if (u.endsWith('/instagram')) return responder(json(conectada))
    if (u.endsWith('/x')) return responder(json(cuentaX))
    if (u.endsWith('/redes/listas')) return responder(json(listas))
    if (u.endsWith('/plantillas-noticia')) return responder(json(PLANTILLAS))
    if (u.endsWith('/redes/hashtags')) { listas.hashtags.push(String(cuerpo?.hashtag)); return responder(json(listas)) }
    const enRed = u.match(/\/(instagram|x)\/noticias\/(\d+)$/)
    if (enRed) {
      const n = noticias.get(Number(enRed[2]))!
      if (enRed[1] === 'instagram') {
        if (falloInstagram) return responder(json({ error: falloInstagram }, 502))
        Object.assign(n, { instagramId: '2', instagramEnlace: 'https://www.instagram.com/p/nueva/', instagramEl: '2026-12-01T10:00:00.000Z' })
        return responder(json({ instagramId: '2', instagramEnlace: n.instagramEnlace, instagramEl: n.instagramEl }))
      }
      Object.assign(n, { xId: '19', xEnlace: 'https://x.com/grupo_x/status/19', xEl: '2026-12-01T10:00:00.000Z' })
      return responder(json({ xId: '19', xEnlace: n.xEnlace, xEl: n.xEl }))
    }
    const unaNoticia = u.match(/\/news\/(?:admin\/)?(\d+)$/)
    if (unaNoticia) {
      const n = noticias.get(Number(unaNoticia[1]))
      if (!n) return responder(json({ error: 'Noticia no encontrada' }, 404))
      if (metodo === 'PUT') Object.assign(n, cuerpo)
      return responder(json(n))
    }
    if (u.endsWith('/news') && metodo === 'POST') {
      const nueva = { ...borrador, ...cuerpo, id: 50, slug: 'nueva-2026', fecha: '2026-12-01T00:00:00.000Z' } as NoticiaDeLaApi
      noticias.set(50, nueva)
      return responder(json(nueva))
    }
    return responder(json({ error: 'No encontrado' }, 404))
  }))
  const router = createMemoryRouter(
    [
      { path: '/cms/noticias', element: <Listado /> },
      { path: '/cms/noticias/nueva', element: <NoticiaEditPage /> },
      { path: '/cms/noticias/:id/editar', element: <NoticiaEditPage /> },
    ],
    { initialEntries: [ruta] },
  )
  render(<QueryClientProvider client={new QueryClient()}><HelmetProvider><TemaCmsProvider><RouterProvider router={router} /></TemaCmsProvider></HelmetProvider></QueryClientProvider>)
  const ultima = (filtro: (l: Llamada) => boolean) => llamadas.filter(filtro).at(-1)
  return { llamadas, ultima, router }
}

const pestana = (nombre: string) => screen.findByRole('tab', { name: nombre })

describe('la ficha con Web, Instagram y X', () => {
  it('una nueva marca las redes con cuenta conectada, y el botón dice adónde va', async () => {
    montar('/cms/noticias/nueva', { cuentaX: sinCuentaX })
    expect(await pestana('Noticia (web)')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('checkbox', { name: 'Publicar en Instagram' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Publicar en X' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'La web va siempre' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Publicar en la web e Instagram' })).toBeInTheDocument()
  })

  it('desmarcar una red la tacha y la quita del botón; desde su pestaña se vuelve a marcar', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/9/editar')
    expect(await screen.findByRole('button', { name: 'Publicar en la web, Instagram y X' })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Publicar en X' }))
    expect(screen.getByRole('button', { name: 'Publicar en la web e Instagram' })).toBeInTheDocument()

    await user.click(await pestana('X'))
    expect(screen.getByText('No se publica en X')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Publicar también en X' }))
    expect(screen.getByRole('textbox', { name: 'Texto del post de X' })).toHaveValue('Besamanos de la Virgen')
  })

  it('lo preparado en Instagram se guarda con la noticia, aunque luego se desmarque', async () => {
    const user = userEvent.setup()
    const { ultima } = montar('/cms/noticias/9/editar')
    await user.click(await pestana('Instagram'))
    const texto = screen.getByRole('textbox', { name: 'Texto de la publicación de Instagram' })
    // Sin tocar, propone el título, el extracto y el enlace del perfil.
    expect(texto).toHaveValue('Besamanos de la Virgen\n\nEl domingo, todo el día.\n\nLa noticia completa, en el enlace de nuestro perfil.')
    await user.clear(texto)
    await user.type(texto, '📆 AGENDA')
    await user.click(screen.getByRole('button', { name: '#Málaga' }))
    await user.click(screen.getByRole('button', { name: 'Cuadrada, 1:1' }))
    await user.click(screen.getByRole('checkbox', { name: 'Publicar en Instagram' }))
    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }))

    await screen.findByText(/borrador guardado/i)
    expect(ultima((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
      igActiva: false, igTexto: '📆 AGENDA', igHashtags: ['#Málaga'], igRecorte: 'cuadrada', visible: false,
    })
  })

  it('un hashtag nuevo se limpia con Intro y, marcado para otras veces, se guarda en la lista', async () => {
    const user = userEvent.setup()
    const { ultima } = montar('/cms/noticias/9/editar')
    await user.click(await pestana('Instagram'))
    await user.type(screen.getByRole('textbox', { name: 'Añadir hashtag en hashtags' }), '  ##Semana Santa!{Enter}')
    expect(await screen.findByRole('button', { name: '#SemanaSanta' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(ultima((l) => l.url.endsWith('/redes/hashtags'))?.cuerpo).toEqual({ hashtag: '#SemanaSanta' }))
    // Va al final del pie, en su línea.
    expect(within(screen.getByTestId('vista-instagram')).getByText(/#SemanaSanta$/)).toBeInTheDocument()
  })

  it('un post de X de más de 280 no deja publicar, y se dice por qué', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/9/editar')
    await user.click(await pestana('X'))
    const texto = screen.getByRole('textbox', { name: 'Texto del post de X' })
    await user.clear(texto)
    await user.click(texto)
    await user.paste('x'.repeat(260))
    expect(screen.getByRole('button', { name: 'Publicar en la web, Instagram y X' })).toBeDisabled()
    expect(screen.getByText(/^X: El texto mide 285/)).toBeInTheDocument()
  })

  it('«Copiar de Instagram» pone la etiqueta, « | » y el primer párrafo', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/9/editar')
    await user.click(await pestana('Instagram'))
    const ig = screen.getByRole('textbox', { name: 'Texto de la publicación de Instagram' })
    await user.clear(ig)
    await user.type(ig, '📆 AGENDA{Enter}{Enter}Besamanos el domingo.{Enter}{Enter}Os esperamos.')
    await user.click(await pestana('X'))
    await user.click(screen.getByRole('button', { name: 'Copiar de Instagram' }))
    expect(screen.getByRole('textbox', { name: 'Texto del post de X' })).toHaveValue('📆 AGENDA | Besamanos el domingo.')
  })

  it('publicar un borrador lo guarda, lo manda a Instagram y a X, y vuelve al listado', async () => {
    const user = userEvent.setup()
    const { llamadas } = montar('/cms/noticias/9/editar')
    await user.click(await screen.findByRole('button', { name: 'Publicar en la web, Instagram y X' }))
    const dialogo = screen.getByRole('dialog')
    expect(dialogo).toHaveTextContent('se mandará a Instagram y X')
    await user.click(within(dialogo).getByRole('button', { name: 'Publicar en la web, Instagram y X' }))

    expect(await screen.findByText('Noticia publicada en la web y mandada a Instagram y X.')).toBeInTheDocument()
    const orden = llamadas.filter((l) => l.metodo !== 'GET').map((l) => `${l.metodo} ${l.url.replace(/^.*\/api/, '')}`)
    expect(orden).toEqual(['PUT /news/9', 'POST /instagram/noticias/9', 'POST /x/noticias/9'])
    expect(llamadas.find((l) => l.url.endsWith('/instagram/noticias/9'))?.cuerpo).toEqual({ otraVez: false })
  })

  it('si Instagram falla, la web queda publicada, X se manda y la ficha dice qué ha pasado', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/9/editar', { falloInstagram: 'Instagram no lo ha aceptado: imagen muy pequeña' })
    await user.click(await screen.findByRole('button', { name: 'Publicar en la web, Instagram y X' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publicar en la web, Instagram y X' }))

    // De vuelta en la ficha, ya publicada y abierta por la pestaña que falló.
    expect(await screen.findByText(/No se ha podido mandar a Instagram: Instagram no lo ha aceptado/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Instagram' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled()
    expect(screen.getByText('No ha llegado')).toBeInTheDocument()
    expect(screen.getByText(/Mandada el 1 dic/)).toBeInTheDocument()
  })

  it('en una publicada ya mandada, la pestaña dice cuándo y deja mandarla otra vez', async () => {
    const user = userEvent.setup()
    const { ultima } = montar('/cms/noticias/7/editar')
    await user.click(await pestana('Instagram'))
    expect(screen.getByText('Mandada el 30 de noviembre de 2026.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver en Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/')
    await user.click(screen.getByRole('button', { name: 'Mandar otra vez' }))
    const dialogo = screen.getByRole('dialog')
    expect(dialogo).toHaveTextContent('Saldrá en @grupo_ig al momento. La de antes se queda')
    await user.click(within(dialogo).getByRole('button', { name: 'Publicar en Instagram' }))

    expect(await screen.findByText('Mandada a Instagram.')).toBeInTheDocument()
    expect(ultima((l) => l.url.endsWith('/instagram/noticias/7'))?.cuerpo).toEqual({ otraVez: true })
    // Sin cambios en la ficha, no se guarda nada antes de mandar.
    expect(ultima((l) => l.metodo === 'PUT')).toBeUndefined()
  })

  it('el emoji se elige buscando en español y entra donde está el cursor', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/9/editar')
    await user.click(await pestana('X'))
    const texto = screen.getByRole('textbox', { name: 'Texto del post de X' })
    await user.click(texto)
    // El cursor detrás de «Besamanos».
    ;(texto as HTMLTextAreaElement).setSelectionRange(9, 9)
    await user.click(screen.getByRole('button', { name: 'Poner un emoji en el post de X' }))
    await user.type(await screen.findByRole('textbox', { name: 'Buscar emoji' }), 'vela')
    await user.click(await screen.findByRole('button', { name: 'vela' }, { timeout: 15_000 }))
    expect(texto).toHaveValue('Besamanos🕯️ de la Virgen')
  }, 60_000)
})

describe('las plantillas en la ficha', () => {
  it('en una nueva, la de la web trae su texto y sus redes, y los huecos no dejan publicar', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/nueva')
    await user.click(await screen.findByRole('button', { name: 'Plantilla para la noticia' }))
    await user.click(await screen.findByRole('menuitem', { name: /Agenda/ }))

    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveValue('[Acto] el [día]')
    // Esta plantilla va a Instagram y no a X.
    expect(screen.getByRole('checkbox', { name: 'Publicar en Instagram' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Publicar en X' })).not.toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('Quedan 4 huecos por rellenar: [Acto], [día], [Cuándo] y [lugar].')
    expect(screen.getByRole('button', { name: 'Publicar en la web e Instagram' })).toBeDisabled()
  })

  it('la de Instagram pone la etiqueta en la primera línea y sus hashtags', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/9/editar')
    await user.click(await pestana('Instagram'))
    await user.click(screen.getByRole('button', { name: 'Plantilla para Instagram' }))
    await user.click(await screen.findByRole('menuitem', { name: /Agenda/ }))

    // Sin nada escrito (el texto era el propuesto), no pregunta.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Texto de la publicación de Instagram' })).toHaveValue('📆 AGENDA\n\n[Qué], [cuándo].')
    expect(screen.getByRole('button', { name: '#Málaga' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/^Instagram: Quedan 2 huecos/)).toBeInTheDocument()
  })

  it('con algo escrito pregunta antes de cambiarlo, y cancelar lo deja como estaba', async () => {
    const user = userEvent.setup()
    montar('/cms/noticias/9/editar')
    await user.click(await pestana('X'))
    const texto = screen.getByRole('textbox', { name: 'Texto del post de X' })
    await user.clear(texto)
    await user.type(texto, 'Mi texto')
    await user.click(screen.getByRole('button', { name: 'Plantilla para X' }))
    await user.click(await screen.findByRole('menuitem', { name: /Agenda/ }))

    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveTextContent('El texto y los hashtags de X se cambian')
    await user.click(within(dialogo).getByRole('button', { name: 'Volver' }))
    expect(texto).toHaveValue('Mi texto')
    // Mientras se cierra, el resto de la página sigue tapada para el lector de pantalla.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Plantilla para X' }))
    await user.click(await screen.findByRole('menuitem', { name: /Agenda/ }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Usar la plantilla' }))
    expect(texto).toHaveValue('📆 AGENDA | [Qué].')
  })
})
