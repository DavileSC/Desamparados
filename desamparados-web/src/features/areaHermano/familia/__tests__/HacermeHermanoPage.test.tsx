import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import HacermeHermanoPage from '../HacermeHermanoPage'

const usuario = () => userEvent.setup({ delay: null })

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const CUENTA = {
  nombre: 'Javier', primerApellido: 'Ruiz', segundoApellido: 'Montes', dni: '12345678Z',
  telefono: '661223344', email: 'javier@ejemplo.test', yaTieneFicha: false,
}

function servidor(respuestaPost: Response = json({ id: 9 }, 201), cuenta: object = CUENTA) {
  const envios: FormData[] = []
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, init: RequestInit = {}) => {
    if (init.method === 'POST') { envios.push(init.body as FormData); return respuestaPost }
    return json(cuenta)
  }))
  return envios
}

afterEach(() => { vi.unstubAllGlobals() })

/** Rellena los cuatro pasos y pulsa «Hacerme hermano». */
async function rellenar(u: ReturnType<typeof usuario>) {
  // De partida, lo que ya sabe la cuenta; el DNI, fijo.
  expect(await screen.findByDisplayValue('Javier')).toBeInTheDocument()
  expect(screen.getByLabelText('DNI/NIE')).toHaveValue('12345678Z')
  expect(screen.getByLabelText('DNI/NIE')).toHaveAttribute('readonly')

  await u.type(screen.getByLabelText('Fecha de nacimiento'), '1986-11-03')
  await u.click(screen.getByRole('combobox', { name: 'Sexo' }))
  await u.click(await screen.findByRole('option', { name: 'Hombre' }))
  await u.click(screen.getByRole('combobox', { name: 'Estado civil' }))
  await u.click(await screen.findByRole('option', { name: 'Casado o casada' }))
  await u.click(screen.getByRole('button', { name: 'Continuar' }))

  await u.type(await screen.findByLabelText('Fecha de bautismo'), '1987-01-10')
  await u.type(screen.getByLabelText('Parroquia'), 'Santiago')
  await u.click(screen.getByRole('button', { name: 'Continuar' }))

  await u.click(await screen.findByRole('combobox', { name: 'Forma de pago' }))
  await u.click(await screen.findByRole('option', { name: 'En Secretaría' }))
  await u.click(screen.getByRole('button', { name: 'Continuar' }))

  await u.click(await screen.findByRole('checkbox', { name: /Acepto la/ }))
  await u.click(screen.getByRole('button', { name: 'Hacerme hermano' }))
}

describe('HacermeHermanoPage', () => {
  it('pide lo mismo que el alta pública y lo manda con el DNI de la cuenta', async () => {
    // Antes la ficha llegaba a Solicitudes «Lista» sin bautismo, sexo ni estado civil.
    const envios = servidor()
    renderWithProviders(<HacermeHermanoPage />, { ruta: '/area-hermano/familia/hacerme-hermano', routerDeDatos: true })
    const u = usuario()

    await rellenar(u)

    await waitFor(() => expect(envios).toHaveLength(1))
    const cuerpo = JSON.parse(String(envios[0].get('datos')))
    expect(cuerpo).toMatchObject({
      nombre: 'Javier', primerApellido: 'Ruiz', segundoApellido: 'Montes', dni: '12345678Z',
      fechaNacimiento: '1986-11-03', sexo: 'HOMBRE', estadoCivil: 'CASADO',
      fechaBautismo: '1987-01-10', parroquiaBautismo: 'Santiago', aceptarPolitica: true, pago: { forma: 'EFECTIVO' },
    })
    // Su propia ficha no es «de» nadie: va sin parentesco.
    expect(cuerpo.parentesco).toBeUndefined()
  }, 30_000)

  it('sin remesas son tres pasos y la cuota va en Secretaría', async () => {
    const envios = servidor()
    renderWithProviders(<HacermeHermanoPage />, { ruta: '/area-hermano/familia/hacerme-hermano', routerDeDatos: true, modulos: ['area-hermanos'] })
    const u = usuario()

    expect(await screen.findByDisplayValue('Javier')).toBeInTheDocument()
    expect(screen.getByText('Paso 1 de 3')).toBeInTheDocument()
    await u.type(screen.getByLabelText('Fecha de nacimiento'), '1986-11-03')
    await u.click(screen.getByRole('combobox', { name: 'Sexo' }))
    await u.click(await screen.findByRole('option', { name: 'Hombre' }))
    await u.click(screen.getByRole('combobox', { name: 'Estado civil' }))
    await u.click(await screen.findByRole('option', { name: 'Casado o casada' }))
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    await u.type(await screen.findByLabelText('Fecha de bautismo'), '1987-01-10')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Revisar y enviar')).toBeInTheDocument()
    await u.click(screen.getByRole('checkbox', { name: /Acepto la/ }))
    await u.click(screen.getByRole('button', { name: 'Hacerme hermano' }))

    await waitFor(() => expect(envios).toHaveLength(1))
    expect(JSON.parse(String(envios[0].get('datos'))).pago).toMatchObject({ forma: 'EFECTIVO' })
  }, 30_000)

  it('sin el bautismo no pasa del segundo paso', async () => {
    servidor()
    renderWithProviders(<HacermeHermanoPage />, { ruta: '/area-hermano/familia/hacerme-hermano', routerDeDatos: true })
    const u = usuario()

    await screen.findByDisplayValue('Javier')
    await u.type(screen.getByLabelText('Fecha de nacimiento'), '1986-11-03')
    await u.click(screen.getByRole('combobox', { name: 'Sexo' }))
    await u.click(await screen.findByRole('option', { name: 'Hombre' }))
    await u.click(screen.getByRole('combobox', { name: 'Estado civil' }))
    await u.click(await screen.findByRole('option', { name: 'Soltero o soltera' }))
    await u.click(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByLabelText('Fecha de bautismo')
    await u.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('La fecha de bautismo es obligatoria')).toBeInTheDocument()
  }, 30_000)

  // Antes, 409 «Ese DNI ya está registrado»: decía quién está en el censo.
  it('un DNI que el servidor no guarda enseña su mensaje tal cual', async () => {
    const mensaje = 'No se ha podido guardar ese DNI. Si es correcto, habla con Secretaría.'
    servidor(json({ error: mensaje }, 400))
    renderWithProviders(<HacermeHermanoPage />, { ruta: '/area-hermano/familia/hacerme-hermano', routerDeDatos: true })

    await rellenar(usuario())
    expect(await screen.findByText(mensaje)).toBeInTheDocument()
  }, 30_000)

  it('con la ficha ya hecha no enseña el formulario', async () => {
    servidor(undefined, { ...CUENTA, yaTieneFicha: true })
    renderWithProviders(<HacermeHermanoPage />, { ruta: '/area-hermano/familia/hacerme-hermano', routerDeDatos: true })

    expect(await screen.findByText(/Ya tienes tu ficha en esta cuenta/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument()
  })
})
