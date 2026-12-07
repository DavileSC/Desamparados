import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useSeguirAlMover } from '../useSeguirAlMover'

// Una lista por posición, como las paradas o los puestos: el contenido cambia
// de fila y lo que hay que seguir es la fila a la que llega.
function Lista() {
  const [nombres, setNombres] = useState(['Uno', 'Dos', 'Tres'])
  const { fila, seguir } = useSeguirAlMover<number>()
  const mover = (i: number, salto: -1 | 1) => {
    const copia = [...nombres]
    ;[copia[i], copia[i + salto]] = [copia[i + salto], copia[i]]
    setNombres(copia)
    seguir(i + salto)
  }
  return (
    <ol>
      {nombres.map((n, i) => (
        <li key={i} ref={fila(i)} data-testid={`fila-${i}`}>
          {n}
          <button type="button" aria-label={`Subir ${n}`} disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
          <button type="button" aria-label={`Bajar ${n}`} disabled={i === nombres.length - 1} onClick={() => mover(i, 1)}>↓</button>
        </li>
      ))}
    </ol>
  )
}

afterEach(() => vi.restoreAllMocks())

describe('la pantalla sigue a lo que se mueve con las flechas', () => {
  it('trae a la vista la fila a la que llega y deja el foco en la misma flecha', () => {
    const vistas: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { vistas.push(this) })
    render(<Lista />)
    const bajar = screen.getByRole('button', { name: 'Bajar Uno' })
    bajar.focus()
    fireEvent.click(bajar)
    expect(vistas).toEqual([screen.getByTestId('fila-1')])
    // Se puede seguir bajando el mismo sin buscar la flecha otra vez.
    expect(screen.getByRole('button', { name: 'Bajar Uno' })).toHaveFocus()
  })

  it('al llegar al final, la flecha se apaga y el foco pasa a la otra', () => {
    Element.prototype.scrollIntoView = vi.fn()
    render(<Lista />)
    const bajar = screen.getByRole('button', { name: 'Bajar Dos' })
    bajar.focus()
    fireEvent.click(bajar)
    expect(screen.getByRole('button', { name: 'Bajar Dos' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Subir Dos' })).toHaveFocus()
  })
})
