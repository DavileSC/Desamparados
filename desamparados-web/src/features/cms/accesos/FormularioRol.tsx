import { useState } from 'react'
import { Checkbox, FormControlLabel, FormGroup, TextField, Typography } from '@mui/material'
import VentanaFormulario from '../VentanaFormulario'
import { crearRol, editarRol, type RolCreado } from '../../../lib/api/accesos'
import { seccionesPorGrupo } from './catalogo'

interface Props {
  /** `null` crea uno nuevo; con un rol, lo edita. */
  rol: RolCreado | null
  onGuardado: () => void
  onCerrar: () => void
}

/**
 * Alta y edición de un rol. El padre lo monta solo mientras está abierto, con
 * `key` por rol: el estado nace de ese rol y no hay que limpiarlo al cerrar.
 */
export default function FormularioRol({ rol, onGuardado, onCerrar }: Props) {
  const [nombre, setNombre] = useState(rol?.nombre ?? '')
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set(rol?.secciones ?? []))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const limpio = nombre.trim()
  const nombreValido = limpio.length >= 2 && limpio.length <= 40
  const sucio = nombre !== (rol?.nombre ?? '') || marcadas.size !== (rol?.secciones.length ?? 0)
    || (rol?.secciones ?? []).some((c) => !marcadas.has(c))

  const alternar = (claves: string[], marcar: boolean) => setMarcadas((previo) => {
    const nuevo = new Set(previo)
    for (const c of claves) { if (marcar) nuevo.add(c); else nuevo.delete(c) }
    return nuevo
  })

  const guardar = async () => {
    setGuardando(true); setError(null)
    try {
      // Se manda en el orden del catálogo, no en el de los clics.
      const secciones = seccionesPorGrupo().flatMap((g) => g.secciones).map((s) => s.clave).filter((c) => marcadas.has(c))
      const datos = { nombre: limpio, secciones }
      if (rol) await editarRol(rol.id, datos)
      else await crearRol(datos)
      onGuardado()
    } catch (err: unknown) {
      // El 409 de nombre repetido llega con su motivo: se enseña tal cual.
      setError(err instanceof Error ? err.message : 'No se ha podido guardar el rol.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <VentanaFormulario
      abierto
      titulo={rol ? `Editar el rol ${rol.nombre}` : 'Nuevo rol'}
      sucio={sucio}
      guardando={guardando}
      puedeGuardar={nombreValido && marcadas.size > 0}
      textoGuardar={rol ? 'Guardar cambios' : 'Crear rol'}
      error={error}
      ancho="md"
      onGuardar={guardar}
      onCerrar={onCerrar}
    >
      <TextField
        label="Nombre del rol"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        fullWidth
        autoFocus
        helperText="De 2 a 40 letras."
        slotProps={{ htmlInput: { maxLength: 40 } }}
      />

      {seccionesPorGrupo().map(({ grupo, secciones }) => {
        const claves = secciones.map((s) => s.clave)
        const cuantas = claves.filter((c) => marcadas.has(c)).length
        return (
          <FormGroup key={grupo} role="group" aria-label={grupo}>
            <FormControlLabel
              label={<Typography component="span" sx={{ fontWeight: 600 }}>{grupo}</Typography>}
              control={
                <Checkbox
                  checked={cuantas === claves.length}
                  indeterminate={cuantas > 0 && cuantas < claves.length}
                  onChange={(_, marcar) => alternar(claves, marcar)}
                  slotProps={{ input: { 'aria-label': `Todo ${grupo}` } }}
                />
              }
            />
            <FormGroup sx={{ pl: 3, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              {secciones.map((s) => (
                <FormControlLabel
                  key={s.clave}
                  label={s.nombre}
                  control={<Checkbox checked={marcadas.has(s.clave)} onChange={(_, marcar) => alternar([s.clave], marcar)} />}
                />
              ))}
            </FormGroup>
          </FormGroup>
        )
      })}
    </VentanaFormulario>
  )
}
