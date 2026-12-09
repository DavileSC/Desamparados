/**
 * Foto fija y texto que pasa: unas partes de texto, cada una con la foto que
 * se ve mientras se lee.
 */
import { Stack, TextField, Typography } from '@mui/material'
import topes from '../../../../../../shared/topes-contenido.json'
import CampoImagen from '../../CampoImagen'
import ListaEditable from './ListaEditable'
import type { Props } from './comunes'
import type { BloqueFotoFija, PasoFotoFija } from '../../../../lib/api/contenido'
import { MEGAS_FOTO } from '../../../../lib/api/subida'

const PASO_NUEVO: PasoFotoFija = { titulo: '', texto: '', foto: { url: '', alt: '', pie: '' } }

export function FormularioFotoFija({ bloque, onCambio }: Props<BloqueFotoFija>) {
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Cada parte es un trozo de texto con su foto. Al leer, la foto se queda quieta a un lado
        y cambia a la de la parte que se está leyendo: una pieza, un detalle, un momento.
      </Typography>

      <ListaEditable
        elementos={bloque.pasos}
        onCambio={(pasos) => onCambio({ pasos })}
        nuevo={() => structuredClone(PASO_NUEVO)}
        nombre="Parte"
        maximo={topes.pasosPorBloque}
        pintar={(paso, cambiar, indice) => {
          const n = indice + 1
          const cambiarFoto = (cambios: Partial<PasoFotoFija['foto']>) => cambiar({ foto: { ...paso.foto, ...cambios } })
          return (
          <>
            <TextField
              label={`Título de la parte ${n}`} value={paso.titulo}
              onChange={(e) => cambiar({ titulo: e.target.value })}
              helperText="Puede quedar vacío."
              slotProps={{ htmlInput: { maxLength: topes.titulo } }}
              size="small" fullWidth
            />
            <TextField
              label={`Texto de la parte ${n}`} value={paso.texto}
              onChange={(e) => cambiar({ texto: e.target.value })}
              helperText="Una línea en blanco separa un párrafo del siguiente."
              slotProps={{ htmlInput: { maxLength: topes.relato } }}
              multiline minRows={4} size="small" fullWidth
            />
            <CampoImagen
              etiqueta={`Foto de la parte ${n}`}
              ayuda={`JPG, PNG o WebP de hasta ${MEGAS_FOTO} MB. Se recorta para llenar su hueco: mejor con el motivo en el centro.`}
              valor={paso.foto.url}
              onCambio={(url) => cambiarFoto({ url })}
            />
            {paso.foto.url !== '' && (
              <>
                <TextField
                  label={`Qué se ve en la foto de la parte ${n}`} value={paso.foto.alt}
                  onChange={(e) => cambiarFoto({ alt: e.target.value })}
                  helperText="La foto, en una frase. Es lo que oye quien usa un lector de pantalla."
                  slotProps={{ htmlInput: { maxLength: topes.descripcion } }}
                  size="small" fullWidth
                />
                <TextField
                  label={`Pie de la foto de la parte ${n}`} value={paso.foto.pie}
                  onChange={(e) => cambiarFoto({ pie: e.target.value })}
                  helperText="Línea pequeña sobre la foto. Puede quedar vacía."
                  slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
                  size="small" fullWidth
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
