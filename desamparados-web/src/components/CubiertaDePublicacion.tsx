import { Box } from '@mui/material'
import type { Publicacion, TintaDePortada, TintaDeZona } from '../types'
import TINTAS from '../../../shared/tinta-de-portada.json'
import { CORMORANT } from '../features/actualidad/agenda/letraAlmanaque'
import { SERIF, TINTA } from '../features/inicio/estilos'
import { site } from '../config/site'
import { propsDeFoto } from '../lib/fotoSubida'
import { alfa } from '../theme/marca'
import { CATEGORIAS, PAPEL_DE_TAPA, anio, mes } from './datosDeCubierta'

/*
 * La tapa de una publicación, «foto callada». La comparten el bloque de la
 * portada y las páginas de la Newsletter y del Dossier de prensa: un mismo
 * número tiene que verse igual en los tres sitios. Mide su letra en `cqw`,
 * así que quien la pone le da `containerType: 'inline-size'`.
 */

// Las de la cubierta: las mismas con que la API mide el contraste al guardar.
const LETRA: Record<TintaDeZona['letra'], string> = { clara: TINTAS.letraClara, oscura: TINTAS.letraOscura }
const VELO: Record<TintaDeZona['letra'], string> = { clara: TINTAS.veloOscuro, oscura: TINTAS.veloClaro }
// Con foto pero sin tinta calculada (no se pudo leer): letra clara con un velo
// que se lee sobre casi todo, como la sombra que llevaba la tapa antes.
const TINTA_DE_SIEMPRE: TintaDePortada = { arriba: { letra: 'clara', velo: 0.5 }, abajo: { letra: 'clara', velo: 0.5 } }
const SIN_FOTO: TintaDePortada = { arriba: { letra: 'oscura', velo: 0 }, abajo: { letra: 'oscura', velo: 0 } }

/** Lo que identifica el ejemplar al pie: el número del boletín («N.º 12»), el curso de un anuario («2025 – 2026») o, si no, el año. */
function referencia(publicacion: Publicacion) {
  const numero = publicacion.titulo.match(/n\.?\s*º\s*(\d+)/i)
  if (numero) return `N.º ${numero[1]}`
  const curso = publicacion.titulo.match(/(\d{4})\s*[-–/]\s*(\d{4})/)
  if (curso) return `${curso[1]} – ${curso[2]}`
  return String(anio(publicacion.fecha))
}

const versalitas = { fontFamily: SERIF, fontWeight: 500, textTransform: 'uppercase' } as const

/**
 * Velo bajo el texto de una zona: lleno donde va la letra y se apaga hacia la
 * foto. `hacia` es el borde de la tapa del que sale.
 */
function velo({ letra, velo: opacidad }: TintaDeZona, hacia: 'arriba' | 'abajo') {
  if (opacidad <= 0) return 'none'
  const lleno = alfa(VELO[letra], opacidad)
  const nada = alfa(VELO[letra], 0)
  return hacia === 'arriba'
    ? `linear-gradient(180deg, ${lleno} 0, ${lleno} 20%, ${nada} 36%)`
    : `linear-gradient(0deg, ${lleno} 0, ${lleno} 12%, ${nada} 26%)`
}

/**
 * Tapa del ejemplar, «foto callada»: la foto entera manda y el texto va
 * pequeño en dos sitios, el nombre arriba y número y fecha abajo. La letra de
 * cada sitio (clara u oscura) y el velo justo para leerla los calcula la API
 * con la foto (`tintaPortada`), así una foto limpia queda sin sombra. Sin
 * portada, papel crema con la letra oscura. `sizes` es el ancho al que se pide
 * la foto: quien pinte la tapa más grande de lo normal pasa el suyo.
 */
export default function CubiertaDePublicacion({ publicacion, sizes = '(min-width: 900px) 300px, 240px' }: { publicacion: Publicacion; sizes?: string }) {
  const tinta = publicacion.imagen ? (publicacion.tintaPortada ?? TINTA_DE_SIEMPRE) : SIN_FOTO
  const mesLargo = mes(publicacion.fecha)
  return (
    <Box sx={{ position: 'relative', height: '100%', overflow: 'hidden', backgroundColor: publicacion.imagen ? TINTA : PAPEL_DE_TAPA }}>
      {publicacion.imagen && (
        <Box component="img" {...propsDeFoto(publicacion.imagen, sizes)} alt="" sx={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
      )}
      <Box sx={{ position: 'absolute', inset: 0, background: velo(tinta.arriba, 'arriba') }} />
      <Box sx={{ position: 'absolute', inset: 0, background: velo(tinta.abajo, 'abajo') }} />
      <Box sx={{ position: 'absolute', left: '7cqw', top: '7cqw', color: LETRA[tinta.arriba.letra] }}>
        <Box component="span" sx={{ display: 'block', fontFamily: CORMORANT, fontStyle: 'italic', fontWeight: 500, fontSize: '12cqw', lineHeight: 1 }}>
          {CATEGORIAS[publicacion.categoria].nombre.split(' ')[0]}
        </Box>
        <Box component="span" sx={{ ...versalitas, display: 'block', mt: '2.6cqw', fontSize: '3.3cqw', letterSpacing: '0.3em' }}>{site.tipo}</Box>
      </Box>
      <Box
        sx={{
          ...versalitas,
          position: 'absolute',
          left: '7cqw',
          right: '7cqw',
          bottom: '5.6cqw',
          display: 'flex',
          justifyContent: 'space-between',
          gap: 1,
          pt: '2.6cqw',
          borderTop: '1px solid currentColor',
          fontSize: '3.5cqw',
          letterSpacing: '0.2em',
          whiteSpace: 'nowrap',
          color: LETRA[tinta.abajo.letra],
        }}
      >
        <span>{referencia(publicacion)}</span>
        <span>{mesLargo.charAt(0).toUpperCase() + mesLargo.slice(1)} {anio(publicacion.fecha)}</span>
      </Box>
    </Box>
  )
}
