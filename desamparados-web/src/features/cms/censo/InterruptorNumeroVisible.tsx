import { useState } from 'react'
import { ListItemText, MenuItem, Switch } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useNumeroVisible, CLAVE_NUMERO_VISIBLE } from '../../../hooks/useNumeroVisible'
import { guardarNumeroVisible } from '../../../lib/api/numeroVisible'

interface Props {
  /** Se ha pulsado: el menú que lo lleva se cierra. */
  onCambiar: () => void
  onHecho: (texto: string) => void
  onError: (texto: string) => void
}

/**
 * «Enseñar número y antigüedad»: apagado de partida, porque los números que
 * trae el censo importado no son los de Secretaría. Mientras siga apagado, el
 * hermano no ve ni su número ni su antigüedad, y aprobar un alta no da número.
 */
export default function InterruptorNumeroVisible({ onCambiar, onHecho, onError }: Props) {
  const queryClient = useQueryClient()
  const visible = useNumeroVisible()
  const [guardando, setGuardando] = useState(false)

  const cambiar = async (siguiente: boolean) => {
    onCambiar()
    setGuardando(true)
    try {
      const { visible: guardado } = await guardarNumeroVisible(siguiente)
      queryClient.setQueryData(CLAVE_NUMERO_VISIBLE, { visible: guardado })
      onHecho(guardado
        ? 'Los hermanos ya ven su número y su antigüedad, y las altas que se aprueben reciben número.'
        : 'Los hermanos ya no ven su número ni su antigüedad, y las altas que se aprueben entran sin número.')
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'No se ha podido cambiar.')
    } finally { setGuardando(false) }
  }

  return (
    <MenuItem role="menuitemcheckbox" aria-checked={visible} disabled={guardando} onClick={() => void cambiar(!visible)}>
      <ListItemText>Enseñar número y antigüedad</ListItemText>
      {/* Solo el dibujo: quien se pulsa y dice si está puesto es la opción del menú. */}
      <Switch checked={visible} size="small" tabIndex={-1} aria-hidden="true" slotProps={{ input: { 'aria-hidden': true, tabIndex: -1 } }} sx={{ ml: 2, pointerEvents: 'none' }} />
    </MenuItem>
  )
}
