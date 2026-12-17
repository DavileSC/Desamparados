import CATALOGO from '../../../../../shared/secciones-del-cms.json'

export interface SeccionMarcable { clave: string; nombre: string; grupo: string }

/** Las casillas que se pueden marcar, en el orden del catálogo (el del menú del CMS). */
export const SECCIONES: readonly SeccionMarcable[] = CATALOGO.secciones

/** Agrupa conservando el orden de aparición: el de los grupos y el de cada entrada. */
export function seccionesPorGrupo(): { grupo: string; secciones: SeccionMarcable[] }[] {
  const grupos: { grupo: string; secciones: SeccionMarcable[] }[] = []
  for (const s of SECCIONES) {
    const g = grupos.find((x) => x.grupo === s.grupo)
    if (g) g.secciones.push(s)
    else grupos.push({ grupo: s.grupo, secciones: [s] })
  }
  return grupos
}
