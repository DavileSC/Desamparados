import { useEffect, useRef } from 'react'
import { Box, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import Boton from '../../../components/Boton'
import { useContacto } from '../../../hooks/useContacto'
import { SERIF } from '../../inicio/estilos'
import { FILETE_TARJETA } from './temaTarjeta'
import { secretariaEnLaSede } from './secretariaEnLaSede'

interface SolicitudRecibidaProps {
  nombre: string
  email: string
  /** Quien solo apunta a un menor no se hace hermano: lo que toca no es lo mismo. */
  soloMenores?: boolean
  /**
   * Los otros adultos apuntados. Quien puso su acceso en el formulario ya
   * tiene cuenta; a quien no estaba le llega una invitación para ponerlo.
   */
  adultos?: { nombre: string; conAcceso: boolean }[]
  /** Si a alguien le faltó la foto o la partida: si no, recordarlo sobra. */
  faltanDocumentos?: boolean
}

/** «María», «María y Juan», «María, Juan y Ana». */
const enumerar = (nombres: string[]) =>
  nombres.length <= 1 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`

/**
 * Lo que sustituye al formulario al enviar la solicitud. El servidor responde
 * lo mismo se haya tramitado o no (si el correo o un documento ya estaban
 * registrados, no lo dice: el formulario no puede servir para averiguar quién
 * está en el censo) y en los dos casos escribe al correo con lo que toca. Por
 * eso aquí no se promete nada que dependa de eso: se dice qué pasa cuando
 * Secretaría la aprueba y se remite al correo.
 *
 * Se lleva el foco al título para que quien usa teclado o lector de pantalla
 * sepa que la página ha cambiado y no se quede sobre un botón que ya no está.
 */
export default function SolicitudRecibida({ nombre, email, soloMenores = false, adultos = [], faltanDocumentos = true }: SolicitudRecibidaProps) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const contacto = useContacto()
  const horario = contacto?.secretaria.horario

  useEffect(() => {
    titulo.current?.focus({ preventScroll: true })
  }, [])

  const conAcceso = adultos.filter((a) => a.conAcceso).map((a) => a.nombre)
  const invitados = adultos.filter((a) => !a.conAcceso).map((a) => a.nombre)

  return (
    <Box role="status" aria-live="polite">
      <Typography
        ref={titulo}
        component="h2"
        tabIndex={-1}
        sx={{ fontFamily: SERIF, fontSize: { xs: 26, md: 30 }, lineHeight: 1.15, letterSpacing: '-0.01em', outline: 'none', mb: 1.5 }}
      >
        Gracias, {nombre}. Solicitud enviada.
      </Typography>
      <Typography sx={{ fontSize: 16, lineHeight: 1.65, maxWidth: '58ch', mb: 1.5 }}>
        Te hemos escrito a <strong>{email}</strong>. Secretaría revisará la solicitud y, cuando la apruebe, podrás entrar
        en el área de hermanos con ese correo y tu contraseña{soloMenores ? ' para llevar las fichas de los menores' : ''}.
      </Typography>
      <Typography sx={{ fontSize: 14, lineHeight: 1.6, maxWidth: '58ch', color: 'text.secondary', mb: 3 }}>
        Si no ves el correo en unos minutos, mira en la carpeta de correo no deseado.
      </Typography>

      <Box sx={{ borderTop: `1px solid ${FILETE_TARJETA}`, pt: 2.5, mb: 3.5, display: 'grid', gap: 1.5 }}>
        <Typography component="h3" sx={{ fontFamily: SERIF, fontSize: 21, lineHeight: 1.25 }}>
          Qué toca ahora
        </Typography>
        {faltanDocumentos && (
          <Typography sx={{ fontSize: 15, lineHeight: 1.7, maxWidth: '58ch', color: 'text.secondary' }}>
            Si no subiste alguna foto o partida de bautismo, tráela a {secretariaEnLaSede(contacto?.sede)}
            {horario ? ` (${horario.toLowerCase()})` : ''}.
          </Typography>
        )}
        {conAcceso.length > 0 && (
          <Typography sx={{ fontSize: 15, lineHeight: 1.7, maxWidth: '58ch', color: 'text.secondary' }}>
            {`${enumerar(conAcceso)} también ${conAcceso.length === 1 ? 'podrá' : 'podrán'} entrar con su correo y su contraseña cuando se apruebe, y ${conAcceso.length === 1 ? 'le llega' : 'les llega'} un aviso de que se ha creado su cuenta.`}
          </Typography>
        )}
        {invitados.length > 0 && (
          <Typography sx={{ fontSize: 15, lineHeight: 1.7, maxWidth: '58ch', color: 'text.secondary' }}>
            {`A ${enumerar(invitados)} ${invitados.length === 1 ? 'le llegará' : 'les llegará'} un correo para poner su contraseña y aceptar lo suyo. Secretaría no puede aprobar${invitados.length === 1 ? 'lo' : 'los'} hasta que lo ${invitados.length === 1 ? 'haga' : 'hagan'}.`}
          </Typography>
        )}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
        <Boton component={Link} to="/" sx={{ borderRadius: '3px' }}>
          Volver a la portada
        </Boton>
        <Boton component={Link} to="/contacto" appVariant="outline" sx={{ borderRadius: '3px' }}>
          Escribir a Secretaría
        </Boton>
      </Box>
    </Box>
  )
}
