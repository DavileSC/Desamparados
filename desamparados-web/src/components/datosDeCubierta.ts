import type { Publicacion } from '../types'
import TINTAS from '../../../shared/tinta-de-portada.json'

/*
 * Lo que comparten la tapa de las publicaciones y quienes la ponen (el bloque
 * de la portada y las páginas de la Newsletter y del Dossier). Aparte del
 * componente para que el refresco en caliente de Vite siga funcionando.
 */

// Canto de las hojas: sombras escalonadas de un píxel que imitan el taco de papel.
export const CANTO = '1px 1px 0 #e6dfd2, 2px 2px 0 #cfc6b6, 3px 3px 0 #e6dfd2, 4px 4px 0 #cfc6b6'
// El libro en reposo, apenas girado: de frente del todo parecía una foto pegada.
export const REPOSO = 'rotateY(-9deg) rotateX(2deg)'

export const CATEGORIAS: Record<Publicacion['categoria'], { nombre: string; corto: string }> = {
  // «Newsletter», como la página y el menú; «boletín» es el correo a los suscritos.
  boletin: { nombre: 'Newsletter', corto: 'newsletter' },
  anuario: { nombre: 'Anuario', corto: 'anuario' },
  dossier: { nombre: 'Dossier', corto: 'dossier' },
  historia: { nombre: 'Historia', corto: 'documento' },
}

// El papel de la tapa sin foto: crema, ni el blanco de la web ni un color por tipo.
export const PAPEL_DE_TAPA = TINTAS.veloClaro

export const mes = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { month: 'long' })
// Tres letras siempre («jun», no «jun.»): la abreviatura de cada motor varía.
export const mesCorto = (iso: string) => mes(iso).slice(0, 3)
export const anio = (iso: string) => new Date(iso).getFullYear()
