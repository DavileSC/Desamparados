import { describe, it, expect } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../../test/test-utils'
import CabeceraASangre from '../CabeceraASangre'
import { cejaDePagina, posicionDeFoco, srcSetDeCabecera } from '../cabecera'
import CATALOGO from '../../../../../shared/paginas-publicas.json'
import POR_DEFECTO from '../../../../../shared/contenido-por-defecto.json'
import type { PaginaDeBloques } from '../../../lib/api/contenido'

describe('cejaDePagina', () => {
  it('dice dónde está la página en el menú, de fuera adentro', () => {
    expect(cejaDePagina('patrimonio', 'Patrimonio')).toEqual(['Corporación', 'Sábado de Pasión'])
    expect(cejaDePagina('caridad', 'Caridad')).toEqual(['Corporación', 'Nuestros fines'])
  })

  it('una página que no sale en el menú toma la ceja de la que cuelga, con ella dentro', () => {
    expect(cejaDePagina('rosario', 'Rosario')).toEqual(['Corporación', 'Cultos'])
    expect(cejaDePagina('rosario', 'Rosario', { '/cultos': 'Nuestros cultos' })).toEqual(['Corporación', 'Nuestros cultos'])
  })

  it('con los nombres del menú que se pusieron en el CMS, como en la barra', () => {
    const nombres = { '/nuestros-fines': 'Los fines', '/corporacion': 'No vale' }
    expect(cejaDePagina('vida', 'Vida', nombres)).toEqual(['Corporación', 'Los fines'])
  })

  it('no repite una sección que se llama como la página, y las de primer nivel no llevan', () => {
    expect(cejaDePagina('publicaciones', 'Publicaciones')).toEqual([])
    expect(cejaDePagina('contacto', 'Contacto')).toEqual([])
  })

  it('las demás páginas sí la llevan: están dentro de una sección del menú', () => {
    const sinCeja = CATALOGO.paginas
      .filter((p) => !['contacto', 'publicaciones', 'sagrada-titular'].includes(p.slug))
      .filter((p) => cejaDePagina(p.slug, p.nombre).length === 0)
    expect(sinCeja.map((p) => p.slug)).toEqual([])
  })
})

describe('posicionDeFoco', () => {
  it('mide con la caja contenedora y acota los dos ejes para no dejar hueco', () => {
    const p = posicionDeFoco({ x: 62, y: 28 }, 0.75, '94px')
    const [x, y] = [p.slice(0, p.indexOf(') ') + 1), p.slice(p.indexOf(') ') + 2)]
    expect(x).toBe('clamp(100cqw - max(100cqw, 100cqh / 0.75), 50cqw - 0.62 * max(100cqw, 100cqh / 0.75), 0px)')
    expect(y).toBe('clamp(100cqh - max(100cqh, 100cqw * 0.75), 94px + 0.35 * (100cqh - 94px) - 0.28 * max(100cqh, 100cqw * 0.75), 0px)')
  })

  it('sin barra que tape, el foco va al tercio de arriba de toda la banda', () => {
    expect(posicionDeFoco({ x: 50, y: 50 }, 1, '0px')).toContain('0px + 0.35 * (100cqh - 0px)')
  })
})

describe('fotos de partida', () => {
  it('toda página nace sin foto de cabecera (es de cada instalación), pero con su encuadre', () => {
    // El contenido de partida es neutro: la foto la sube cada corporación, o
    // llega con la semilla de su instalación. El encuadre sí tiene que estar:
    // al mezclar, el servidor descarta las claves que el de partida no trae,
    // y sin él no se podría guardar el de la foto que se suba.
    for (const { slug } of CATALOGO.paginas) {
      const { cabecera } = (POR_DEFECTO as unknown as Record<string, PaginaDeBloques>)[slug]
      expect(cabecera.foto, slug).toBe('')
      expect(cabecera.encuadre, slug).toBeGreaterThanOrEqual(0)
    }
  })

  it('las del repositorio llevan su copia de 1000 px; las subidas, no', () => {
    expect(srcSetDeCabecera('/images/cabeceras/cera.webp')).toBe('/images/cabeceras/cera-1000.webp 1000w, /images/cabeceras/cera.webp 2000w')
    expect(srcSetDeCabecera('/storage/public/abc.jpg')).toBeUndefined()
  })
})

describe('CabeceraASangre', () => {
  const props = {
    titulo: 'Enseres',
    subtitulo: 'El patrimonio del Grupo Parroquial, pieza a pieza.',
    foto: '/images/cabeceras/insignias-de-noche.webp',
    fotoAlt: 'Banderines del cortejo, de noche',
    encuadre: 45,
    ceja: ['Corporación', 'Sábado de Pasión'],
  }

  it('pinta ceja, título como h1, subtítulo y la foto con su descripción y encuadre', () => {
    renderWithProviders(<CabeceraASangre {...props} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Enseres' })).toBeInTheDocument()
    expect(screen.getByText('Corporación · Sábado de Pasión')).toBeInTheDocument()
    expect(screen.getByText(props.subtitulo)).toBeInTheDocument()
    const foto = screen.getByAltText(props.fotoAlt)
    expect(foto).toHaveAttribute('srcset', expect.stringContaining('insignias-de-noche-1000.webp'))
    expect(getComputedStyle(foto).objectPosition).toBe('50% 45%')
  })

  it('con foco, la foto se recorta con él una vez conocida su proporción; antes, con el encuadre', () => {
    renderWithProviders(<CabeceraASangre {...props} foco={{ x: 62, y: 28 }} />)
    const foto = screen.getByAltText(props.fotoAlt)
    expect(getComputedStyle(foto).objectPosition).toBe('50% 45%')
    // jsdom no decodifica imágenes: se le da el tamaño que traería el navegador.
    Object.defineProperty(foto, 'naturalWidth', { value: 1920 })
    Object.defineProperty(foto, 'naturalHeight', { value: 1440 })
    fireEvent.load(foto)
    const posicion = getComputedStyle(foto).objectPosition
    expect(posicion).toContain('0.62')
    expect(posicion).toContain('0.28')
    expect(posicion).toContain('cqh')
  })

  it('sin descripción, la foto es adorno; sin foto, no hay imagen rota', () => {
    const { rerender } = renderWithProviders(<CabeceraASangre {...props} fotoAlt="" />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    rerender(<CabeceraASangre {...props} foto="" />)
    expect(document.querySelector('img')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Enseres' })).toBeInTheDocument()
  })
})
