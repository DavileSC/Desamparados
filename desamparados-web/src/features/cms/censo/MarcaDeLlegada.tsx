import { Chip } from '@mui/material'

/**
 * Por qué puerta entró el alta: «Ya soy hermano» o «Quiero hacerme hermano».
 * Es lo que dice quien la rellenó, no un dato comprobado: Secretaría lo coteja
 * con el censo. Las dos se escriben, porque con una sola la falta de etiqueta
 * no se notaba. El azul va fijo: el `info.dark` del modo oscuro es más claro y
 * la letra blanca no llega al contraste de texto.
 */
export default function MarcaDeLlegada({ yaEsHermano }: { yaEsHermano: boolean }) {
  return (
    <Chip
      component="span"
      size="small"
      label={yaEsHermano ? 'Ya es hermano' : 'Quiere hacerse hermano'}
      sx={{ fontWeight: 600, verticalAlign: 'middle', ...(yaEsHermano ? { backgroundColor: '#01579b', color: '#fff' } : { color: 'text.primary' }) }}
    />
  )
}
