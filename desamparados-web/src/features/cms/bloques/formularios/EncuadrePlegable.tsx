import { useId, useState } from 'react'
import { Box, Button, Slider, Stack, Typography } from '@mui/material'
import FotoAcercada from '../../../../components/bloques/FotoAcercada'
import EncuadreDeFoto, { type RecorteDeFoto } from '../../EncuadreDeFoto'
import { ENCUADRE_CENTRADO } from '../../../../lib/encuadre'

/** Lo que se guarda: el punto que queda a la vista y, si hay zoom, cuánto (100-300). */
export interface EncuadreGuardado { x: number; y: number; acercar?: number }

/** Una vista previa del recorte con el zoom aplicado: su nombre, su ancho a escala y la proporción del marco. */
export interface VistaDelEncuadre { nombre: string; ancho: number; proporcion: string }

/**
 * «Encuadrar la foto», plegado: la mayoría de las fotos no lo necesitan. Lo
 * comparten el detalle del ajuar y las tarjetas con foto.
 *
 * Sin `conAcercar` solo se elige el punto y se enseñan los `recortes` de
 * siempre; con él hay además el deslizador «Acercar» y las `vistas` con el
 * zoom aplicado. `cubrir` es la base de esas vistas: el recorte `cover` de las
 * tarjetas, en vez de la foto entera del ajuar.
 */
export default function EncuadrePlegable({ foto, valor, onCambio, conAcercar = false, cubrir = false, recortes = [], vistas = [], ayuda }: {
  foto: string
  valor: EncuadreGuardado | undefined
  onCambio: (encuadre: EncuadreGuardado) => void
  conAcercar?: boolean
  cubrir?: boolean
  recortes?: readonly RecorteDeFoto[]
  vistas?: readonly VistaDelEncuadre[]
  ayuda?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const idAcercar = useId()
  if (foto === '') return null
  const encuadre = valor ?? ENCUADRE_CENTRADO
  const acercar = valor?.acercar ?? 100
  return (
    <Stack spacing={1}>
      <Button size="small" color="inherit" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}>
        {abierto ? 'Cerrar el encuadre' : 'Encuadrar la foto'}
      </Button>
      {abierto && (
        <>
          {/* Mover el punto no puede borrar el zoom que ya tenía. */}
          <EncuadreDeFoto foto={foto} valor={encuadre} onCambio={(punto) => onCambio({ ...valor, ...punto })}
            recortes={recortes} ayuda={ayuda} />
          {conAcercar && (
            <Stack spacing={1.5}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', columnGap: 2, alignItems: 'center' }}>
                <Typography id={idAcercar} variant="body2">Acercar</Typography>
                <Slider size="small" aria-labelledby={idAcercar} value={acercar / 100} min={1} max={3} step={0.1}
                  // Se guarda el entero (140) y no el decimal: 1,4 × 100 en coma flotante no es 140 exacto.
                  onChange={(_, v) => onCambio({ ...encuadre, acercar: Math.round((v as number) * 100) })}
                  getAriaValueText={(v) => `${v.toLocaleString('es-ES')}×`} />
                <Typography variant="body2" sx={{ minWidth: 40, textAlign: 'right' }}>{`${(acercar / 100).toLocaleString('es-ES')}×`}</Typography>
              </Box>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-end' }}>
                {vistas.map((vista) => (
                  <Box key={vista.nombre} sx={{ width: vista.ancho }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>{vista.nombre}</Typography>
                    <Box sx={{ position: 'relative', aspectRatio: vista.proporcion, bgcolor: '#17151a', borderRadius: 0.5, overflow: 'hidden' }}>
                      <Box sx={{ position: 'absolute', inset: 0 }}>
                        <FotoAcercada url={foto} alt="" sizes="160px" x={encuadre.x} y={encuadre.y} acercar={acercar} cubrir={cubrir} />
                      </Box>
                    </Box>
                  </Box>
                ))}
              </Box>
            </Stack>
          )}
        </>
      )}
    </Stack>
  )
}
