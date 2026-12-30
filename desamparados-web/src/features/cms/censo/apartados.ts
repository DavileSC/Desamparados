/** Los cuatro apartados de la ficha del censo: pestañas en escritorio, desplegables en el móvil. */
export const APARTADOS = [
  { clave: 'personales', titulo: 'Personales' },
  { clave: 'contacto', titulo: 'Contacto' },
  { clave: 'familia', titulo: 'Familia' },
  { clave: 'procesion', titulo: 'Procesión y recibos' },
] as const

export type Apartado = (typeof APARTADOS)[number]['clave']
