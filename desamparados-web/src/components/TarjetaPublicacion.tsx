import { useState } from 'react'
import { Box, Typography } from '@mui/material'
import TarjetaCristal from './TarjetaCristal'
import type { Publicacion } from '../types'
import Hueso, { Lineas } from './esqueleto/Hueso'
import { propsDeFoto } from '../lib/fotoSubida'
import { RUTA_ESCUDO } from './EscudoDelGrupo'

interface TarjetaPublicacionProps {
  publicacion: Publicacion
}

export default function TarjetaPublicacion({ publicacion }: TarjetaPublicacionProps) {
  // Una portada cuyo fichero ya no está se quita, como si no la tuviera: mejor
  // que el icono de imagen rota ocupando la cabeza de la tarjeta.
  const [portadaRota, setPortadaRota] = useState<string | null>(null)
  const rotuloCategoria =
    publicacion.categoria === 'boletin'
      ? 'Newsletter'
      : publicacion.categoria === 'dossier'
        ? 'Dossier de prensa'
        : publicacion.categoria === 'anuario'
          ? 'Anuario'
          : 'Historia'

  return (
    <TarjetaCristal
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
        '&:hover': { background: 'rgba(255, 255, 255, 0.05)' },
      }}
    >
      <Box
        component="a"
        href={publicacion.archivoUrl || '#'}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          textDecoration: 'none',
          color: 'inherit',
        }}
      >
        {!publicacion.imagen || portadaRota === publicacion.imagen ? (
          // Sin portada (o con una que no carga), una placa velada con el escudo,
          // como las noticias sin foto: todas las tarjetas miden lo mismo.
          <Box
            data-testid="placa-publicacion"
            aria-hidden="true"
            sx={{ height: 180, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'linear-gradient(160deg, #262227 0%, #141214 100%)' }}
          >
            <Box component="img" src={RUTA_ESCUDO} alt="" sx={{ width: 84, opacity: 0.16, filter: 'grayscale(1) brightness(1.6)' }} />
          </Box>
        ) : (
          <Box
            component="img"
            {...propsDeFoto(publicacion.imagen, '(min-width: 1200px) 400px, (min-width: 600px) 50vw, 100vw', () => setPortadaRota(publicacion.imagen ?? null))}
            alt={publicacion.titulo}
            loading="lazy"
            decoding="async"
            sx={{
              width: '100%',
              height: 180,
              objectFit: 'cover',
              opacity: 0.85,
              transition: 'transform 0.5s ease, opacity 0.3s ease',
              '&:hover': { transform: 'scale(1.03)', opacity: 1 },
            }}
          />
        )}
        <Box sx={{ p: 3, flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Typography variant="overline" sx={{ color: 'secondary.main', fontSize: '11px', mb: 1 }}>
            {rotuloCategoria}
          </Typography>
          <Typography variant="h5" component="h3" sx={{ color: 'text.primary', mb: 1, fontSize: '20px' }}>
            {publicacion.titulo}
          </Typography>
          {publicacion.descripcion && (
            <Typography variant="body2" sx={{ color: 'text.secondary', flex: 1 }}>
              {publicacion.descripcion}
            </Typography>
          )}
          <Typography variant="caption" sx={{ display: 'block', mt: 2, color: 'text.secondary', opacity: 0.7 }}>
            {new Date(publicacion.fecha).toLocaleDateString('es-ES', {
              year: 'numeric',
              month: 'long',
            })}
          </Typography>
        </Box>
      </Box>
    </TarjetaCristal>
  )
}

/** La tarjeta mientras llega la publicación: la portada, y tipo, título, descripción y fecha en huesos. */
export function TarjetaPublicacionEsqueleto() {
  return (
    <TarjetaCristal sx={{ height: '100%', overflow: 'hidden' }}>
      <Hueso sx={{ height: 180, borderRadius: 0 }} />
      <Box sx={{ p: 3 }}>
        <Box sx={{ mb: 1 }}><Lineas anchos={['30%']} linea={29.3} grosor={8} /></Box>
        <Box sx={{ mb: 1 }}><Lineas anchos={['82%']} linea={26.7} grosor={14} /></Box>
        <Lineas anchos={['100%', '64%']} linea={20} grosor={9} />
        <Box sx={{ mt: 2 }}><Lineas anchos={['40%']} linea={19.9} grosor={8} /></Box>
      </Box>
    </TarjetaCristal>
  )
}
