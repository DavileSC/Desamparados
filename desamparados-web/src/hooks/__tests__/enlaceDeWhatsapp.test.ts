import { describe, expect, it } from 'vitest'
import { enlaceDeWhatsapp } from '../useContacto'

describe('enlaceDeWhatsapp', () => {
  it('un móvil, se escriba como se escriba, va con el prefijo de España', () => {
    for (const telefono of ['644 900 167', '644900167', '+34 644 90 01 67', '0034644900167', '34644900167']) {
      expect(enlaceDeWhatsapp(telefono)).toBe('https://wa.me/34644900167')
    }
  })

  it('un fijo o nada no tiene WhatsApp', () => {
    expect(enlaceDeWhatsapp('952 123 456')).toBeNull()
    expect(enlaceDeWhatsapp(null)).toBeNull()
    expect(enlaceDeWhatsapp('')).toBeNull()
  })
})
