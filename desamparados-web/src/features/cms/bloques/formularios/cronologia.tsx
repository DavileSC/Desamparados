/**
 * La cronología de la historia: un hito por periodo, con su relato, su foto y
 * el tono con el que se pinta.
 */
import { Stack, TextField, Typography } from '@mui/material'
import topes from '../../../../../../shared/topes-contenido.json'
import CampoImagen from '../../CampoImagen'
import ListaEditable from './ListaEditable'
import type { Props } from './comunes'
import type { BloqueCronologia, HitoHistoria, TonoHito } from '../../../../lib/api/contenido'
import { MEGAS_FOTO } from '../../../../lib/api/subida'

const TONOS: { valor: TonoHito; nombre: string }[] = [
  { valor: 'ninguno', nombre: 'Ninguno' },
  { valor: 'granate', nombre: 'Granate: un momento señalado' },
  { valor: 'oro', nombre: 'Dorado: el momento actual' },
]

/** Un hito recién añadido, en blanco y sin color. */
const HITO_NUEVO: HitoHistoria = { periodo: '', etiqueta: '', titulo: '', relato: '', foto: { url: '', alt: '', pie: '' }, tono: 'ninguno' }

/**
 * Los hitos de una cronología: lo que antes era la pantalla «Historia» del
 * grupo «Contenido», ahora como formulario de bloque.
 */
export function FormularioCronologia({ bloque, onCambio }: Props<BloqueCronologia>) {
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Cada hito es un momento, en el orden en que se leen. En la página de Historia, el índice
        de la cabecera se hace solo con el periodo y la etiqueta de los hitos de la primera cronología.
      </Typography>

      <ListaEditable
        elementos={bloque.hitos}
        onCambio={(hitos) => onCambio({ hitos })}
        nuevo={() => structuredClone(HITO_NUEVO)}
        nombre="Hito"
        maximo={topes.hitosPorCronologia}
        pintar={(hito, cambiar, indice) => {
          const n = indice + 1
          const cambiarFoto = (cambios: Partial<HitoHistoria['foto']>) => cambiar({ foto: { ...hito.foto, ...cambios } })
          return (
          <>
            {/* Los tres campos cortos en una fila: con la columna de edición
                ancha caben, y el relato queda solo con todo el ancho. */}
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'flex-start' } }}>
              <TextField
                label={`Periodo del hito ${n}`}
                value={hito.periodo}
                onChange={(e) => cambiar({ periodo: e.target.value })}
                helperText="En grande, en serif: «Años 50», «1954» o «Hoy»."
                slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
                size="small"
                sx={{ width: { xs: '100%', md: 220 }, flexShrink: 0 }}
              />
              <TextField
                label={`Etiqueta del hito ${n}`}
                value={hito.etiqueta}
                onChange={(e) => cambiar({ etiqueta: e.target.value })}
                helperText="Bajo el periodo y en el índice de la cabecera."
                slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
                size="small"
                fullWidth
              />
              <TextField
                select
                label={`Color del hito ${n}`}
                value={hito.tono}
                onChange={(e) => cambiar({ tono: e.target.value as TonoHito })}
                helperText="Tiñe el periodo y el punto de la línea. No hay colores libres."
                slotProps={{ select: { native: true } }}
                size="small"
                sx={{ width: { xs: '100%', md: 320 }, flexShrink: 0 }}
              >
                {TONOS.map((tono) => <option key={tono.valor} value={tono.valor}>{tono.nombre}</option>)}
              </TextField>
            </Stack>
            <TextField
              label={`Título del hito ${n}`}
              value={hito.titulo}
              onChange={(e) => cambiar({ titulo: e.target.value })}
              helperText="Encabezado del hito, junto a su texto."
              slotProps={{ htmlInput: { maxLength: topes.titulo } }}
              size="small"
              fullWidth
            />
            <TextField
              label={`Relato del hito ${n}`}
              value={hito.relato}
              onChange={(e) => cambiar({ relato: e.target.value })}
              helperText="El texto del hito. Una línea en blanco separa un párrafo del siguiente."
              slotProps={{ htmlInput: { maxLength: topes.relatoDeHito } }}
              multiline
              minRows={4}
              size="small"
              fullWidth
            />
            <CampoImagen
              etiqueta={`Foto del hito ${n}`}
              ayuda={`JPG, PNG o WebP apaisado, de hasta ${MEGAS_FOTO} MB. Sale dentro del hito, debajo de su texto.`}
              apaisada
              valor={hito.foto.url}
              onCambio={(url) => cambiarFoto({ url })}
            />
            {hito.foto.url !== '' && (
              <>
                <TextField
                  label={`Qué se ve en la foto del hito ${n}`}
                  value={hito.foto.alt}
                  onChange={(e) => cambiarFoto({ alt: e.target.value })}
                  helperText="La foto, en una frase. Es lo que oye quien usa un lector de pantalla."
                  slotProps={{ htmlInput: { maxLength: topes.descripcion } }}
                  size="small"
                  fullWidth
                />
                <TextField
                  label={`Pie de la foto del hito ${n}`}
                  value={hito.foto.pie}
                  onChange={(e) => cambiarFoto({ pie: e.target.value })}
                  helperText="Línea pequeña bajo la foto. Puede quedar vacía."
                  slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
                  size="small"
                  fullWidth
                />
              </>
            )}
          </>
          )
        }}
      />
    </Stack>
  )
}
