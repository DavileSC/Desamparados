import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import { useState } from 'react'
import FichaCenso from '../FichaCenso'
import type { Apartado } from '../apartados'

const activa = {
  id: 42, nombre: 'Rocío', apellidos: 'Gómez Marín', dni: '20000001R',
  fechaNacimiento: '1985-04-12T00:00:00.000Z', email: 'demo.1@ejemplo.invalido', telefono: '600111222',
  activo: true, numeroHermano: 118, fechaAlta: '2019-02-10T00:00:00.000Z', fechaBaja: null,
  esTitular: true, tieneTunicaPropia: false, boletin: false, autorizaImagen: false,
}
const deBaja = { ...activa, activo: false, numeroHermano: null, fechaBaja: '2024-05-10T00:00:00.000Z' }
const pendiente = { ...activa, activo: false, numeroHermano: null, fechaBaja: null }

type Llamada = { url: string; metodo: string; cuerpo: unknown }

function servidor(manejar: (url: string, metodo: string) => unknown) {
  const llamadas: Llamada[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    const metodo = init.method ?? 'GET'
    llamadas.push({ url: String(url), metodo, cuerpo: init.body instanceof FormData ? init.body : init.body ? JSON.parse(init.body as string) : undefined })
    return new Response(JSON.stringify(await manejar(String(url), metodo)), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  return llamadas
}

function Ficha({ puedeGestionar, onCambioDeEstado, escritorio }: { puedeGestionar: boolean; onCambioDeEstado: () => void; escritorio: boolean }) {
  const [apartado, setApartado] = useState<Apartado | null>('personales')
  return (
    <FichaCenso
      id={42} puedeGestionar={puedeGestionar} volver="" enlace={(id) => `?ficha=${id}`} onCerrar={vi.fn()} onCambioDeEstado={onCambioDeEstado}
      escritorio={escritorio} alto={null} apartado={apartado} onApartado={setApartado}
    />
  )
}

const montar = (puedeGestionar = true, onCambioDeEstado = vi.fn(), escritorio = true) => {
  renderWithProviders(<Ficha puedeGestionar={puedeGestionar} onCambioDeEstado={onCambioDeEstado} escritorio={escritorio} />)
  return onCambioDeEstado
}

afterEach(() => { vi.unstubAllGlobals() })

describe('FichaCenso: baja y reactivación en la cabecera', () => {
  it('una ficha activa tiene «Dar de baja» junto a «Editar ficha»: pide fecha y motivo, da la baja y recarga la ficha y el censo', async () => {
    const user = userEvent.setup()
    let fichaActual: unknown = activa
    const llamadas = servidor((_url, metodo) => (metodo === 'DELETE' ? { message: 'Rocío Gómez Marín dado de baja.' } : fichaActual))
    const alCambiar = montar()
    expect(await screen.findByRole('link', { name: /Editar Rocío/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))

    const dialogo = screen.getByRole('dialog', { name: /dar de baja a rocío/i })
    fireEvent.change(within(dialogo).getByLabelText('Fecha de baja'), { target: { value: '2026-01-20' } })
    // Sin motivo no se puede dar la baja.
    expect(within(dialogo).getByRole('button', { name: 'Dar de baja' })).toBeDisabled()
    await user.click(within(dialogo).getByRole('combobox', { name: 'Motivo' }))
    await user.click(await screen.findByRole('option', { name: 'Impago de cuotas' }))
    fichaActual = deBaja
    await user.click(within(dialogo).getByRole('button', { name: 'Dar de baja' }))

    expect(await screen.findByText('Rocío Gómez Marín dado de baja.')).toBeInTheDocument()
    const bajas = llamadas.filter((l) => l.metodo === 'DELETE')
    expect(bajas).toHaveLength(1)
    expect(bajas[0].url).toContain('/hermanos/admin/42/baja')
    expect(bajas[0].cuerpo).toEqual({ fechaBaja: '2026-01-20', motivo: 'IMPAGO' })
    expect(alCambiar).toHaveBeenCalledTimes(1)
    // La ficha recargada ya está de baja: ahora se ofrece reactivar.
    expect(await screen.findByRole('button', { name: 'Reactivar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
  })

  it('una ficha de baja tiene «Reactivar», que pregunta antes', async () => {
    const user = userEvent.setup()
    const llamadas = servidor((_url, metodo) => (metodo === 'POST' ? { message: 'Hermano reactivado. Número nuevo: 301.' } : deBaja))
    const alCambiar = montar()
    await user.click(await screen.findByRole('button', { name: 'Reactivar' }))
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false)

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reactivar' }))
    expect(await screen.findByText(/Número nuevo: 301/)).toBeInTheDocument()
    expect(llamadas.find((l) => l.metodo === 'POST')!.url).toContain('/hermanos/admin/42/reactivar')
    expect(alCambiar).toHaveBeenCalledTimes(1)
  })

  it('una solicitud pendiente no tiene ni baja ni reactivar: se atiende desde Solicitudes', async () => {
    servidor(() => pendiente)
    montar()
    await screen.findByRole('link', { name: /Editar Rocío/ })
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reactivar' })).not.toBeInTheDocument()
  })

  it('quien no gestiona el censo no ve ningún botón', async () => {
    servidor(() => activa)
    montar(false)
    await screen.findByText(/Gómez Marín, Rocío/)
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Editar/ })).not.toBeInTheDocument()
  })
})

describe('FichaCenso: la foto y la partida', () => {
  const conDocumentos = { ...activa, foto: 'abc.webp', certificadoBautismo: 'def.pdf' }

  it('si están, la foto se amplía al pulsarla y la partida se abre', async () => {
    const user = userEvent.setup()
    servidor(() => conDocumentos)
    montar()
    expect(await screen.findByText('Partida de bautismo subida')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver la partida de bautismo de Rocío Gómez Marín' })).toHaveAttribute('href', expect.stringContaining('/upload/private/def.pdf'))
    await user.click(screen.getByRole('button', { name: 'Ver en grande la foto de Rocío Gómez Marín' }))
    expect(within(await screen.findByRole('dialog')).getByRole('img', { name: 'Foto de Rocío Gómez Marín' })).toHaveAttribute('src', expect.stringContaining('/upload/private/abc.webp'))
  })

  it('si faltan, lo dice, y quien solo mira no puede subirlas', async () => {
    servidor(() => activa)
    montar(false)
    expect(await screen.findByText('Falta la partida de bautismo')).toBeInTheDocument()
    expect(screen.getByText('Sin foto')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /subir/i })).not.toBeInTheDocument()
  })

  it('una foto que no carga deja el hueco, no la imagen rota', async () => {
    servidor(() => conDocumentos)
    montar()
    const boton = await screen.findByRole('button', { name: /ver en grande la foto/i })
    fireEvent.error(boton.querySelector('img')!)
    expect(await screen.findByRole('button', { name: /la foto no se puede abrir/i })).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
  })

  it('subir la partida la manda a su ruta y la ficha la enseña sin recargar', async () => {
    const user = userEvent.setup()
    const llamadas = servidor((_url, metodo) => (metodo === 'PUT' ? { message: 'Documento guardado', data: { certificadoBautismo: 'nueva.pdf' } } : activa))
    montar()
    await user.click(await screen.findByRole('button', { name: /subir la partida/i }))
    await user.upload(screen.getByLabelText(/fichero: partida/i), new File(['%PDF'], 'partida.pdf', { type: 'application/pdf' }))
    const ver = await screen.findByRole('link', { name: /ver la partida/i })
    expect(ver).toHaveAttribute('href', expect.stringContaining('nueva.pdf'))
    expect(ver).toHaveFocus()
    expect(screen.getByText('Partida de bautismo guardada.')).toBeInTheDocument()
    const envio = llamadas.find((l) => l.metodo === 'PUT')!
    expect(envio.url).toContain('/hermanos/admin/42/certificado-bautismo')
    expect((envio.cuerpo as FormData).get('certificadoBautismo')).toBeInstanceOf(File)
  })

  it('un fichero que no vale se dice y no se manda', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const llamadas = servidor(() => activa)
    montar()
    await screen.findByText('Sin foto')
    await user.upload(screen.getByLabelText(/fichero: foto/i), new File(['x'], 'foto.gif', { type: 'image/gif' }))
    expect(await screen.findByText('La foto: tiene que ser JPG o PNG.')).toBeInTheDocument()
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false)
  })
})

describe('FichaCenso: los apartados', () => {
  it('las pestañas se recorren con las flechas y cambian los datos', async () => {
    const user = userEvent.setup()
    servidor(() => activa)
    montar()
    await user.click(await screen.findByRole('tab', { name: 'Personales' }))
    expect(within(screen.getByRole('tabpanel', { name: 'Personales' })).getByText('20000001R')).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(within(await screen.findByRole('tabpanel', { name: 'Contacto' })).getByText('600111222')).toBeInTheDocument()
  })

  it('en el móvil son desplegables, y abrir uno cierra el otro', async () => {
    const user = userEvent.setup()
    servidor(() => activa)
    montar(true, vi.fn(), false)
    expect(await screen.findByRole('button', { name: 'Personales' })).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Contacto' }))
    expect(screen.getByRole('button', { name: 'Contacto' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Personales' })).toHaveAttribute('aria-expanded', 'false')
  })
})
