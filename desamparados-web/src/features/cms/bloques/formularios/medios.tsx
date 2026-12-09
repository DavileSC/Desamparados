/**
 * Los bloques con fotos o vídeos: la foto suelta y la galería, con su
 * reordenación y su subida en tandas.
 */
import { useEffect, useRef } from 'react'
import { Alert, Button, Chip, Stack, Typography } from '@mui/material'
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import MovieOutlinedIcon from '@mui/icons-material/MovieOutlined'
import topes from '../../../../../../shared/topes-contenido.json'
import CampoImagen from '../../CampoImagen'
import CampoTexto from '../../contenido/CampoTexto'
import CamposDeMedio from '../../contenido/CamposDeMedio'
import SubidaDeFotos from '../../contenido/SubidaDeFotos'
import { FOTO_NUEVA, VIDEO_NUEVO } from '../../contenido/medios'
import ListaEditable from './ListaEditable'
import type { Props } from './comunes'
import type { BloqueFoto, BloqueGaleria } from '../../../../lib/api/contenido'
import { MEGAS_FOTO } from '../../../../lib/api/subida'

export function FormularioFoto({ bloque, onCambio }: Props<BloqueFoto>) {
  return (
    <Stack spacing={2}>
      <CampoImagen
        valor={bloque.url}
        onCambio={(url) => onCambio({ url })}
        etiqueta="Foto"
        ayuda={`JPG, PNG o WebP apaisado, de hasta ${MEGAS_FOTO} MB.`}
        apaisada
      />
      <CampoTexto
        etiqueta="Descripción"
        valor={bloque.alt}
        onCambio={(alt) => onCambio({ alt })}
        ayuda="Lo que se ve, en una frase. Es lo que oye quien usa un lector de pantalla."
        maxLength={topes.descripcion}
      />
      <CampoTexto
        etiqueta="Pie (opcional)"
        valor={bloque.pie}
        onCambio={(pie) => onCambio({ pie })}
        ayuda="Frase corta bajo la foto. Se puede dejar vacía."
        maxLength={topes.etiqueta}
      />
    </Stack>
  )
}

export function FormularioGaleria({ bloque, onCambio }: Props<BloqueGaleria>) {
  // Las fotos terminan de subir segundos después de elegirlas, y mientras tanto
  // se puede seguir escribiendo: se añaden sobre la galería de ESE momento, no
  // sobre la de cuando se eligieron, o se perdería lo escrito entretanto.
  // (Los cambios de cada medio ya los busca así `ListaEditable`).
  const alDia = useRef({ bloque, onCambio })
  useEffect(() => { alDia.current = { bloque, onCambio } })
  const anadirSubidas = (rutas: string[]) => {
    const { bloque: actual, onCambio: cambiarActual } = alDia.current
    cambiarActual({ medios: [...actual.medios, ...rutas.map((url) => ({ ...FOTO_NUEVA, url }))] })
  }

  // El límite es el del esquema del servidor, que lee el mismo JSON.
  const cabenMas = bloque.medios.length < topes.mediosPorGaleria

  return (
    <Stack spacing={2}>
      {bloque.medios.length === 0 && (
        <Alert severity="info">
          Una galería vacía no se puede guardar. Añade una foto o un vídeo, o quita el bloque entero.
        </Alert>
      )}

      <ListaEditable
        elementos={bloque.medios}
        onCambio={(medios) => onCambio({ medios })}
        nuevo={() => ({ ...VIDEO_NUEVO })}
        nombre="Medio"
        maximo={topes.mediosPorGaleria}
        minimo={0}
        cabecera={(medio, indice) => (
          <>
            <Chip size="small" icon={medio.tipo === 'video' ? <MovieOutlinedIcon /> : <AddPhotoAlternateOutlinedIcon />}
              label={medio.tipo === 'video' ? 'Vídeo' : 'Foto'} />
            <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
              Posición {indice + 1} de {bloque.medios.length}
            </Typography>
          </>
        )}
        pintar={(medio, cambiar, indice) => (
          <CamposDeMedio medio={medio} onCambio={cambiar} etiquetaDireccion={`Dirección del vídeo ${indice + 1}`} />
        )}
        // Las fotos se suben de una en una o muchas a la vez; los vídeos se
        // añaden aparte, y dentro se elige si son de YouTube o un clip subido.
        anadir={(
          <SubidaDeFotos
            hueco={topes.mediosPorGaleria - bloque.medios.length}
            onSubidas={anadirSubidas}
            otrasAcciones={(
              <Button startIcon={<MovieOutlinedIcon />} onClick={() => onCambio({ medios: [...bloque.medios, { ...VIDEO_NUEVO }] })} disabled={!cabenMas}>
                Añadir vídeo
              </Button>
            )}
          />
        )}
      />
    </Stack>
  )
}
