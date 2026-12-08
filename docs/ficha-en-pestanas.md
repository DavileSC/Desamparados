# Ficha del hermano en pestañas y ropa antigua y nueva

Pedido y aprobado el 08-12-2026 (PC A), con «adelante» para hacerlo en una
sesión nueva. Maquetas elegidas: https://claude.ai/artifact/5Aw9QuJV1Eo6npa8BC4NN6
(1, ordenador; 2, móvil).

## Por qué

El Grupo está cambiando la numeración de túnicas y capirotes/faraonas (p. ej.
túnica 145-83 → L-32) y le han pedido **mantener las dos** un tiempo para
irse haciendo a la nueva. Hoy la antigua solo la escribe la importación y no
se edita; quien se da de alta a mano no la puede tener. Y la página de editar
hermano es demasiado larga.

## Qué se hace

**CMS → Hermanos → editar ficha (`HermanoEditPage.tsx`):**

- **Ordenador:** cuatro pestañas: Datos personales, Contacto, Grupo Parroquial
  y Procesión. «Cuenta y tutor» va al final de Contacto. La barra de guardar es
  la de siempre, para toda la ficha.
- **Móvil:** las cuatro partes como **desplegables** (una abierta a la vez; la
  cabecera cerrada lleva un resumen: el correo en Contacto, la fecha de alta en
  Grupo Parroquial…).
- Un error de validación al guardar tiene que llevar a la pestaña o desplegable
  donde está el campo (si no, no se ve).
- **Procesión:** puesto, altura de hombro y túnica propia; debajo, «Ropa» en dos
  columnas **Antigua** y **Nueva** con dos filas: **nº de túnica** y **nº de
  capirote o faraona**. Las cuatro se editan (`tunicaAntigua`, `tocadoAntiguo`,
  `tunicaNueva`, `tocadoNuevo`): los antiguos entran en el esquema de edición
  (hoy solo los escribe la importación).

**No hay talla** (decisión del usuario): fuera de la vista el campo «Talla de
túnica» (`Hermano.tunica`), `tallaAntigua` y `tallaNueva`, en la ficha y en la
mesa (Túnicas: fuera «Talla nueva»; `lineaDelAnioPasado` sin talla). El panel
de tallas (`panel.service.ts`, `porTalla`), el filtro del censo y la línea
«Túnica» de la papeleta PDF leen hoy `tunica`: revisarlos (la papeleta, mejor
con el nº de túnica prestado o el nuevo). **Sin migración:** las columnas se
quedan, para no perder lo que trajo la importación en `tallaAntigua`; se
borran más adelante si el usuario lo pide.

## El ropero aún no está renumerado (08-12)

La mesa presta la túnica buscando en el inventario (`Prenda.numero`) el número
exacto. Hoy el inventario sigue con la numeración antigua, así que la nueva no
se encuentra. Propuesta (decisión mía, reversible): mientras tanto,
`propuestaDeRopa` busca primero el número nuevo y, si no está en el ropero, el
antiguo; lo mismo para el tocado. Confirmarlo con el usuario al empezar.

## Ficheros

`HermanoEditPage.tsx` (y su test), `mesa/ZonaTunicas.tsx`, `lib/ropaAntigua.ts`,
`lib/api/hermanos.ts`, `lib/api/mesa.ts`; en la API `schemas/hermano.schema.ts`
(`ropaNuevaSchema` → con los antiguos), `services/hermanos/comunes.ts`,
`domain/mesa-procesion.ts` (`propuestaDeRopa`), `services/procesion/mesa.service.ts`
y `zonas.service.ts`, `panel.service.ts`, `procesion/papeleta-pdf.ts`.
