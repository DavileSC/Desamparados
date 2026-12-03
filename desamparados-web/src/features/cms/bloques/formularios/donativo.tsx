/**
 * El formulario del bloque de donativo: el texto de arriba, el Bizum del
 * Grupo, los importes que se ofrecen y, si se quiere, los destinos entre los
 * que elige el donante. El formulario del donante y el pago son de código.
 */
import { useState } from 'react'
import { Button, IconButton, Stack, TextField, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import topes from '../../../../../../shared/topes-contenido.json'
import CampoTexto from '../../contenido/CampoTexto'
import type { Props } from './comunes'
import type { BloqueDonativo } from '../../../../lib/api/contenido'
import { leerImportes } from './leerImportes'
import { bizumValido, limpiarBizum } from '../../../../domain/bizum'

export function FormularioDonativo({ bloque, onCambio }: Props<BloqueDonativo>) {
  // Lo escrito se guarda aparte: «5, 1» a medio teclear no es aún una lista válida.
  const [importes, setImportes] = useState(bloque.importes.join(', '))
  const leidos = leerImportes(importes)
  // Al deshacer, los importes cambian sin escribir aquí: si lo escrito ya no
  // dice lo mismo que lo guardado, manda lo guardado.
  const [vistos, setVistos] = useState(bloque.importes)
  if (vistos !== bloque.importes) {
    setVistos(bloque.importes)
    if (leidos?.join() !== bloque.importes.join()) setImportes(bloque.importes.join(', '))
  }

  // Se guarda limpio: «+34 612 345 678» es como se copia, pero al banco se escribe junto.
  const [bizum, setBizum] = useState(bloque.bizum ?? '')
  const bizumLimpio = limpiarBizum(bizum)
  const bizumMal = bizumLimpio !== '' && !bizumValido(bizum)
  // Al deshacer, como con los importes: si lo guardado cambia sin escribir aquí, manda lo guardado.
  const [bizumVisto, setBizumVisto] = useState(bloque.bizum)
  if (bizumVisto !== bloque.bizum) {
    setBizumVisto(bloque.bizum)
    if (bizumLimpio !== (bloque.bizum ?? '')) setBizum(bloque.bizum ?? '')
  }

  const cambiarDestino = (i: number, valor: string) => onCambio({ destinos: bloque.destinos.map((d, j) => (j === i ? valor : d)) })

  return (
    <Stack spacing={2.5}>
      <Typography variant="body2" color="text.secondary">
        Sin pago en línea, el bloque enseña el Bizum que se ponga aquí y cómo donar desde la app del banco: el
        donativo llega a la cuenta y Tesorería lo apunta a mano. Con el pago en línea encendido, el
        donante elige el importe y paga en la página del banco, y el donativo entra solo en la
        contabilidad.
      </Typography>
      <CampoTexto
        etiqueta="Texto"
        valor={bloque.texto}
        onCambio={(texto) => onCambio({ texto })}
        ayuda="Unas líneas sobre a qué se destina lo que se da. Se puede dejar vacío."
        maxLength={topes.parrafo}
        multilinea
      />
      <TextField
        label="Bizum para donativos"
        value={bizum}
        onChange={(e) => {
          setBizum(e.target.value)
          const valido = bizumValido(e.target.value)
          if (limpiarBizum(e.target.value) === '') onCambio({ bizum: undefined })
          else if (valido) onCambio({ bizum: valido })
        }}
        error={bizumMal}
        helperText={bizumMal
          ? 'Escribe el código de ONG de Bizum (5 cifras) o el móvil de la cuenta (9 cifras, empieza por 6 o 7).'
          : 'El código de ONG que da el banco (5 cifras) o, si no hay, el móvil asociado a la cuenta. Un bloque nuevo sale con el móvil de Secretaría. Sin número y sin pago en línea, se remite a Secretaría.'}
        inputMode="numeric"
        size="small"
        fullWidth
      />
      <TextField
        label="Importes sugeridos (€)"
        value={importes}
        onChange={(e) => {
          setImportes(e.target.value)
          const lista = leerImportes(e.target.value)
          if (lista) onCambio({ importes: lista })
        }}
        error={leidos === null}
        helperText={leidos === null
          ? `Escribe de 1 a ${topes.importesPorDonativo} importes en euros enteros, entre ${topes.donativoMinimoEuros} y ${topes.donativoMaximoEuros}, separados por comas y sin repetir.`
          : 'Solo con pago en línea. Separados por comas, como «5, 10, 20, 50». El segundo sale marcado. Siempre se puede escribir otro.'}
        size="small"
        fullWidth
      />
      <Stack spacing={1.25}>
        <Typography variant="subtitle2">Destinos</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ mt: '0 !important' }}>
          Si hay destinos, el donante elige uno («Caridad», «Cultos»…): con pago en línea sale en la
          contabilidad; por Bizum, se le pide que lo ponga en el concepto. Sin destinos, no se le pregunta.
        </Typography>
        {bloque.destinos.map((d, i) => (
          <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <TextField
              label={`Destino ${i + 1}`} value={d} onChange={(e) => cambiarDestino(i, e.target.value)} size="small" fullWidth
              error={d.trim() === ''} slotProps={{ htmlInput: { maxLength: topes.etiqueta } }}
            />
            <IconButton aria-label={`Quitar el destino ${i + 1}`} onClick={() => onCambio({ destinos: bloque.destinos.filter((_, j) => j !== i) })}>
              <DeleteOutlineIcon />
            </IconButton>
          </Stack>
        ))}
        {bloque.destinos.length < topes.destinosPorDonativo && (
          <Button startIcon={<AddIcon />} onClick={() => onCambio({ destinos: [...bloque.destinos, ''] })} sx={{ alignSelf: 'flex-start' }}>
            Añadir destino
          </Button>
        )}
      </Stack>
    </Stack>
  )
}
