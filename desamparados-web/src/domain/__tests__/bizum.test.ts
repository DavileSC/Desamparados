/** Cómo se limpia el Bizum que se escribe en el bloque de donativo, y el que nace del móvil de Secretaría. */
import { describe, expect, it } from 'vitest'
import { bizumValido, limpiarBizum } from '../bizum'
import { bloqueNuevo } from '../../features/cms/bloques/formularios'
import type { DatosDeContacto } from '../../lib/api/corporacion'

const conTelefono = (telefono: string | null) =>
  ({ secretaria: { horario: null, telefono, email: null } }) as DatosDeContacto

describe('Bizum de los donativos', () => {
  it('quita el prefijo de España, los espacios y los guiones', () => {
    expect(limpiarBizum('+34 644 90 01 67')).toBe('644900167')
    expect(limpiarBizum('0034-644-900-167')).toBe('644900167')
    expect(bizumValido('+34644900167')).toBe('644900167')
    expect(bizumValido('12 345')).toBe('12345')
  })

  it('no da por bueno un fijo ni un número a medias', () => {
    expect(bizumValido('952 123 456')).toBeNull()
    expect(bizumValido('64490')).toBe('64490')
    expect(bizumValido('6449001')).toBeNull()
    expect(bizumValido(null)).toBeNull()
  })

  it('un bloque nuevo nace con el móvil de Secretaría, y sin número si es un fijo', () => {
    expect(bloqueNuevo('donativo', conTelefono('644 90 01 67'))).toMatchObject({ bizum: '644900167' })
    expect(bloqueNuevo('donativo', conTelefono('952 123 456'))).not.toHaveProperty('bizum')
    expect(bloqueNuevo('donativo')).not.toHaveProperty('bizum')
  })
})
