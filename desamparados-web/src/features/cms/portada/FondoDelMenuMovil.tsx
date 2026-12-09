import { useId } from 'react'
import { Box, Slider, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import CampoImagen from '../CampoImagen'
import EncuadreDeFoto from '../EncuadreDeFoto'
import { TINTA } from '../../inicio/estilos'
import { CORMORANT } from '../../actualidad/agenda/letraAlmanaque'
import { puntoEn, type EncuadresPortada, type TextosPortada } from '../../../lib/api/portada'
import { MEGAS_FOTO } from '../../../lib/api/subida'

const SECCIONES = ['Inicio', 'Corporación', 'Sagrada titular', 'Actualidad', 'Publicaciones']

const RECORTE_MOVIL = [{ nombre: 'En el móvil', proporcion: '390 / 780', ancho: 120 }] as const

type MenuMovil = TextosPortada['menuMovil']

/**
 * El fondo del menú del móvil y la tableta: su foto (siempre la misma al abrirlo),
 * qué parte de ella se ve y lo opaco que es el panel por encima. Sin foto, el
 * panel deja ver la de la página que haya debajo, que es como era antes. Al lado,
 * el menú en pequeño con lo que se ha elegido; sin foto propia, sobre la primera
 * de la cabecera, que es lo que hay detrás al abrirlo en la portada.
 */
export default function FondoDelMenuMovil({ menu, onCambio, fotoDeCabecera, encuadresDeCabecera }: {
  menu: MenuMovil
  onCambio: (cambios: Partial<MenuMovil>) => void
  fotoDeCabecera?: string
  encuadresDeCabecera?: EncuadresPortada
}) {
  const id = useId()
  const encuadre = menu.encuadre ?? { x: 50, y: 50 }
  const { x, y } = menu.foto ? encuadre : puntoEn(encuadresDeCabecera, 'movil')
  const fotoDeLaVista = menu.foto || fotoDeCabecera

  return (
    <Stack spacing={3}>
      <CampoImagen
        etiqueta="Foto del menú"
        valor={menu.foto ?? ''}
        onCambio={(foto) => onCambio({ foto })}
        ayuda={`JPG, PNG o WebP de hasta ${MEGAS_FOTO} MB. Es la que se ve siempre detrás del menú, en el móvil y la tableta. Sin foto, se ve la de la página en la que estés. Al quitarla o cambiarla y guardar, la anterior se borra del servidor.`}
      />
      {menu.foto && (
        <EncuadreDeFoto
          foto={menu.foto}
          valor={encuadre}
          onCambio={(punto) => onCambio({ encuadre: punto })}
          recortes={RECORTE_MOVIL}
          ayuda="Pulsa en la foto lo que debe verse siempre: el menú la recorta a lo alto de la pantalla."
        />
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}>
        <Box
          aria-hidden="true"
          sx={{ position: 'relative', flex: 'none', width: 180, height: 320, alignSelf: { xs: 'center', sm: 'auto' }, overflow: 'hidden', backgroundColor: TINTA, borderRadius: 1 }}
        >
          {fotoDeLaVista && (
            <Box component="img" src={fotoDeLaVista} alt="" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${x}% ${y}%` }} />
          )}
          <Box sx={{ position: 'absolute', inset: 0, top: 30, p: '16px 14px', backgroundColor: alpha(TINTA, menu.opacidad / 100) }}>
            {SECCIONES.map((seccion, i) => (
              <Typography key={seccion} sx={{ fontFamily: CORMORANT, fontSize: 17, fontWeight: 500, lineHeight: 1.35, color: i === 0 ? 'secondary.main' : '#fff' }}>
                {seccion}
              </Typography>
            ))}
          </Box>
          <Box sx={{ position: 'absolute', insetInline: 0, top: 0, height: 30, backgroundColor: TINTA, borderBottom: '1px solid rgba(204, 196, 201, 0.2)' }} />
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id={id} variant="subtitle2" component="p">Opacidad del fondo: {menu.opacidad} %</Typography>
          <Box sx={{ px: 1.5, maxWidth: 420 }}>
            <Slider
              aria-labelledby={id}
              value={menu.opacidad}
              onChange={(_, v) => onCambio({ opacidad: v as number })}
              min={40}
              max={100}
              step={1}
              marks={[{ value: 40, label: 'Más foto' }, { value: 100, label: 'Opaco' }]}
              getAriaValueText={(v) => `${v} %`}
            />
          </Box>
          <Typography variant="caption" component="p" color="text.secondary">
            Se aplica en toda la web. Por debajo de 100 deja ver la foto del menú; sin foto, la de la página que haya detrás
            (en la portada, la de la cabecera), sin sus textos. Cuanto más bajo, más se ve la foto y menos se leen las letras del menú.
          </Typography>
        </Box>
      </Stack>
    </Stack>
  )
}
