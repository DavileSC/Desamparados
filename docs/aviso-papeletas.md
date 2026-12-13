# Aviso de papeletas en el área del hermano

Aprobado por el usuario el 13-12-2026. Maquetas:
https://claude.ai/artifact/X2kDCQt1yUGWH5PpZApPU1 (1 escritorio, 2 móvil).

## Cuándo

- Plazo abierto: una salida de `miProcesion()` (`GET /procesion/mi-estado`,
  `lib/api/procesion.ts`) con `abierto: true`. Módulo `procesion` encendido.
- «Falta alguien»: alguna ficha **activa** de `fichas` (la API trae también
  las `activo: false`: filtrarlas) sin `solicitud` ni `papeleta` en
  `porSalida[slug]` de esa salida. Con pedirla basta (PENDIENTE); recogida
  llega como `papeleta`; cancelada no llega y cuenta como sin pedir.
- Varias salidas abiertas a la vez (raro): se usa la primera con alguien sin
  pedir.

## Qué

1. **Etiqueta «Plazo abierto»** en la entrada «Procesión» del menú
   (`app/areaHermanoNavegacion.ts`, `app/MarcoAreaHermano.tsx`) mientras haya
   una salida con el plazo abierto, aunque ya la hayan pedido todos. En el
   móvil, además, un punto dorado en el botón del menú, con el `aria-label`
   que lo diga.
2. **Franja** arriba del contenido en todas las páginas del área, mientras
   falte alguien: «**Está abierta la solicitud de papeletas.** Falta por pedir
   la tuya y la de Pablo.» + enlace «Pedir las papeletas →» a
   `/area-hermano/procesion`. Sin cerrar. Frase por casos: solo el titular
   «la tuya»; solo familiares «la de Pablo y la de Lucía»; nombres de pila.
   No sale en la propia página de Procesión.
3. **Ventana** (Dialog de MUI) al entrar en el área, mientras falte alguien:
   antetítulo «Procesión <año>» (`salidas[].year`), título «Ya puedes pedir tu
   papeleta de sitio» (sin titular en la cuenta: «Ya se pueden pedir las
   papeletas de sitio»), «Está abierta la solicitud. En tu cuenta falta por
   pedirla:», lista de las fichas activas con «Sin pedir» / «✓ Pedida» («(tú)»
   tras el titular), botones «Pedir las papeletas» (va a Procesión y cierra) y
   «Ahora no», y la casilla «No volver a mostrar este año».
   - «Ahora no» (o cerrar): no vuelve en esta sesión del navegador
     (`sessionStorage`).
   - Con la casilla marcada al cerrar por cualquier botón: `localStorage`
     con clave por cuenta, salida y año (`aviso-papeletas:<userId>:<slug>:<year>`),
     con `try/catch` como `features/procesion/useSalidas.ts`. El año que viene
     la clave cambia y vuelve a salir.
   - No sale en la página de Procesión.

Los datos se piden con React Query (clave propia) y se refrescan al cambiar
de página, para que la franja y la ventana desaparezcan en cuanto se pide la
papeleta en Procesión (o invalidar la clave al pedir allí).

Solo web: no se toca la API. Textos con «Grupo Parroquial» si hiciera falta,
nunca «Hermandad». Botones de 44 px como mínimo, sin desbordar a 390 px.
