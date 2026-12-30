import { reducirFoto } from '../../../lib/reducirFoto'
import { DOCUMENTOS_ALTA } from './schema'

/** Comprueba lo mismo que el servidor antes de mandar un documento suelto, y reduce las fotos grandes. */
export async function prepararDocumento(cual: keyof typeof DOCUMENTOS_ALTA, original: File): Promise<{ fichero: File } | { aviso: string }> {
  const reglas = DOCUMENTOS_ALTA[cual]
  const nombre = original.name.toLowerCase()
  if (!(reglas.extensiones as readonly string[]).some((ext) => nombre.endsWith(ext))) return { aviso: `Tiene que ser ${reglas.tipos}.` }
  const fichero = await reducirFoto(original)
  if (fichero.size > reglas.megas * 1024 * 1024) return { aviso: `Pesa más de ${reglas.megas} MB.` }
  return { fichero }
}
