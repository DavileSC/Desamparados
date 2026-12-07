import { useState, type ReactNode } from 'react'
import { Button, IconButton, Stack, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import { useAlDia } from '../../../../hooks/useAlDia'
import { intercambiar, siguienteClave } from './comunes'
import { useSeguirAlMover } from '../../useSeguirAlMover'

/**
 * Una lista de piezas iguales dentro de un bloque (los botones, las preguntas,
 * los hitos, las fotos de una galería): cada una en su recuadro con subir,
 * bajar y quitar, y un botón para añadir otra. Los límites son los del
 * servidor, que lee el mismo JSON de topes: aquí solo se evita ofrecer lo que
 * se va a rechazar.
 *
 * Cada pieza lleva una clave estable (ver `comunes.ts`) que se mueve con ella:
 * con la posición por clave, un campo con estado propio (las horas del
 * horario, una foto subiendo en una tarjeta) se quedaba en su sitio al subir o
 * bajar la pieza y enseñaba lo de la vecina.
 */
export default function ListaEditable<T>({ elementos, onCambio, nuevo, nombre, maximo, minimo = 1, pintar, cabecera, anadir }: {
  elementos: T[]
  onCambio: (elementos: T[]) => void
  /** Un elemento recién añadido, en blanco. */
  nuevo: () => T
  /** Cómo se llama cada pieza: «Botón», «Pregunta». */
  nombre: string
  maximo: number
  minimo?: number
  pintar: (elemento: T, cambiar: (cambios: Partial<T>) => void, indice: number) => ReactNode
  /** Lo que va a la izquierda de las flechas; por defecto, «Pregunta 2». */
  cabecera?: (elemento: T, indice: number) => ReactNode
  /**
   * Otra forma de añadir, en lugar del botón: la galería sube fotos en tandas.
   * Lo que añada al final de la lista conserva las claves de las demás.
   */
  anadir?: ReactNode
}) {
  const [claves, setClaves] = useState(() => elementos.map(siguienteClave))
  const { fila, seguir } = useSeguirAlMover<number>()
  // Una lista que cambia de largo sin pasar por aquí: si solo crece por el
  // final (la subida de la galería), las filas de antes guardan su clave y una
  // subida en curso no se pierde; si no (deshacer), claves nuevas para todas.
  const [vistos, setVistos] = useState(elementos)
  if (vistos !== elementos) {
    setVistos(elementos)
    if (claves.length !== elementos.length) {
      const soloCrece = elementos.length > claves.length && vistos.every((e, i) => e === elementos[i])
      setClaves(soloCrece ? [...claves, ...elementos.slice(claves.length).map(siguienteClave)] : elementos.map(siguienteClave))
    }
  }

  // Los cambios de una fila se buscan por su clave en la lista de ESE momento:
  // una foto termina de subir segundos después, y para entonces la fila puede
  // haberse movido o quitado, y otras haber cambiado.
  const cambiar = useAlDia((clave: number | undefined, cambios: Partial<T>) => {
    const indice = clave === undefined ? -1 : claves.indexOf(clave)
    if (indice < 0) return
    onCambio(elementos.map((e, i) => (i === indice ? { ...e, ...cambios } : e)))
  })
  const mover = (indice: number, destino: number) => {
    setClaves((actuales) => intercambiar(actuales, indice, destino))
    onCambio(intercambiar(elementos, indice, destino))
  }
  const quitar = (indice: number) => {
    setClaves((actuales) => actuales.filter((_, i) => i !== indice))
    onCambio(elementos.filter((_, i) => i !== indice))
  }
  const anadirUno = () => {
    setClaves((actuales) => [...actuales, siguienteClave()])
    onCambio([...elementos, nuevo()])
  }
  const sobran = elementos.length > minimo
  const caben = elementos.length < maximo

  return (
    <Stack spacing={2}>
      {elementos.map((elemento, indice) => (
        <Stack key={claves[indice] ?? indice} ref={fila(claves[indice] ?? indice)} spacing={1.5} sx={{ p: { xs: 1.5, sm: 2 }, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            {cabecera
              ? cabecera(elemento, indice)
              : <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>{nombre} {indice + 1}</Typography>}
            <Tooltip title="Subir"><span>
              <IconButton size="small" aria-label={`Subir: ${nombre.toLowerCase()} ${indice + 1}`} disabled={indice === 0}
                onClick={() => { mover(indice, indice - 1); seguir(claves[indice] ?? indice - 1) }}><ArrowUpwardIcon fontSize="small" /></IconButton>
            </span></Tooltip>
            <Tooltip title="Bajar"><span>
              <IconButton size="small" aria-label={`Bajar: ${nombre.toLowerCase()} ${indice + 1}`} disabled={indice === elementos.length - 1}
                onClick={() => { mover(indice, indice + 1); seguir(claves[indice] ?? indice + 1) }}><ArrowDownwardIcon fontSize="small" /></IconButton>
            </span></Tooltip>
            <Tooltip title={sobran ? 'Quitar' : `El bloque necesita al menos ${minimo}`}><span>
              <IconButton size="small" color="error" aria-label={`Quitar: ${nombre.toLowerCase()} ${indice + 1}`} disabled={!sobran}
                onClick={() => quitar(indice)}><DeleteOutlineIcon fontSize="small" /></IconButton>
            </span></Tooltip>
          </Stack>
          {pintar(elemento, (cambios) => cambiar(claves[indice], cambios), indice)}
        </Stack>
      ))}
      {anadir ?? (
        <Button startIcon={<AddIcon />} onClick={anadirUno} disabled={!caben} sx={{ alignSelf: 'flex-start' }}>
          Añadir {nombre.toLowerCase()}
        </Button>
      )}
      {!caben && <Typography variant="caption" color="text.secondary">Caben {maximo} como mucho.</Typography>}
    </Stack>
  )
}
