import type { ComponentType } from 'react'
import PersonIcon from '@mui/icons-material/Person'
import FamilyRestroomIcon from '@mui/icons-material/FamilyRestroom'
import DirectionsWalkIcon from '@mui/icons-material/DirectionsWalk'
import ReceiptIcon from '@mui/icons-material/Receipt'
import CampaignIcon from '@mui/icons-material/Campaign'
import MailOutlinedIcon from '@mui/icons-material/MailOutlined'
import type { Modulo } from '../domain/modulos'

interface EntradaArea {
  label: string
  href: string
  icono: ComponentType
  /** De qué módulo es: apagado, no sale. Recibos es del núcleo; el pago en línea dentro de ella, no. */
  modulo: Modulo
  /**
   * No es una pantalla del área sino un botón que abre la ventana de escribir a
   * Secretaría. Sigue saliendo solo si los datos del Grupo traen su correo
   * (`useContacto()`), como cuando era un `mailto:`.
   */
  correo?: boolean
}

/**
 * El menú del área de hermanos. Fuera del componente, como el del CMS
 * (`cmsNavegacion.ts`): la guardiana de módulos lo lee y los tests lo cruzan.
 */
export const entradasDelArea: EntradaArea[] = [
  { label: 'Mi perfil', href: '/area-hermano/perfil', icono: PersonIcon, modulo: 'nucleo' },
  // Las fichas de quienes están a su cargo: un menor apuntado por su padre, su
  // tío o su padrino. Sin esta pantalla, el alta de un menor solo se podía
  // hacer el día del registro y nunca más.
  { label: 'Mi familia', href: '/area-hermano/familia', icono: FamilyRestroomIcon, modulo: 'nucleo' },
  { label: 'Procesión', href: '/area-hermano/procesion', icono: DirectionsWalkIcon, modulo: 'procesion' },
  { label: 'Recibos', href: '/area-hermano/recibos', icono: ReceiptIcon, modulo: 'nucleo' },
  // Los avisos enteros, de la Junta y personales: el aviso del móvil solo trae dos líneas.
  { label: 'Avisos', href: '/area-hermano/avisos', icono: CampaignIcon, modulo: 'nucleo' },
  { label: 'Contacto', href: 'mailto:', icono: MailOutlinedIcon, modulo: 'nucleo', correo: true },
]
