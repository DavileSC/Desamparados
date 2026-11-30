# Revisión de los bloques del CMS (29-11-2026)

Revisión de los 33 tipos de bloque del constructor de páginas, uno a uno: el
formulario del CMS (`features/cms/bloques/formularios/`), lo que pinta la web
(`components/bloques/`) y cómo se ven los dos en el editor. Se ha mirado el
código entero y, en el navegador (CMS local, pantalla de 1568 × 744), cada
bloque en la página que lo usa. Los ocho que no usa ninguna página (vídeo,
descargas, cuenta atrás, espacio, foto fija, relación, carrusel y donativo)
se añadieron a Parroquia **sin guardar** y se descartaron después.

Todavía no se ha tocado nada del código: esto es el listado para ir
arreglando y marcando.

**Cómo se marca:** `[ ]` pendiente · `[x]` arreglado. Cada fallo lleva su tipo:
**P** programación (falla o hace algo mal) · **C** código (repetido,
desordenado) · **L** legibilidad (no se lee o no se entiende) · **D** diseño.
«Visto» = comprobado en el navegador; el resto sale de leer el código.

---

## 0. El editor (lo que pediste)

- [x] **D** Vista previa bajo demanda. Ahora la vista en vivo ocupa 7/12 de la
  pantalla siempre y deja el editor en una columna de ~480 px; la página de
  escritorio se encoge a un tercio y no se lee (visto). Propuesta: el editor a
  todo el ancho y un botón «Vista previa» que abra la página en una pestaña o
  ventana aparte (la ruta `/cms/vista-previa/:slug` ya existe y recibe el
  borrador por `postMessage`). El «pulsar un bloque para abrirlo» puede seguir
  funcionando con esa ventana abierta.
- [x] **D** La barra de guardar es demasiado grande: `Paper` con elevación 8,
  borde, 1,5 de relleno, separada 20 px del borde y con el texto «Sin cambios
  pendientes» ocupando todo el ancho (visto). Tapa la última línea del
  formulario al bajar. Propuesta: una tira fina pegada abajo, con el estado en
  pequeño y Guardar / Descartar a la derecha; o meter Guardar arriba, junto a
  Historial.
- [x] **D** Arriba se pierden ~200 px: el título grande de la página (h1),
  «Página «Parroquia»», el `Paper` con relleno de 4 y la fila de Historial /
  Abrir la publicada (visto). Con el editor a todo el ancho, todo eso cabe en
  una sola fila.
- [x] **D** La causa de muchos fallos de abajo: los formularios usan los
  puntos de corte de la **ventana** (`md`, `sm`) para poner campos en fila, pero
  viven en una columna estrecha. En la ventana ancha creen que tienen sitio y
  no lo tienen (cronología, líneas de datos, itinerario, carrusel). Con el
  editor a todo el ancho se arregla casi solo; si no, hay que medir la columna
  (consulta de contenedor), no la ventana.
  *(30-11: el editor ya va a todo el ancho, en ea409a5f. Visto en el
  navegador el 30-11 a 1568 px: cronología, datos, itinerario y carrusel se
  ven bien; no hace falta medir la columna.)*
- [ ] **D** Un bloque recién añadido y vacío no se ve en la vista en vivo: queda
  una raya amarilla (vídeo, descargas, relación) o un hueco negro del alto de
  la pantalla (foto fija, carrusel) (visto). En el CMS debería pintar un
  «rellena este bloque» en su sitio.
- [ ] **D** El marco amarillo del bloque elegido no abarca los bloques que
  salen a sangre (detalle a detalle, foto con texto fundida): la foto se sale
  del recuadro (visto).
- [x] **D** Con «Título: izquierda», el título se pega al borde de la página
  mientras el contenido del bloque va centrado y más estrecho: título y
  contenido no se alinean (visto en Preguntas y Tarjetas de Evangelización y en
  el Calendario de Vida). `BloquesDePagina` no le pone al título el mismo
  `anchoMaximo` que al bloque (sí lo hace dentro de un pliegue).
  *(30-11: hecho. `AlineadoConElContenido` en `BloquesDePagina` mide dónde
  empieza la columna del bloque (`sangria.ts`) y deja ese margen al título a
  los dos lados, así su filete abarca lo mismo que el contenido; también el
  subtítulo dentro de un pliegue, que solo acertaba con «Estrecho». Centrado
  no cambia. Visto el 30-11 en los cinco que lo usan en la base local
  (Evangelización ×2, Vida, Grupo Joven, Sagrada Titular), también a 390 px.)*
- [x] **P** Fondo «Papel» en bloques con colores fijos oscuros: el tema pasa a
  claro dentro de la banda y el texto se vuelve oscuro sobre recuadros que
  siguen oscuros. El aviso solo existe para cronología y anillos
  (`SOLO_FONDO_OSCURO`). Afecta también a conversación (visto: las respuestas
  desaparecen), tarjetas «redondeadas» y «contorno», puertas, donativo,
  carrusel, calendario de pared y foto fija. O se añaden al aviso, o se les
  quita el fondo Papel de la lista.
  *(30-11: el usuario eligió quitarlo. `admitePapel` en
  `components/bloques/presentacion.ts`: esos bloques, y las tarjetas
  «redondeadas» y «contorno», no ofrecen Papel, y uno que ya lo tuviera
  guardado se pinta con el fondo de siempre sin tocar lo guardado. Fuera el
  aviso de cronología y anillos. Visto en el navegador el 30-11.)*
- [x] **P** Fotos que se suben mientras se escribe: `CampoImagen` llama a
  `onCambio` cuando termina la subida con la función de cuando se pulsó
  (`CampoImagen.tsx:81`). En los bloques que guardan una lista (tarjetas,
  cronología, foto fija, carrusel, detalles, calendario, descargas…) esa
  función rehace la lista entera con los datos de antes: lo que se escribió en
  otra fila durante la subida se pierde. La galería ya lo resolvió con un ref
  (`alDia`); lo limpio es que `CampoImagen` (y `CampoPdf`) usen siempre el
  `onCambio` más reciente.
- [x] **P** Claves de fila después de deshacer: `ListaEditable` las rehace si la
  lista cambia de largo, pero galería, cronología, foto fija y carrusel llevan
  su propia copia del mismo código sin ese arreglo. Tras un Ctrl+Z que añade o
  quita una fila, las claves no casan y una subida en curso puede caer en otra
  fila.
- [x] **C** Galería, cronología, foto fija y carrusel repiten a mano lo que hace
  `ListaEditable` (subir, bajar, quitar, claves, tope): ~60 líneas cada uno.
  Pasarlos a `ListaEditable` arregla de paso el punto anterior.
  *(30-11: hecho. `CampoImagen`, `CampoPdf` y `CampoVideo` entregan al
  `onCambio` más reciente (`hooks/useAlDia.ts`); `ListaEditable` busca la
  fila por su clave en la lista del momento, así que una foto cae en su fila
  aunque se haya movido y no resucita una quitada; lo añadido al final desde
  fuera conserva las claves de las demás. Galería, cronología, foto fija y
  carrusel usan ya `ListaEditable`. Pruebas en
  `bloques/__tests__/ListaEditable.test.tsx`.)*
- [ ] **D** La galería «Añadir un bloque»: las descripciones se cortan con «…»
  en la lista, y con un nombre largo («Foto fija y texto que pasa») el botón
  «Añadir» baja a otra línea y el panel necesita barra (visto).
- [ ] **L** Tamaños de letra mezclados en los formularios: las explicaciones
  van unas en `body2` grande y otras en `caption` diminuto, sin regla (visto en
  cronología, carrusel, itinerario, donativo).
- [ ] **D** En los grupos de botones (fondo, días de la semana…) el elegido
  apenas se distingue del resto: gris oscuro sobre gris oscuro (visto).
- [ ] **C** `FORMULARIOS` repite `as unknown as ComponentType<Props<never>>` 33
  veces (`formularios.ts`): una función `registrar()` lo deja en una línea.
- [ ] **C** `MESES` y `NOMBRES_DE_MES` son la misma lista dos veces en
  `nuevos.tsx`; y `nuevos.tsx` (515 líneas, 19 formularios) ya no es «los
  nuevos»: mejor un fichero por familia.

---

## 1. Texto y párrafos

- [ ] **Texto** (`texto`) — Sin fallos propios. Revisar con el editor a todo
  el ancho: el editor de texto con formato es lo que más gana.
- [ ] **Cita** (`cita`)
  - **D** El campo de foto solo sale con los estilos «Lámina» y «Retrato»; si
    se cambia de estilo, la foto sigue guardada sin verse y sin poder quitarla
    desde Contenido. Avisarlo o enseñar el campo con un «no se ve en este
    estilo».
- [ ] **Notas al margen** (`notasAlMargen`)
  - **D** La capitular deja un hueco entre la letra y el resto de la palabra
    («L a Congregación») con el texto justificado (visto).
  - **L** Con dos columnas, la segunda queda mucho más corta que la primera.
- [ ] **Preguntas plegables** (`preguntas`)
  - **D** Título a la izquierda desalineado con las preguntas (ver §0).
  - **L** La respuesta abierta sale en letra pequeña y en una columna estrecha
    al lado de una pregunta grande (visto).
- [ ] **Conversación** (`conversacion`)
  - **P** Con fondo Papel las respuestas no se leen (ver §0; visto).
  - **P** Si se borra el texto del botón con un destino ya puesto, el campo del
    destino se oculta pero la página no se puede guardar («botón sin texto o
    sin destino») y no hay dónde quitar el destino.
  - **P** Las etiquetas (`CampoEtiquetas`) guardan su propio texto y no se
    enteran del Ctrl+Z: el campo enseña lo de antes y lo siguiente que se
    escriba pisa lo deshecho.

## 2. Fotos y vídeo

- [ ] **Foto** (`foto`) — Sin fallos propios.
- [ ] **Galería** (`galeria`)
  - **P** Claves sin arreglar tras deshacer (ver §0).
  - **D** Cada clip subido se carga entero como `<video>` en el formulario
    (visto): con varios, la ficha pesa y tarda. Basta la portada.
  - **D** Con 30 medios, el formulario son 30 recuadros altos uno tras otro.
    Una rejilla de miniaturas con la ficha al pulsar se maneja mejor.
- [ ] **Vídeo** (`video`) — Nuevo y vacío no se ve en la vista (ver §0).
- [ ] **Foto con texto** (`fotoTexto`)
  - **D** En «Fundido», el texto queda pegado al borde izquierdo, sin margen
    (visto en Cultos).
- [ ] **Foto fija y texto que pasa** (`fotoFija`)
  - **L** El formulario dice que la foto «se queda quieta a un lado»; la galería
    de bloques dice que «ocupa el fondo». Uno de los dos está mal.
  - **D** Nuevo, ocupa una pantalla entera en negro en la vista (visto).
  - **P** Números del índice en blanco al 50 %: con fondo Papel no se ven.
- [ ] **Detalle a detalle** (`detalles`)
  - **D** La foto se sale del marco de selección (visto).
  - **D** El texto va en una columna de 560 px pegada a la foto, con todo el
    aire al otro lado.
- [ ] **Carrusel de piezas** (`carrusel`)
  - **D** Nuevo, un hueco negro grande en la vista (visto).
  - **L** Solo «Nombre de la pieza» lleva asterisco de obligatorio; la foto y
    su descripción también lo son y no lo dicen.
  - **P** Colores fijos oscuros (`#0c0b0d`, `#f3efe9`): con fondo Papel se
    rompe.
- [ ] **Calendario de pared** (`calendarioDePared`)
  - **D** El formulario mide 5.900 px: los doce meses abiertos con 4–5 campos
    cada uno (medido). Un mes plegable cada uno, o una rejilla de doce con la
    ficha del mes al pulsar.
  - **P** Casillas y tintas fijas: con fondo Papel se rompe.
  - **D** Título a la izquierda desalineado (ver §0).

## 3. Composición

- [ ] **Tarjetas** (`tarjetas`)
  - **P** El estilo «Índice» no pinta ni foto ni icono, y «Historias» y
    «Piezas» no pintan icono, pero el formulario los sigue pidiendo (solo los
    esconde en Numeradas y Con filete).
  - **P** La ayuda dice que la descripción de la foto es «obligatoria con foto»,
    pero el aviso del CMS antes de guardar no lo comprueba.
  - **P** «Redondeadas» y «Contorno» con fondo Papel: texto oscuro sobre
    recuadro oscuro.
  - **D** Con 9 tarjetas son 54 campos seguidos (visto en Pasionistas).
- [ ] **Llamada** (`llamada`) — Sin fallos propios.
- [ ] **Botones** (`botones`)
  - **L** Un botón nuevo nace «Secundario» y el primero del bloque nuevo nace
    «Principal»: sin explicar por qué.
- [ ] **Espacio** (`espacio`) — Sin fallos propios.
- [ ] **Sección plegable** (`pliegue`) — Sin fallos propios.
- [ ] **Dibujo con texto** (`dibujo`)
  - **P** Al subir la ilustración se guarda `{ ...bloque.foto, url, alt }` del
    momento de pulsar: si mientras sube se escribe la descripción o se marca
    «Generada con IA», se pierde.
  - **D** El interruptor «Generada con IA» va sangrado respecto a los demás
    campos (visto).
- [ ] **Tres anillos** (`anillos`) — Sin fallos propios. En «Foco», las dos
  palabras sin enfocar van tan borrosas que no se sabe cuáles son hasta pasar
  (visto); es la idea del diseño, pero conviene comprobarlo en el móvil.
- [ ] **Dos puertas** (`puertas`)
  - **P** Recuadro y textos en blanco fijo: con fondo Papel se rompe.
  - **D** Cada dato de la puerta es un recuadro con tres campos y un
    interruptor: con dos puertas y tres datos, el formulario es muy largo.

## 4. Información

- [ ] **Datos** (`datos`)
  - **D** Concepto y valor en fila desde `md`: en la columna estrecha el valor
    se corta («Antiguo trono del Cristo d…», visto). Valor de varias líneas, o
    uno encima de otro.
- [ ] **Itinerario** (`itinerario`)
  - **D** «Minutos parado» sale cortado como «Minutos par…», la calle como «C.
    Corregidor Antonio de Bob» y «Hora fija» y «Cruce» van apretados (visto).
  - **D** La nota de la parada se sangra 136 px «a ojo» para alinearla con el
    lugar; con el hueco real (120 + 12) queda torcida.
- [ ] **Cronología** (`cronologia`)
  - **P/D** Periodo (220 px), etiqueta y color (320 px) van en fila desde `md`:
    en la columna del editor la etiqueta se queda **sin ancho**, su ayuda cae
    en vertical palabra a palabra y el color se sale del recuadro (visto en
    Parroquia). Es el fallo más feo de todos.
  - **P** Claves sin arreglar tras deshacer (ver §0).
- [ ] **Calendario de pared** → ver §2.
- [ ] **Horario vivo** (`horario`)
  - **L** Las fechas del verano se ven como «01/07/2000»: el año 2000 inventado
    a la vista, justo al lado de «el año da igual» (visto).
  - **D** «Otros datos» usa recuadros con título y flechas («Línea 1»), cuando
    las mismas líneas en Datos y Contacto van en una fila compacta
    (`EditorDeLineas`). Mismo dato, dos formularios.
  - **L** Los días elegidos apenas se distinguen (ver §0).
- [ ] **Mapa** (`mapa`)
  - **L** El título del bloque («Cómo llegar») se repite como enlace debajo
    («◇ Cómo llegar») (visto).
- [ ] **Relación de cargos** (`relacion`)
  - **D** Nueva, en la vista solo se ve «JUNTA DE GOBIERNO» en letra diminuta
    (visto).
- [ ] **Descargas** (`descargas`) — Nuevo y vacío no se ve en la vista (ver
  §0). Sin más fallos.
- [ ] **Cuenta atrás** (`cuentaAtras`)
  - **C** El reloj sigue dando la vuelta cada segundo después de llegar a cero.
- [ ] **Programa** (`programa`)
  - **D** «Cuándo» («Cuaresma», «Octubre») va pegado al borde izquierdo sin
    margen (visto).

## 5. Automáticos

- [ ] **Listado** (`listado`)
  - **P** Mientras cargan los módulos el desplegable está vacío; y si la fuente
    guardada es de un módulo apagado, el desplegable enseña otra opción que no
    es la guardada.
  - **L** La agenda completa abre en marzo de 2027 estando en noviembre (visto):
    salta al mes del próximo acto sin decirlo.
- [ ] **Formulario de contacto** (`contacto`)
  - **L** La ayuda dice «nombre, email, teléfono, asunto y mensaje»; el
    formulario va en otro orden (asunto y mensaje primero) (visto).

## 6. Formularios y pagos

- [ ] **Donativo** (`donativo`)
  - **P** Recuadro y textos en blanco fijo: con fondo Papel se rompe.
  - **L** Un destino recién añadido sale ya en rojo de error antes de escribir.

---

## Orden recomendado

1. El editor (§0): vista previa en botón, barra fina y cabecera compacta. Con
   el editor a todo el ancho desaparecen solos la cronología, datos,
   itinerario y carrusel apretados.
2. Los dos fallos de programación comunes: el `onCambio` de las subidas y las
   claves tras deshacer (pasar los cuatro formularios a `ListaEditable`).
3. Fondo Papel: decidir aviso o quitarlo en los bloques oscuros.
4. Título a la izquierda alineado con el contenido.
5. El resto, bloque a bloque.
