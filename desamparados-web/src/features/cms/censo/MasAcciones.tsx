import { useState } from 'react'
import { Button, Divider, ListSubheader, Menu, MenuItem } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { exportarCenso } from '../../../lib/api/hermanos'
import { guardarEnDisco } from '../../../lib/api/datos'
import HojaCenso from './HojaCenso'
import InterruptorNumeroVisible from './InterruptorNumeroVisible'
import { BOTON_DE_FICHA } from './estilos'

const EXPORTACIONES = [
  { formato: 'xlsx', bajas: false, texto: 'Excel · solo activos' },
  { formato: 'xlsx', bajas: true, texto: 'Excel · con las bajas' },
  { formato: 'csv', bajas: false, texto: 'CSV · solo activos' },
  { formato: 'csv', bajas: true, texto: 'CSV · con las bajas' },
] as const

interface Props {
  /** Salió bien: el texto para el aviso de la pantalla. */
  onHecho: (texto: string) => void
  /** Se importó algo: además del aviso, el censo tiene que recargarse. */
  onImportado: (texto: string) => void
  onError: (texto: string) => void
  onAsignarNumeros: () => void
}

/** Lo que se hace con el censo entero de vez en cuando: sacarlo, traerlo y los números. */
export default function MasAcciones({ onHecho, onImportado, onError, onAsignarNumeros }: Props) {
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const [exportando, setExportando] = useState(false)
  // Cada apertura monta la ventana de cero: sin el fichero ni el error de la anterior.
  const [importacion, setImportacion] = useState({ vez: 0, abierta: false })
  const cerrar = () => setMenu(null)

  const exportar = async (formato: 'xlsx' | 'csv', bajas: boolean) => {
    cerrar()
    setExportando(true)
    try { guardarEnDisco(await exportarCenso(formato, bajas), `censo.${formato}`) }
    catch (err: unknown) { onError(err instanceof Error ? err.message : 'No se ha podido exportar el censo.') }
    finally { setExportando(false) }
  }

  return (
    <>
      <Button
        variant="outlined" disabled={exportando} endIcon={<ExpandMoreIcon />} sx={BOTON_DE_FICHA}
        aria-haspopup="menu" aria-expanded={menu !== null} onClick={(e) => setMenu(e.currentTarget)}
      >
        {exportando ? 'Exportando…' : 'Más acciones'}
      </Button>
      <Menu anchorEl={menu} open={menu !== null} onClose={cerrar}>
        <ListSubheader sx={{ lineHeight: '36px', backgroundColor: 'transparent' }}>Exportar el censo</ListSubheader>
        {EXPORTACIONES.map((x) => <MenuItem key={x.texto} onClick={() => void exportar(x.formato, x.bajas)}>{x.texto}</MenuItem>)}
        <Divider />
        <MenuItem onClick={() => { cerrar(); setImportacion(({ vez }) => ({ vez: vez + 1, abierta: true })) }}>Importar el censo</MenuItem>
        <MenuItem onClick={() => { cerrar(); onAsignarNumeros() }}>Asignar números</MenuItem>
        <Divider />
        <InterruptorNumeroVisible onCambiar={cerrar} onHecho={onHecho} onError={onError} />
      </Menu>
      <HojaCenso
        key={importacion.vez}
        abierta={importacion.abierta}
        onCerrar={() => setImportacion((antes) => ({ ...antes, abierta: false }))}
        onImportado={onImportado}
      />
    </>
  )
}
