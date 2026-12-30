import { SUPERFICIES_CMS } from '../../../theme/cms'

/** Los botones del censo: la forma compacta, que cabe en la cabecera de la ficha y en la barra. */
export const BOTON_DE_FICHA = { px: 2, py: 0.75, minHeight: 44, textTransform: 'none', letterSpacing: 0, whiteSpace: 'nowrap' } as const

/** Las pestañas del censo. Sin el burdeos de serie, que sobre el fondo oscuro no se lee. */
export const PESTANAS = {
  minHeight: 44,
  '& .MuiTab-root': { minHeight: 44, px: 1.5, minWidth: 0, textTransform: 'none', letterSpacing: 0 },
  '& .MuiTab-root.Mui-selected': { color: 'text.primary' },
  '& .MuiTab-root.Mui-focusVisible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: -3 },
  '& .MuiTabs-indicator': { height: 3, backgroundColor: SUPERFICIES_CMS.accionTexto },
} as const

/** El id de la fila de un hermano en la lista, para volver a ella al cerrar la ficha en el móvil. */
export const idDeFila = (id: number) => `censo-fila-${id}`

/** Se lee con el lector de pantalla y no ocupa sitio. */
export const soloLector = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const
