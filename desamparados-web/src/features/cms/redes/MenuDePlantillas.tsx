import { useId, useState } from 'react'
import { Button, Divider, ListItemText, Menu, MenuItem } from '@mui/material'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import { Link } from 'react-router-dom'
import type { PlantillaNoticia } from '../../../lib/api/plantillasNoticia'

interface Props {
  plantillas: readonly PlantillaNoticia[] | undefined
  onElegir: (plantilla: PlantillaNoticia) => void
  /** Dónde está, para el nombre accesible: «Plantilla para Instagram». */
  donde: string
}

/**
 * «Plantilla ▾» en la barra de cada pestaña: al elegir una, trae lo de esa
 * pestaña con sus huecos por rellenar. Al pie, el paso a gestionarlas.
 */
export default function MenuDePlantillas({ plantillas, onElegir, donde }: Props) {
  const id = useId()
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const cerrar = () => setAncla(null)

  return (
    <>
      <Button
        size="small"
        color="inherit"
        endIcon={<ArrowDropDownIcon />}
        onClick={(e) => setAncla(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={ancla ? true : undefined}
        aria-controls={ancla ? id : undefined}
        aria-label={`Plantilla para ${donde}`}
      >
        Plantilla
      </Button>
      <Menu id={id} anchorEl={ancla} open={ancla !== null} onClose={cerrar} slotProps={{ paper: { sx: { maxWidth: 340 } } }}>
        {plantillas === undefined && <MenuItem disabled>Cargando…</MenuItem>}
        {plantillas?.length === 0 && <MenuItem disabled>Aún no hay ninguna</MenuItem>}
        {plantillas?.map((p) => (
          <MenuItem key={p.id} onClick={() => { cerrar(); onElegir(p) }}>
            <ListItemText primary={p.nombre} secondary={p.uso || null} slotProps={{ secondary: { sx: { whiteSpace: 'normal' } } }} />
          </MenuItem>
        ))}
        <Divider />
        <MenuItem component={Link} to="/cms/plantillas-noticia" onClick={cerrar} sx={{ color: 'text.secondary', fontSize: 14 }}>
          Gestionar las plantillas
        </MenuItem>
      </Menu>
    </>
  )
}
