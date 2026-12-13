import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../../../test/test-utils'
import { CLAVES_MODULO } from '../../../../domain/modulos'
import RevisarFichaPage from '../RevisarFichaPage'

const SIN_ALTA = CLAVES_MODULO.filter((m) => m !== 'alta-web')

function ficha(id: number, nombre: string, extra: Record<string, unknown> = {}) {
  return {
    esTitular: true, parentesco: null,
    id, nombre,
    apellidos: 'Pérez Ruiz', primerApellido: 'Pérez', segundoApellido: 'Ruiz',
    dni: '12345678Z', email: 'ana@ejemplo.test', email2: null,
    telefono: '600000000', telefonoFijo: null,
    direccion: 'Calle Mayor 1', poblacion: 'Málaga', codigoPostal: '29001', provincia: 'Málaga', pais: 'España',
    fechaAlta: '2001-03-01T00:00:00.000Z', fechaNacimiento: '1980-05-10T00:00:00.000Z',
    numeroHermano: 42, activo: true,
    sexo: 'MUJER', estadoCivil: 'CASADO', profesion: null, lugarNacimiento: null,
    fechaBautismo: '1980-06-01T00:00:00.000Z', lugarBautismo: null, parroquiaBautismo: null, fechaJura: null,
    presentadoPor: null, presentadoPor2: null,
    tieneTunicaPropia: false, tunica: null, alturaHombro: null, puesto: null, boletin: true, autorizaImagen: false,
    formaPagoPref: 'DOMICILIACION', ibanEnmascarado: 'ES•• •••• •••• •••• •••• 1332', titularCuenta: null, titularidadCuenta: 'PROPIA',
    ...extra,
  }
}

const hijo = (id: number, nombre: string) =>
  ficha(id, nombre, { esTitular: false, dni: null, numeroHermano: 300 + id, fechaNacimiento: '2014-02-01T00:00:00.000Z' })

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

/** Las fichas de la cuenta y la ruta de apuntar, que contesta lo que se le diga. */
function responder(fichas: ReturnType<typeof ficha>[], apuntar: () => Response = () => json({ message: 'Solicitud enviada.', menores: 1, adultos: 0 })) {
  const simulado = vi.fn().mockImplementation((url: string) => {
    const ruta = String(url)
    if (ruta.includes('/primer-acceso/familia')) return Promise.resolve(apuntar())
    return Promise.resolve(json({ data: fichas, meta: { total: fichas.length, page: 1, limit: 50, totalPages: 1 } }))
  })
  vi.stubGlobal('fetch', simulado)
  return simulado
}

const envios = (simulado: ReturnType<typeof responder>) => simulado.mock.calls.filter(([url]) => String(url).includes('/primer-acceso/familia'))

async function pasarFichaPropia(usuario: ReturnType<typeof userEvent.setup>) {
  for (const titulo of ['Tus datos', 'Cuota y pago']) {
    await screen.findByRole('heading', { level: 1, name: titulo })
    await usuario.click(screen.getByRole('button', { name: 'Sí, es correcto' }))
  }
}

/** Abre el formulario de un menor y lo rellena hasta el botón de apuntar. */
async function rellenarMenor(usuario: ReturnType<typeof userEvent.setup>, nombre = 'Pablo') {
  await usuario.click(screen.getByRole('button', { name: 'Apuntar a un menor' }))
  await usuario.type(await screen.findByLabelText('Nombre'), nombre)
  await usuario.type(screen.getByLabelText('Primer apellido'), 'Pérez')
  fireEvent.change(screen.getByLabelText('Fecha de nacimiento'), { target: { value: '2018-03-04' } })
  await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
}

/** Abre el formulario de un adulto (Lucía) y lo rellena hasta el botón de apuntar. */
async function rellenarAdulto(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getByRole('button', { name: 'Apuntar a un adulto' }))
  await usuario.type(await screen.findByLabelText('Nombre'), 'Lucía')
  await usuario.type(screen.getByLabelText('Primer apellido'), 'Pérez')
  fireEvent.change(screen.getByLabelText('Fecha de nacimiento'), { target: { value: '1982-09-15' } })
  await usuario.click(screen.getByRole('radio', { name: 'DNI' }))
  await usuario.type(screen.getByLabelText('Número'), '00000005M')
  for (const [campo, opcion] of [['Sexo', 'Mujer'], ['Estado civil', 'Casado o casada']]) {
    await usuario.click(screen.getByRole('combobox', { name: campo }))
    await usuario.click(await screen.findByRole('option', { name: opcion }))
  }
  await usuario.type(screen.getByLabelText('Su correo'), 'lucia@ejemplo.test')
  await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
}

beforeEach(() => { window.localStorage.clear() })
afterEach(() => { vi.unstubAllGlobals() })

describe('apuntar a la familia en el primer acceso', () => {
  it('con el alta encendida el paso sale aunque no haya familia del censo; apagada, no', async () => {
    const usuario = userEvent.setup()
    responder([ficha(1, 'Ana')])
    const { unmount } = renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    expect(await screen.findByRole('heading', { level: 1, name: 'Tu familia' })).toBeInTheDocument()
    expect(screen.getByText('Paso 3 de 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apuntar a un menor' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apuntar a un adulto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No, seguir' })).toBeEnabled()
    unmount()
    window.localStorage.clear()

    responder([ficha(1, 'Ana')])
    renderWithProviders(<RevisarFichaPage />, { modulos: SIN_ALTA })
    await pasarFichaPropia(usuario)
    expect(await screen.findByRole('heading', { level: 1, name: 'Repaso final' })).toBeInTheDocument()
    expect(screen.getByText('Paso 3 de 3')).toBeInTheDocument()
  })

  it('apuntar a un menor manda la solicitud sin pago y vuelve al paso con el aviso y la lista', async () => {
    const usuario = userEvent.setup()
    const simulado = responder([ficha(1, 'Ana')])
    renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    await screen.findByRole('heading', { level: 1, name: 'Tu familia' })

    await rellenarMenor(usuario)
    // La segunda pantalla ya no es la de datos, y nada se ha mandado todavía.
    expect(envios(simulado)).toHaveLength(0)
    await usuario.click(await screen.findByRole('button', { name: 'Apuntar a Pablo' }))

    expect(await screen.findByText('Ya tiene Secretaría la solicitud de Pablo.')).toBeInTheDocument()
    const [url, init] = envios(simulado)[0]
    expect(String(url)).toContain('/hermanos/primer-acceso/familia')
    expect((init as RequestInit).method).toBe('POST')
    const cuerpo = JSON.parse(String((init as RequestInit).body)) as { menores: { nombre: string; parentesco: string }[]; adultos?: unknown[]; pago?: unknown }
    expect(cuerpo.menores).toHaveLength(1)
    expect(cuerpo.menores[0]).toMatchObject({ nombre: 'Pablo', parentesco: 'HIJO' })
    expect(cuerpo.adultos ?? []).toHaveLength(0)
    expect(cuerpo).not.toHaveProperty('pago')

    const apuntados = screen.getByRole('region', { name: 'Apuntados ahora' })
    expect(within(apuntados).getByText('Pablo Pérez')).toBeInTheDocument()
    expect(within(apuntados).getByText('Pendiente de Secretaría')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '¿Alguien más?' })).toBeInTheDocument()
    // Encima de la lista no puede decir que en la cuenta no hay nadie más.
    expect(screen.queryByText(/solo estás tú/)).not.toBeInTheDocument()
    expect(screen.getByText(/Secretaría revisa a quien apuntes/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Seguir' }))

    // En el repaso, la línea del apuntado dice quién lo revisa.
    await screen.findByRole('heading', { level: 1, name: 'Repaso final' })
    const repaso = screen.getByRole('list', { name: 'Lo que has revisado' })
    expect(within(repaso).getByText(/Pablo Pérez/).parentElement).toHaveTextContent('Lo revisa Secretaría')
  })

  it('apuntar a un adulto manda la solicitud sin contraseña: le llega la invitación', async () => {
    const usuario = userEvent.setup()
    const simulado = responder([ficha(1, 'Ana')], () => json({ message: 'Solicitud enviada.', menores: 0, adultos: 1 }))
    renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    await screen.findByRole('heading', { level: 1, name: 'Tu familia' })

    await rellenarAdulto(usuario)
    await usuario.click(await screen.findByRole('button', { name: 'Apuntar a Lucía' }))

    expect(await screen.findByText('Ya tiene Secretaría la solicitud de Lucía.')).toBeInTheDocument()
    const [, init] = envios(simulado)[0]
    const cuerpo = JSON.parse(String((init as RequestInit).body)) as { adultos: Record<string, unknown>[] }
    expect(cuerpo.adultos[0]).toMatchObject({ nombre: 'Lucía', email: 'lucia@ejemplo.test' })
    expect(cuerpo.adultos[0].acceso).toBeUndefined()
  })

  it('al volver, el menor ya apuntado sigue en la lista: sale de su ficha pendiente', async () => {
    const usuario = userEvent.setup()
    responder([ficha(1, 'Ana'), ficha(2, 'Pablo', { esTitular: false, dni: null, activo: false, numeroHermano: null, parentesco: 'HIJO', fechaNacimiento: '2014-02-01T00:00:00.000Z' })])
    renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    await screen.findByRole('heading', { level: 1, name: 'Tu familia' })

    const apuntados = screen.getByRole('region', { name: 'Apuntados ahora' })
    expect(within(apuntados).getByText('Pablo Pérez Ruiz')).toBeInTheDocument()
    expect(within(apuntados).getByText('Pendiente de Secretaría')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '¿Alguien más?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Seguir' })).toBeInTheDocument()
  })

  it('el adulto apuntado sigue en la lista al volver a abrir el asistente', async () => {
    const usuario = userEvent.setup()
    responder([ficha(1, 'Ana')], () => json({ message: 'Solicitud enviada.', menores: 0, adultos: 1 }))
    const { unmount } = renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    await screen.findByRole('heading', { level: 1, name: 'Tu familia' })
    await rellenarAdulto(usuario)
    await usuario.click(await screen.findByRole('button', { name: 'Apuntar a Lucía' }))
    await screen.findByText('Ya tiene Secretaría la solicitud de Lucía.')
    unmount()

    renderWithProviders(<RevisarFichaPage />)
    await screen.findByRole('heading', { level: 1, name: 'Tu familia' })
    const apuntados = screen.getByRole('region', { name: 'Apuntados ahora' })
    expect(within(apuntados).getByText('Lucía Pérez')).toBeInTheDocument()
    expect(within(apuntados).getByText(/invitación a lucia@ejemplo\.test/)).toBeInTheDocument()
  })

  it('un error de la API se queda en el formulario con lo escrito', async () => {
    const usuario = userEvent.setup()
    const simulado = responder([ficha(1, 'Ana')], () => json({ message: 'Ese DNI ya está registrado.' }, 409))
    renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    await screen.findByRole('heading', { level: 1, name: 'Tu familia' })

    await rellenarMenor(usuario)
    await usuario.click(await screen.findByRole('button', { name: 'Apuntar a Pablo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Ese DNI ya está registrado.')
    expect(envios(simulado)).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Apuntar a Pablo' })).toBeEnabled()
    expect(screen.queryByRole('region', { name: 'Apuntados ahora' })).not.toBeInTheDocument()

    // «Atrás» conserva lo escrito.
    await usuario.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(screen.getByLabelText('Nombre')).toHaveValue('Pablo')
  })

  it('«Cancelar» vuelve al paso sin mandar nada', async () => {
    const usuario = userEvent.setup()
    const simulado = responder([ficha(1, 'Ana')])
    renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    await usuario.click(await screen.findByRole('button', { name: 'Apuntar a un adulto' }))
    await usuario.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByRole('button', { name: 'No, seguir' })).toBeInTheDocument()
    expect(envios(simulado)).toHaveLength(0)
  })

  it('con familia del censo, el bloque sale debajo y seguir sigue esperando a que estén listos', async () => {
    const usuario = userEvent.setup()
    responder([ficha(1, 'Ana'), hijo(2, 'Bruno')])
    renderWithProviders(<RevisarFichaPage />)
    await pasarFichaPropia(usuario)
    await screen.findByRole('heading', { level: 1, name: 'Tu familia' })

    expect(screen.getByRole('article', { name: 'Bruno Pérez Ruiz' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '¿Falta alguien de tu familia?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Están bien, seguir' })).toBeDisabled()

    await rellenarMenor(usuario)
    await usuario.click(await screen.findByRole('button', { name: 'Apuntar a Pablo' }))
    await screen.findByRole('region', { name: 'Apuntados ahora' })
    expect(screen.getByRole('article', { name: 'Bruno Pérez Ruiz' })).toBeInTheDocument()
    // Bruno sigue sin decir qué es para Ana: apuntar a otro no lo arregla.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Están bien, seguir' })).toBeDisabled())
  })
})
