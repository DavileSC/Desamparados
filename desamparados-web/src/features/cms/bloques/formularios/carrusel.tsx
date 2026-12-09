/**
 * Carrusel de piezas: cada pieza con su foto, su familia, su nombre, su
 * historia y los datos de su cartela.
 */
import { Box, Button, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import topes from '../../../../../../shared/topes-contenido.json'
import CampoImagen from '../../CampoImagen'
import ListaEditable from './ListaEditable'
import { valorDe } from '../../../../components/bloques/presentacion'
import type { Props } from './comunes'
import type { BloqueCarrusel, DatoDePieza, PiezaDeCarrusel } from '../../../../lib/api/contenido'
import { MEGAS_FOTO } from '../../../../lib/api/subida'

const PIEZA_NUEVA: PiezaDeCarrusel = { familia: '', titulo: '', texto: '', foto: { url: '', alt: '', pie: '' }, datos: [] }

export function FormularioCarrusel({ bloque, onCambio }: Props<BloqueCarrusel>) {
  const catalogo = valorDe(bloque, 'disposicion') === 'catalogo'
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {catalogo
          ? 'Todas las piezas a la vista, una por fila: el nombre con su foto, la historia entera y la cartela. La foto es opcional. Van en el orden de esta lista.'
          : 'Se ve una pieza cada vez: la foto grande y, al lado, su nombre, su historia y su cartela. Se pasa con dos flechas. Van en el orden de esta lista.'}
      </Typography>

      <ListaEditable
        elementos={bloque.piezas}
        onCambio={(piezas) => onCambio({ piezas })}
        nuevo={() => structuredClone(PIEZA_NUEVA)}
        nombre="Pieza"
        maximo={topes.piezasPorCarrusel}
        // Con el nombre de la pieza se encuentra antes en una lista larga.
        cabecera={(pieza, indice) => (
          <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>{pieza.titulo.trim() || `Pieza ${indice + 1}`}</Typography>
        )}
        pintar={(pieza, cambiar, indice) => {
          const n = indice + 1
          const cambiarFoto = (cambios: Partial<PiezaDeCarrusel['foto']>) => cambiar({ foto: { ...pieza.foto, ...cambios } })
          const cambiarDato = (d: number, cambios: Partial<DatoDePieza>) =>
            cambiar({ datos: pieza.datos.map((dato, j) => (j === d ? { ...dato, ...cambios } : dato)) })
          return (
          <>
            <CampoImagen
              etiqueta={`Foto de la pieza ${n}${catalogo ? ' (opcional)' : ''}`}
              ayuda={`JPG, PNG o WebP de hasta ${MEGAS_FOTO} MB. Se recorta para llenar su hueco: mejor con la pieza en el centro y sobre fondo liso.`}
              valor={pieza.foto.url}
              onCambio={(url) => cambiarFoto({ url })}
            />
            {pieza.foto.url !== '' && (
              <>
                <TextField
                  label={`Qué se ve en la foto de la pieza ${n}`} value={pieza.foto.alt}
                  onChange={(e) => cambiarFoto({ alt: e.target.value })}
                  helperText="La foto, en una frase. Es lo que oye quien usa un lector de pantalla."
                  slotProps={{ htmlInput: { maxLength: topes.descripcion } }}
                  size="small" fullWidth
                />
                <TextField
                  label={`Pie de la foto de la pieza ${n}`} value={pieza.foto.pie}
                  onChange={(e) => cambiarFoto({ pie: e.target.value })}
                  helperText={catalogo ? 'Línea pequeña bajo la foto, para el autor de la foto. Puede quedar vacía.' : 'Línea pequeña sobre la foto, para el autor de la foto. Puede quedar vacía.'}
                  slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
                  size="small" fullWidth
                />
              </>
            )}
            <TextField
              label="Familia" value={pieza.familia}
              onChange={(e) => cambiar({ familia: e.target.value })}
              helperText="Como «Insignias», «Orfebrería» o «Bordado». Sale en dorado sobre el nombre. Puede quedar vacía."
              slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
              size="small" fullWidth
            />
            <TextField
              label={`Nombre de la pieza ${n}`} value={pieza.titulo}
              onChange={(e) => cambiar({ titulo: e.target.value })}
              slotProps={{ htmlInput: { maxLength: topes.titulo } }}
              size="small" fullWidth required
            />
            <TextField
              label="Su historia" value={pieza.texto}
              onChange={(e) => cambiar({ texto: e.target.value })}
              helperText={catalogo
                ? 'Entera: qué es, de qué está hecha, quién la hizo y qué tiene de particular.'
                // En el pase cabe poco al lado de la foto: el resto queda en la hoja del móvil.
                : 'Dos o tres líneas: qué es, de qué está hecha, qué tiene de particular.'}
              slotProps={{ htmlInput: { maxLength: topes.textoPieza } }}
              multiline minRows={3} size="small" fullWidth
            />

            <Typography variant="caption" color="text.secondary">
              Cartela: datos como «Autor», «Año» o «Materiales», con su valor.
            </Typography>
            {pieza.datos.map((dato, d) => (
              // En el móvil, dato y valor uno encima de otro: en una fila, «Dato»
              // se quedaba en 60px y se leía «Bord» o «Cuer».
              <Box key={d} sx={{ display: 'grid', gap: 1, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 1fr) minmax(0, 2fr) auto' } }}>
                <TextField
                  label="Dato" value={dato.etiqueta}
                  onChange={(e) => cambiarDato(d, { etiqueta: e.target.value })}
                  slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
                  size="small"
                />
                <TextField
                  label="Valor" value={dato.valor}
                  onChange={(e) => cambiarDato(d, { valor: e.target.value })}
                  slotProps={{ htmlInput: { maxLength: topes.titulo } }}
                  size="small" sx={{ order: { xs: 3, sm: 0 } }}
                />
                <Tooltip title="Quitar el dato">
                  <IconButton size="small" aria-label={`Quitar el dato ${d + 1} de la pieza ${n}`} sx={{ mt: 0.5 }}
                    onClick={() => cambiar({ datos: pieza.datos.filter((_, j) => j !== d) })}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            ))}
            {pieza.datos.length < topes.datosPorPieza && (
              <Button size="small" startIcon={<AddIcon />} sx={{ alignSelf: 'flex-start' }}
                onClick={() => cambiar({ datos: [...pieza.datos, { etiqueta: '', valor: '' }] })}>
                Añadir dato
              </Button>
            )}
          </>
          )
        }}
      />
    </Stack>
  )
}
