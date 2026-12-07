import { useState } from 'react'
import { FormControlLabel, Switch } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useNumeroVisible, CLAVE_NUMERO_VISIBLE } from '../../../hooks/useNumeroVisible'
import { guardarNumeroVisible } from '../../../lib/api/numeroVisible'

interface Props {
  onHecho: (texto: string) => void
  onError: (texto: string) => void
}

/**
 * «Enseñar número y antigüedad»: apagado de partida, porque los números que
 * trae el censo importado no son los de Secretaría. Mientras siga apagado, el
 * hermano no ve ni su número ni su antigüedad, y aprobar un alta no da número.
 */
export default function InterruptorNumeroVisible({ onHecho, onError }: Props) {
  const queryClient = useQueryClient()
  const visible = useNumeroVisible()
  const [guardando, setGuardando] = useState(false)

  const cambiar = async (siguiente: boolean) => {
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
    <FormControlLabel
      control={<Switch checked={visible} disabled={guardando} onChange={(_, marcado) => void cambiar(marcado)} />}
      label="Enseñar número y antigüedad"
    />
  )
}
