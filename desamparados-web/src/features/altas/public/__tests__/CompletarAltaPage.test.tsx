import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import CompletarAltaPage from '../CompletarAltaPage'

const usuario = () => userEvent.setup({ delay: null })
const TOKEN = 'a'.repeat(64)

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const DATOS = {
  nombre: 'María', primerApellido: 'Martín', segundoApellido: 'López', dni: '00000000T', email: 'maria@ejemplo.es',
  fechaNacimiento: '1982-03-14', parentesco: 'CONYUGE', quien: 'Antonio Ruiz Gómez',
}

function servidor(datos: object = DATOS) {
  const llamadas: { url: string; init: RequestInit }[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    llamadas.push({ url: String(url), init })
    if (String(url).endsWith('/alta-invitada/datos')) return json(datos)
    return json({ message: 'Listo. Tu parte del alta ya está.' })
  }))
  return llamadas
}

/** Un desplegable de MUI no es un <select>: se abre y se elige la opción. */
async function escoger(u: ReturnType<typeof usuario>, etiqueta: string, opcion: RegExp) {
  await u.click(screen.getByRole('combobox', { name: etiqueta }))
  await u.click(await screen.findByRole('option', { name: opcion }))
}

afterEach(() => { vi.unstubAllGlobals() })

describe('CompletarAltaPage', () => {
  it('sin un enlace válido no pide nada: remite a Secretaría', async () => {
    servidor()
    renderWithProviders(<CompletarAltaPage />, { ruta: '/completar-alta?token=corto' })
    expect(await screen.findByText('El enlace ya no vale')).toBeInTheDocument()
  })

  it('dice quién le apuntó, y completa lo suyo en tres pasos sin abrir sesión', async () => {
    const llamadas = servidor()
    renderWithProviders(<CompletarAltaPage />, { ruta: `/completar-alta?token=${TOKEN}` })
    const u = usuario()

    expect(await screen.findByText(/Antonio Ruiz Gómez te ha apuntado/)).toBeInTheDocument()
    expect(await screen.findByText('María Martín López')).toBeInTheDocument()
    expect(screen.getByText('00000000T · 14-03-1982')).toBeInTheDocument()

    await escoger(u, 'Sexo', /^Mujer$/)
    await escoger(u, 'Estado civil', /^Casad/)
    // Ya sabe que es mujer: la salida habla en femenino.
    expect(screen.getByRole('button', { name: 'No quiero hacerme hermana' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    await u.type(await screen.findByLabelText('Fecha de bautismo (opcional)'), '1982-05-02')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    await u.type(await screen.findByLabelText('Contraseña'), 'Prueba-2026-Segura')
    await u.click(screen.getByLabelText('Acepto la política de privacidad'))
    await u.click(screen.getByRole('button', { name: 'Completar mi alta' }))

    expect(await screen.findByText('Listo. Tu parte del alta ya está.')).toBeInTheDocument()
    const envio = llamadas.find((l) => l.url.endsWith('/auth/alta-invitada'))!
    // En multipart, como el alta: los datos en `datos` y los documentos aparte.
    const datos = JSON.parse(String((envio.init.body as FormData).get('datos')))
    expect(datos).toMatchObject({
      token: TOKEN, nombre: 'María', primerApellido: 'Martín', fechaNacimiento: '1982-03-14',
      sexo: 'MUJER', fechaBautismo: '1982-05-02', aceptarPolitica: true,
    })
  }, 30_000)

  it('lo que ya se escribió en el alta (sexo, estado civil, bautismo) viene puesto y no se pierde al completar', async () => {
    const llamadas = servidor({
      ...DATOS, sexo: 'MUJER', estadoCivil: 'CASADO', fechaBautismo: '1982-05-02', lugarBautismo: 'Ronda', parroquiaBautismo: '',
      conFoto: true, conPartida: false,
    })
    renderWithProviders(<CompletarAltaPage />, { ruta: `/completar-alta?token=${TOKEN}` })
    const u = usuario()

    await screen.findByText('María Martín López')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByLabelText('Fecha de bautismo (opcional)')).toHaveValue('1982-05-02')
    expect(screen.getByText(/Ya llegó con la solicitud/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    await u.type(await screen.findByLabelText('Contraseña'), 'Prueba-2026-Segura')
    await u.click(screen.getByLabelText('Acepto la política de privacidad'))
    await u.click(screen.getByRole('button', { name: 'Completar mi alta' }))

    await screen.findByText('Listo. Tu parte del alta ya está.')
    const envio = llamadas.find((l) => l.url.endsWith('/auth/alta-invitada'))!
    expect(JSON.parse(String((envio.init.body as FormData).get('datos')))).toMatchObject({
      sexo: 'MUJER', estadoCivil: 'CASADO', fechaBautismo: '1982-05-02', lugarBautismo: 'Ronda',
    })
  }, 30_000)

  it('quien no quiere hacerse hermano lo dice, y se le pregunta antes de borrar', async () => {
    const llamadas = servidor()
    renderWithProviders(<CompletarAltaPage />, { ruta: `/completar-alta?token=${TOKEN}` })
    const u = usuario()

    await screen.findByText('María Martín López')
    await u.click(screen.getByRole('button', { name: /no quiero hacerme/i }))
    const dialogo = await screen.findByRole('dialog')
    await u.click(within(dialogo).getByRole('button', { name: 'Borrar mis datos' }))

    await waitFor(() => expect(llamadas.some((l) => l.url.endsWith('/alta-invitada/renunciar'))).toBe(true))
  })
})
