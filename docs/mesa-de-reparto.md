# Mesa de reparto: especificación y decisiones

Sale de `docs/traspaso-2026-12-07.md` (apartados «Maquetas elegidas» y «Mesa de
reparto, cupos y censo de la procesión»), que los pasó aquí el 08-12-2026 para
que el traspaso se lea corto. El estado de las etapas está en la hoja de ruta.

## Maquetas elegidas (07-12, tarde)

Lienzo https://claude.ai/artifact/LySLbrPWn98Fssq1qCTXTi, dos páginas.

- **Mesa de reparto: aprobada tal cual** (M1, M2 y M3). Una sola pestaña
  «Inscripción y Tesorería» (Alt+1…5: Túnicas, Listado, Preparar ropa y
  Devolución detrás). En la ficha, arriba la inscripción con el puesto del año
  pasado ya elegido y el cupo al lado («9 de 14», barra; lleno, aviso naranja
  que deja seguir); abajo «Tesorería» con «Cuota de hermano AAAA» (dice si es
  de mayor de 11 o de 11 o menos, por la edad el 1 de enero) y «Cuota de
  salida AAAA», marcadas y con el importe editable. Botones «Apuntar y cobrar
  N €» y «Apuntar sin cobrar»; si ya pidió en su área, «Confirmar y cobrar» y
  «Cancelar la inscripción». La columna derecha pasa a ser la cola
  «Pidieron la papeleta · N» (con lo que deben) y «Cómo va».
- **Regístrate: forma A** (R1): la puerta derecha, rótulo «Aún no tengo
  cuenta», título «Regístrate», texto «Date de alta en la web. Secretaría
  revisa tus datos y te avisa por correo cuando puedas entrar.», botón
  granate «Ya soy hermano» y otro con borde «Quiero hacerme hermano». El
  rótulo de la izquierda pasa de «Ya soy hermano» a **«Ya tengo cuenta»**.
  En el móvil (R3), al pie: «¿Aún no tienes cuenta? Regístrate» y los dos
  botones apilados. «Ya soy hermano» abre el formulario con los textos de R4
  (rótulo «Ya soy hermano», título «Date de alta en la web», enlace «¿Aún no
  eres hermano? Pide el ingreso»); «Quiero hacerme hermano», el de hoy. En
  Solicitudes, la marca azul «Dice que ya es hermano» junto al título (R5).
- **Sin decidir:** los importes. En las maquetas van de ejemplo 30 € (mayor
  de 11), 15 € (11 o menos) y 20 € (salida).

## Mesa de reparto, cupos y censo de la procesión (decidido el 07-12)

Los ficheros del usuario están **fuera del repo y no se suben** (datos
personales): `C:\Users\Davile\Downloads\Censo.ods`,
`recuento_puestos_procesion.ods` y `Puestos.xlsx`. Los dos `.ods` y el
`.xlsx` se leen sin pandas, abriendo el zip con Python (`content.xml` y
`sharedStrings.xml`).

1. **Número de hermano y antigüedad ocultos.** Un interruptor en el CMS,
   «Enseñar número y antigüedad», apagado. El hermano no los ve en Perfil
   (`apartados.tsx`), Credencial, Mi familia, Selector de ficha, primer acceso
   ni papeleta (tarjeta y `PapeletasDeLaFamilia`). Mientras esté apagado,
   aprobar un alta **no asigna número**: Secretaría los pone a mano.
2. **La papeleta se pide sin elegir puesto.** `ProcesionPage` deja de
   preguntarlo. Pone «Sales de lo mismo que el año pasado: X. Si quieres
   cambiar, dilo el día del reparto» y, sin año anterior, «El puesto se
   confirma en la mesa». `Solicitud.puesto` pasa a opcional (migración). La
   mesa sigue proponiendo el del año pasado.
3. **Cupo por puesto**, solo en la salida principal: una cantidad opcional en
   el catálogo (`Salida.puestos`, `PuestoDelCatalogo`). Si el puesto está
   lleno, la mesa **avisa y deja seguir** (lo decide el Hermano Mayor). Los
   35 puestos y sus cupos salen de `recuento_puestos_procesion.ods`: Trono,
   Nazareno y Guardería sin tope. Tocado: **faraona** en Guardería,
   Monaguillo Guardería y Mayordomo Guardería; **ninguno** en Trono y
   Comisión externa; **capirote** en el resto.
4. **«Mesa de procesión» pasa a «Mesa de reparto».** Inscripción y Tesorería
   van en una sola zona: arriba la inscripción y abajo «Tesorería», con dos
   importes ya rellenos y editables, **Cuota de hermano** y **Cuota de
   salida**, y el botón de cobrar.
   - Hay dos cuotas de hermano, editables en el CMS: **mayor de 11** y **11
     o menos**. Cuenta la edad cumplida **el 1 de enero** del año.
   - La cuota de salida tiene un solo precio.
   - Túnicas, Listado, Preparar ropa y Devolución no cambian.
   - **Maqueta antes de programar.**
5. **«Regístrate».** La puerta del acceso pasa de «Hazte hermano» a
   «Regístrate», con dos opciones: «Ya soy hermano» y «Quiero hacerme
   hermano». Las dos van al mismo formulario y solo cambian los textos («Date
   de alta en la web»). En Solicitudes sale marcado «Dice que ya es hermano».
   Es un sí o no, **sin fecha** (no vuelve el «hermano desde…»).
   **Maqueta antes de programar.**
6. **Importar el censo de la procesión** con el importador que ya existe
   (`censo-hoja.service.ts` y el primer acceso). Son 347 personas. **No se
   toca a nadie que ya esté en la base de producción**, ni se cuelga a nadie
   de una cuenta que ya exista: esos van a una lista aparte.
   - **DNI:** 40 no valen (letra mal, `00000000X`, «NO TIENE»…) y hay
     repetidos. Esos entran **sin DNI**.
   - **Sin fecha de nacimiento:** una persona. Entra sin ella y la pone el
     hermano. El importador hoy la exige: hay que ajustarlo.
   - **Correos compartidos:** 44, con 101 personas. El titular es quien sale
     en el correo y, si no sale nadie, el adulto de más edad. Uno lo eligió el
     usuario (memoria `censo-registro-desde-cero`). Al entrar, el titular
     revisa a los demás en «Tu familia».
   - Antes de importar, enseñarle la lista de grupos con su titular.
   - **Puestos y ropa del año pasado** (`Puestos.xlsx`, hoja «Procesion»):
     casan por nombre con los 347. Los nombres de puesto se igualan con el
     catálogo («Guarderia» → «Guardería», «Monaguilo auxiliar»…). Juan
     Fernández y Moisés Bakayoko (Trono, sin correo) no están en el censo y
     se quedan fuera.
   - **Tallas en migración:** la túnica («145-31»), la talla al hombro y el
     número de capirote o faraona del fichero se guardan como **antiguos**,
     con **campos nuevos vacíos** para que el Grupo los pase a mano.
     Confirmar al empezar qué campos nuevos quiere y dónde los rellena.
     Mirar antes el Inventario de producción para no pisar ninguna prenda.
   - Todo se le enseña antes de lanzarlo en producción.

Orden: maquetas (4 y 5) → los cinco cambios → importación.

## Plan de la importación (08-12, por pasos)

Decidido por el usuario el 08-12: **tres campos nuevos vacíos** (talla, nº de
túnica y nº de capirote o faraona) junto a los tres **antiguos** del fichero,
y se ven y rellenan **en la ficha del CMS y en la mesa (Túnicas)**.

El importador de hoy (`censo-hoja.service.ts`, `domain/censo-hoja.ts`) se
queda corto: exige nacimiento, rechaza la fila con DNI inválido, de dos DNI
repetidos deja solo el primero, el titular de un correo es el primero del
fichero con DNI, no lee puesto ni ropa y numera a los activos sin número.

- **6a · Ropa antigua y nueva.** En `Hermano`: `tallaAntigua`,
  `tunicaAntigua`, `tocadoAntiguo` (texto, como venga) y `tallaNueva`,
  `tunicaNueva`, `tocadoNuevo` (migración). Ficha del CMS (sección Procesión,
  `HermanoEditPage.tsx`): los antiguos se ven, los nuevos se editan
  (`datosProcesionSchema`, `ADMIN_EDITABLE_FIELDS`). Túnicas
  (`ZonaTunicas.tsx`, `mesa.service.ts`): se enseñan los antiguos como
  referencia y se pueden escribir los nuevos; `propuestaDeRopa` propone la
  túnica y el tocado nuevos si los hay y la papeleta del año pasado no.
- **6b · Importador.** Columnas nuevas opcionales: puesto (a la ficha,
  igualado con el catálogo), las tres antiguas y «titular» (sí/no, para fijar
  quién lleva la cuenta de un correo compartido). DNI inválido o repetido:
  la fila entra **sin DNI**, con aviso en la vista previa. Nacimiento
  opcional. Quien ya está en la base (por DNI o por nombre, apellidos y
  nacimiento) y quien trae el correo de una cuenta que ya existe **no
  entran**: salen en una lista aparte de la vista previa. Con el número
  oculto (etapa 1) no se numera a nadie. Titular de un correo compartido:
  el marcado en «titular»; si no, quien sale en el correo; si no, el adulto
  de más edad (aunque no tenga DNI).
- **6c · Preparar y lanzar.** Un script local (fuera del repo, en el
  scratchpad: datos personales) junta `Censo.ods` y `Puestos.xlsx` en un
  .xlsx con esas columnas y saca la **lista de grupos con su titular** para
  que el usuario la revise. El catálogo de los 35 puestos con cupos y
  tocados se carga en la salida principal. Prueba entera en local, y en
  producción la sube él por CMS → Hermanos → Importar, viendo antes la
  vista previa.

## Historia

- **Cierre con 503** (`138726d5`, desplegado por él: el clasificador me
  bloqueó `gh workflow run desplegar.yml`). Detalle en la hoja de ruta.

- **Vidriera desplegada en www** (verificación 47714662274 y despliegue
  47715653273, en verde, sin migración). API sana y la web sirve el código
  nuevo. Falta que el usuario la mire en el navegador. Si quiere retocarla,
  el panel de barras se rehace como dice el traspaso del 06-12.
- **Paso 11 de la apertura, hecho:** la lista final de `docs/despliegue.md`
  apunta los datos legales a `instalacion/datos-entidad.json`. En la hoja de
  ruta se cerraron «Vigilantes» y «Correo por OVH». `docs/servidor.md` y la
  skill `testing` ya iban sin `pruebas.`.

Con esto, de la apertura (fila «Apertura de la web real» de la hoja de ruta)
solo queda Search Console.
