/**
 * Reduce una foto del alta antes de mandarla: el lado mayor a 1600 px, en JPEG.
 *
 * Una familia sube la foto y la partida de cada persona, y la foto de un móvil
 * pesa 4 o 5 MB: cuatro personas pasaban del tope del servidor (40 MB por
 * envío). A 1600 px una foto de carné o una partida fotografiada se siguen
 * leyendo bien, y pesan unos cientos de KB. El servidor las vuelve a convertir
 * (WebP, sin metadatos), así que aquí basta con que lleguen pequeñas.
 *
 * Un PDF, una imagen que ya es pequeña o una que el navegador no sabe abrir
 * se devuelven tal cual: el servidor decide si valen.
 */
export const LADO_MAXIMO = 1600

const ES_FOTO = /\.(jpe?g|png)$/i

export async function reducirFoto(fichero: File, ladoMaximo = LADO_MAXIMO): Promise<File> {
  if (!ES_FOTO.test(fichero.name) || typeof createImageBitmap !== 'function') return fichero
  let imagen: ImageBitmap
  try {
    // `from-image`: la foto de un móvil viene girada en el EXIF; sin esto saldría tumbada.
    imagen = await createImageBitmap(fichero, { imageOrientation: 'from-image' })
  } catch {
    return fichero
  }
  const escala = Math.min(1, ladoMaximo / Math.max(imagen.width, imagen.height))
  // Ya pequeña y ligera: volver a comprimirla solo la empeoraría.
  if (escala === 1 && fichero.size <= 1024 * 1024) {
    imagen.close()
    return fichero
  }
  const ancho = Math.round(imagen.width * escala)
  const alto = Math.round(imagen.height * escala)
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const contexto = lienzo.getContext('2d')
  if (!contexto) {
    imagen.close()
    return fichero
  }
  // Fondo blanco: un PNG con transparencia saldría negro en JPEG.
  contexto.fillStyle = '#fff'
  contexto.fillRect(0, 0, ancho, alto)
  contexto.drawImage(imagen, 0, 0, ancho, alto)
  imagen.close()
  const reducida = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/jpeg', 0.85))
  if (!reducida || reducida.size >= fichero.size) return fichero
  const nombre = fichero.name.replace(ES_FOTO, '.jpg')
  return new File([reducida], nombre, { type: 'image/jpeg', lastModified: fichero.lastModified })
}

/** Lo que el servidor admite por envío, con margen para el resto del formulario (nginx: 40 MB). */
export const MEGAS_POR_ENVIO = 38

/** Suma lo que pesan los ficheros de un envío, en bytes. */
export const pesoDe = (ficheros: (File | null | undefined)[]) =>
  ficheros.reduce((total, f) => total + (f?.size ?? 0), 0)
