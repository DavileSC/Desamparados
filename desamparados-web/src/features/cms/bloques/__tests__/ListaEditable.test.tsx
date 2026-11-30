import { describe, it, expect, vi, afterEach } from 'vitest'
import { useState } from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import { FormularioCronologia } from '../formularios/cronologia'
import ListaEditable from '../formularios/ListaEditable'
import type { BloqueCronologia, HitoHistoria } from '../../../../lib/api/contenido'

afterEach(() => { vi.unstubAllGlobals() })

const hito = (titulo: string): HitoHistoria =>
  ({ periodo: '', etiqueta: '', titulo, relato: '', foto: { url: '', alt: '', pie: '' }, tono: 'ninguno' })

/**
 * Una subida que no contesta hasta que la prueba lo dice: es el rato en que
 * el editor sigue escribiendo, moviendo o quitando filas.
 */
function subidaEnEspera() {
  let contestar = () => {}
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolver) => {
    contestar = () => resolver(new Response(
      JSON.stringify({ data: { url: 'http://localhost:3001/storage/public/nueva.jpg', filename: 'nueva.jpg' } }),
      { status: 201, headers: { 'Content-Type': 'application/json' } },
    ))
  })))
  return { contestar: () => contestar() }
}

/**
 * El formulario como lo monta el constructor: su `onCambio` se queda con el
 * bloque del render en que se creó, que es justo lo que perdía lo escrito.
 */
function montarCronologia(hitos: HitoHistoria[]) {
  const ultimo: { bloque: BloqueCronologia } = { bloque: { tipo: 'cronologia', titulo: '', hitos } }
  function Cronologia() {
    const [bloque, setBloque] = useState(ultimo.bloque)
    return (
      <FormularioCronologia bloque={bloque} onCambio={(cambios) => {
        ultimo.bloque = { ...bloque, ...cambios }
        setBloque(ultimo.bloque)
      }} />
    )
  }
  renderWithProviders(<Cronologia />)
  return ultimo
}

const elegirFoto = (n: number) =>
  userEvent.upload(within(screen.getByRole('group', { name: `Foto del hito ${n}` })).getByLabelText(/subir foto/i),
    new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))

describe('ListaEditable con subidas en curso', () => {
  it('no pierde lo escrito en otra fila mientras sube la foto', async () => {
    const subida = subidaEnEspera()
    const ultimo = montarCronologia([hito('Uno'), hito('Dos')])

    await elegirFoto(1)
    await userEvent.type(screen.getByRole('textbox', { name: /título del hito 2/i }), ' y medio')
    subida.contestar()

    await vi.waitFor(() => expect(ultimo.bloque.hitos[0].foto.url).toBe('/storage/public/nueva.jpg'))
    expect(ultimo.bloque.hitos[1].titulo).toBe('Dos y medio')
  })

  it('la foto cae en su fila aunque se haya movido mientras subía', async () => {
    const subida = subidaEnEspera()
    const ultimo = montarCronologia([hito('Uno'), hito('Dos')])

    await elegirFoto(1)
    await userEvent.click(screen.getByRole('button', { name: /bajar: hito 1/i }))
    subida.contestar()

    await vi.waitFor(() => expect(ultimo.bloque.hitos[1].foto.url).toBe('/storage/public/nueva.jpg'))
    expect(ultimo.bloque.hitos.map((h) => h.titulo)).toEqual(['Dos', 'Uno'])
    expect(ultimo.bloque.hitos[0].foto.url).toBe('')
  })

  it('una fila quitada mientras subía su foto no vuelve', async () => {
    const subida = subidaEnEspera()
    const ultimo = montarCronologia([hito('Uno'), hito('Dos')])

    await elegirFoto(2)
    await userEvent.click(screen.getByRole('button', { name: /quitar: hito 2/i }))
    subida.contestar()

    // Se espera a que la subida termine del todo antes de mirar.
    await vi.waitFor(() => expect(screen.queryByText(/subiendo/i)).not.toBeInTheDocument())
    expect(ultimo.bloque.hitos.map((h) => h.titulo)).toEqual(['Uno'])
  })
})

describe('ListaEditable con cambios desde fuera', () => {
  /** Cada fila con un campo de estado propio: si la fila se rehace, se vacía. */
  function CampoPropio({ n }: { n: number }) {
    const [texto, setTexto] = useState('')
    return <input aria-label={`Nota ${n}`} value={texto} onChange={(e) => setTexto(e.target.value)} />
  }
  function Lista({ desdeFuera }: { desdeFuera: (actual: string[]) => string[] }) {
    const [elementos, setElementos] = useState(['a', 'b'])
    return (
      <>
        <ListaEditable elementos={elementos} onCambio={setElementos} nuevo={() => 'x'} nombre="Fila" maximo={9} minimo={0}
          pintar={(_, __, indice) => <CampoPropio n={indice + 1} />} />
        <button type="button" onClick={() => setElementos(desdeFuera)}>Desde fuera</button>
      </>
    )
  }

  it('lo que se añade al final por fuera deja las demás filas como estaban', async () => {
    renderWithProviders(<Lista desdeFuera={(actual) => [...actual, 'c']} />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Nota 1' }), 'hola')
    await userEvent.click(screen.getByRole('button', { name: 'Desde fuera' }))

    expect(screen.getByRole('textbox', { name: 'Nota 3' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Nota 1' })).toHaveValue('hola')
  })

  it('una lista que cambia de largo de otra forma (deshacer) rehace las filas', async () => {
    renderWithProviders(<Lista desdeFuera={() => ['b']} />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Nota 1' }), 'hola')
    await userEvent.click(screen.getByRole('button', { name: 'Desde fuera' }))

    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(screen.getByRole('textbox', { name: 'Nota 1' })).toHaveValue('')
  })
})
