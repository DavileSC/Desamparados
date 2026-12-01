import { expect, test } from '@playwright/test'
import { datos, entrarEnElCms } from './ayudas'

// Publicar desde el CMS y verlo en la web pública: una noticia nueva, que no
// toca nada de lo que ya hay (una página de bloques sí lo haría) y que la
// recogida borra al terminar.

test('una noticia publicada en el CMS sale en la web', async ({ page }) => {
  const { redaccion, noticia } = datos()

  await entrarEnElCms(page, redaccion)
  await page.goto('/cms/noticias')
  await page.getByRole('link', { name: 'Nueva noticia' }).click()
  await expect(page.getByRole('heading', { name: 'Nueva noticia', level: 1 })).toBeVisible()

  await page.getByRole('textbox', { name: 'Título', exact: true }).fill(noticia)
  await page.getByRole('textbox', { name: 'Extracto', exact: true }).fill('Extracto de la noticia que publica la prueba de punta a punta.')
  await page.getByRole('textbox', { name: 'Contenido de la noticia' }).fill('Texto de la noticia de prueba.')
  // Sin foto no se publica. Una de verdad, que la API pueda pasar a WebP: un
  // trozo de la propia página, como la del alta.
  const foto = await page.screenshot({ clip: { x: 0, y: 0, width: 600, height: 400 } })
  await page.getByLabel('Subir foto').setInputFiles({ name: 'noticia.png', mimeType: 'image/png', buffer: foto })
  // Con la foto ya subida sale su encuadre.
  await expect(page.getByRole('slider', { name: 'Horizontal' })).toBeVisible()
  // Solo la web: con una cuenta de Instagram o X conectada en esta base, la
  // nueva saldría marcada para ella y la prueba publicaría de verdad.
  await page.getByRole('checkbox', { name: 'Publicar en Instagram' }).uncheck()
  await page.getByRole('checkbox', { name: 'Publicar en X' }).uncheck()
  await page.getByRole('button', { name: 'Publicar en la web', exact: true }).click()
  // Publicar se confirma: desde ese momento la ve cualquiera.
  const confirmar = page.getByRole('dialog', { name: '¿Publicar la noticia?' })
  await confirmar.getByRole('button', { name: 'Publicar en la web', exact: true }).click()
  await expect(confirmar).toBeHidden()
  await expect(page.getByText('Sin guardar todavía')).toBeHidden()

  await page.goto('/noticias')
  await page.getByRole('link', { name: new RegExp(noticia) }).first().click()
  await expect(page.getByRole('heading', { name: noticia, level: 1 })).toBeVisible()
  await expect(page.getByText('Texto de la noticia de prueba.')).toBeVisible()
})
