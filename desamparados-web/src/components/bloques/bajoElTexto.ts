import { createContext, type ReactNode } from 'react'
import { valorDe } from './presentacion'
import type { Bloque } from '../../lib/api/contenido'

/**
 * Lo que va en la columna del texto de un «papel», debajo del texto: el
 * bloque de muestras que le sigue (el hábito, bajo la explicación del
 * cortejo). Lo pone `BloquesDePagina`; el papel solo lo pinta.
 */
export const BajoElTextoContext = createContext<ReactNode>(null)

/**
 * Si `bloque` sube a la columna del texto del papel de antes: un papel con
 * texto seguido de unas muestras (06-12-2026). Como bloque aparte, el hábito
 * caía debajo de lo más largo de los dos, casi siempre la orden de salida, y
 * dejaba un hueco bajo el texto. No es una columna anidada: en el CMS siguen
 * siendo dos bloques, cada uno con su formulario, y en el móvil el orden es
 * texto, muestras y papel.
 */
export const subeBajoElTexto = (anterior: Bloque | undefined, bloque: Bloque): boolean =>
  anterior?.tipo === 'datos' && valorDe(anterior, 'disposicion') === 'papel' && (anterior.html ?? '').trim() !== ''
  && bloque.tipo === 'datos' && valorDe(bloque, 'disposicion') === 'muestras'
