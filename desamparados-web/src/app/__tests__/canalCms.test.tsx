import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import * as React from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CanalCmsProvider, useAlCambiar, useCanalConectado, useRecargaSilenciosa } from '../canalCms'
import { CLAVE_PANEL_HOY } from '../usePanelDeHoy'
import { EventSourceFalso, instalarEventSourceFalso } from '../../test/eventSourceFalso'

function Escucha({ tema, alCambiar }: { tema: 'hermanos' | 'inventario' | 'noticias' | 'mesa'; alCambiar: () => void }) {
  useAlCambiar(tema, alCambiar)
  return null
}
function Estado() {
  return <p>{useCanalConectado() ? 'con canal' : 'sin canal'}</p>
}

function montar(hijos: React.ReactNode) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const vista = render(<QueryClientProvider client={cliente}><CanalCmsProvider>{hijos}</CanalCmsProvider></QueryClientProvider>)
  return { cliente, ...vista }
}
const canal = () => EventSourceFalso.abiertos()[0]
const pasar = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))

beforeEach(() => { instalarEventSourceFalso() })
afterEach(() => { vi.unstubAllGlobals() })

describe('el canal en vivo del CMS', () => {
  it('abre una sola conexión a /cms/eventos con la cookie, aunque haya varias pantallas suscritas', () => {
    montar(<><Escucha tema="hermanos" alCambiar={() => {}} /><Escucha tema="mesa" alCambiar={() => {}} /></>)
    expect(EventSourceFalso.abiertos()).toHaveLength(1)
    expect(canal().url).toMatch(/\/cms\/eventos$/)
    expect(canal().init).toEqual({ withCredentials: true })
  })

  it('cada pantalla recibe solo los avisos de su tema', async () => {
    const hermanos = vi.fn()
    const mesa = vi.fn()
    montar(<><Escucha tema="hermanos" alCambiar={hermanos} /><Escucha tema="mesa" alCambiar={mesa} /></>)
    act(() => canal().emitir({ tema: 'hermanos' }))
    await waitFor(() => expect(hermanos).toHaveBeenCalledTimes(1))
    expect(mesa).not.toHaveBeenCalled()
  })

  it('una ráfaga de avisos del mismo tema es una sola recarga', async () => {
    const alCambiar = vi.fn()
    montar(<Escucha tema="mesa" alCambiar={alCambiar} />)
    act(() => { for (let i = 0; i < 5; i++) canal().emitir({ tema: 'mesa', que: 'cobro' }) })
    await pasar(400)
    expect(alCambiar).toHaveBeenCalledTimes(1)
  })

  it('ignora lo que no es un aviso conocido', async () => {
    const alCambiar = vi.fn()
    montar(<Escucha tema="mesa" alCambiar={alCambiar} />)
    act(() => {
      canal().onmessage?.(new MessageEvent('message', { data: 'no es json' }))
      canal().emitir({ tema: 'otra-cosa' })
    })
    await pasar(300)
    expect(alCambiar).not.toHaveBeenCalled()
  })

  it('hermanos y noticias invalidan también el panel del menú; inventario y mesa no', async () => {
    const { cliente } = montar(<Escucha tema="hermanos" alCambiar={() => {}} />)
    cliente.setQueryData(CLAVE_PANEL_HOY, { x: 1 })
    act(() => canal().emitir({ tema: 'inventario' }))
    await pasar(300)
    expect(cliente.getQueryState(CLAVE_PANEL_HOY)?.isInvalidated).toBe(false)
    act(() => canal().emitir({ tema: 'noticias' }))
    await waitFor(() => expect(cliente.getQueryState(CLAVE_PANEL_HOY)?.isInvalidated).toBe(true))
  })

  it('al reconectar tras un corte, todas las suscritas recargan una vez; sin corte, al abrir no', async () => {
    const hermanos = vi.fn()
    const inventario = vi.fn()
    montar(<><Escucha tema="hermanos" alCambiar={hermanos} /><Escucha tema="inventario" alCambiar={inventario} /><Estado /></>)
    act(() => canal().abrir())
    await pasar(300)
    expect(hermanos).not.toHaveBeenCalled()

    act(() => canal().caer())
    expect(screen.getByText('sin canal')).toBeInTheDocument()
    act(() => canal().abrir())
    expect(screen.getByText('con canal')).toBeInTheDocument()
    await waitFor(() => expect(hermanos).toHaveBeenCalledTimes(1))
    expect(inventario).toHaveBeenCalledTimes(1)
  })

  it('al desmontar cierra la conexión y deja de avisar', async () => {
    const alCambiar = vi.fn()
    const { unmount } = montar(<Escucha tema="mesa" alCambiar={alCambiar} />)
    const abierto = canal()
    unmount()
    expect(abierto.cerrado).toBe(true)
    expect(alCambiar).not.toHaveBeenCalled()
  })

  it('una pantalla que se desmonta deja de recibir avisos', async () => {
    const alCambiar = vi.fn()
    const { rerender, cliente } = montar(<Escucha tema="mesa" alCambiar={alCambiar} />)
    rerender(<QueryClientProvider client={cliente}><CanalCmsProvider><p>otra pantalla</p></CanalCmsProvider></QueryClientProvider>)
    act(() => canal().emitir({ tema: 'mesa' }))
    await pasar(300)
    expect(alCambiar).not.toHaveBeenCalled()
  })

  it('fuera del marco del CMS no hace nada y se da por conectado', () => {
    const alCambiar = vi.fn()
    render(<><Escucha tema="mesa" alCambiar={alCambiar} /><Estado /></>)
    expect(screen.getByText('con canal')).toBeInTheDocument()
    expect(EventSourceFalso.abiertos()).toHaveLength(0)
  })
})

describe('la recarga silenciosa', () => {
  /** Una pantalla que carga con useState + cargar(), como Hermanos: `cargando` solo es true en la carga de entrada. */
  function Pantalla({ pagina, leer }: { pagina: number; leer: (pagina: number) => Promise<string> }) {
    const [datos, setDatos] = useStateConCarga()
    const cargar = (vigente: () => boolean) => leer(pagina).then((d) => { if (vigente()) setDatos(d) })
    useRecargaSilenciosa('hermanos', cargar)
    return <p>{datos.cargando ? 'Cargando' : datos.texto}</p>
  }
  function useStateConCarga() {
    const [d, set] = React.useState({ cargando: false, texto: 'inicial' })
    return [d, (texto: string) => set({ cargando: false, texto })] as const
  }

  it('recarga sin pasar por «Cargando» y descarta la respuesta que llega con la página ya cambiada', async () => {
    const leer = vi.fn((pagina: number) => Promise.resolve(`página ${pagina}`))
    const cliente = new QueryClient()
    const envolver = (pagina: number) => (
      <QueryClientProvider client={cliente}><CanalCmsProvider><Pantalla pagina={pagina} leer={leer} /></CanalCmsProvider></QueryClientProvider>
    )
    const { rerender } = render(envolver(1))
    act(() => canal().emitir({ tema: 'hermanos' }))
    expect(await screen.findByText('página 1')).toBeInTheDocument()
    expect(screen.queryByText('Cargando')).not.toBeInTheDocument()

    // El aviso sale con la página 1 y, antes de que responda, el usuario pasa a la 2.
    let responder: (t: string) => void = () => {}
    leer.mockImplementationOnce(() => new Promise<string>((r) => { responder = r }))
    act(() => canal().emitir({ tema: 'hermanos' }))
    await waitFor(() => expect(leer).toHaveBeenCalledTimes(2))
    rerender(envolver(2))
    await act(async () => { responder('página 1 tardía') })
    expect(screen.queryByText('página 1 tardía')).not.toBeInTheDocument()
  })

  it('un fallo no se enseña ni rompe la pantalla', async () => {
    const leer = vi.fn(() => Promise.reject(new Error('sin red')))
    const cliente = new QueryClient()
    render(<QueryClientProvider client={cliente}><CanalCmsProvider><Pantalla pagina={1} leer={leer} /></CanalCmsProvider></QueryClientProvider>)
    act(() => canal().emitir({ tema: 'hermanos' }))
    await waitFor(() => expect(leer).toHaveBeenCalled())
    expect(screen.getByText('inicial')).toBeInTheDocument()
  })
})

