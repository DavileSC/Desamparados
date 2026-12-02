import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../test/test-utils'
import HtmlConVideos from '../HtmlConVideos'
import { partirPorVideos } from '../../lib/partirPorVideos'

const VIDEO = '<figure data-video="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"><img src="/storage/public/portada.webp" alt="Traslado al besamanos"><figcaption>El año pasado</figcaption></figure>'

describe('partirPorVideos', () => {
  it('separa el texto de los vídeos, en su orden', () => {
    const trozos = partirPorVideos(`<p>Antes</p>${VIDEO}<h2>Después</h2><p>Fin</p>`)
    expect(trozos).toEqual([
      { tipo: 'html', html: '<p>Antes</p>' },
      { tipo: 'video', url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', portada: '/storage/public/portada.webp', titulo: 'Traslado al besamanos', pie: 'El año pasado' },
      { tipo: 'html', html: '<h2>Después</h2><p>Fin</p>' },
    ])
  })

  it('una foto con pie sigue siendo HTML', () => {
    const foto = '<figure><img src="/storage/public/a.webp" alt="A"><figcaption>Pie</figcaption></figure>'
    expect(partirPorVideos(foto)).toEqual([{ tipo: 'html', html: foto }])
  })
})

describe('HtmlConVideos', () => {
  it('no carga YouTube hasta que se pulsa el play', async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(<HtmlConVideos html={`<p>Texto</p>${VIDEO}`} />)

    expect(screen.getByText('Texto')).toBeInTheDocument()
    expect(screen.getByText('El año pasado')).toBeInTheDocument()
    expect(container.querySelector('iframe')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Ver el vídeo: Traslado al besamanos' }))
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1')
  })
})
