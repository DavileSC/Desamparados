/**
 * Mete `trozo` donde está el cursor del campo (o en lugar de lo seleccionado)
 * y deja el cursor detrás. Sin campo, al final. Un `textarea` recuerda dónde
 * estaba el cursor aunque se haya ido el foco al botón del emoji.
 */
export function meterEnElCursor(campo: HTMLTextAreaElement | HTMLInputElement | null, valor: string, trozo: string, alCambiar: (nuevo: string) => void) {
  const desde = campo?.selectionStart ?? valor.length
  const hasta = campo?.selectionEnd ?? valor.length
  alCambiar(valor.slice(0, desde) + trozo + valor.slice(hasta))
  // Tras pintar el valor nuevo: antes, el navegador pondría el cursor al final.
  requestAnimationFrame(() => {
    if (!campo) return
    campo.focus()
    campo.setSelectionRange(desde + trozo.length, desde + trozo.length)
  })
}
