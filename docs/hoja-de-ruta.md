# Hoja de ruta

Las tareas terminadas están en `hoja-de-ruta-hecho.md`.

Qué le falta a la web del Grupo para ser la más completa del sector, en qué
orden se hace y cómo va. Nace el 30-09-2026 de comparar el proyecto con las 26
funciones que anuncia un programa cofrade de la competencia.

**El objetivo:** primero la web del Grupo, completa. Después, venderla a otras
corporaciones con **una instalación por cliente** (su servidor, su base, su
dominio), no como un servicio multi-cliente.

**Cómo se lleva:** cada commit que cierre o adelante una tarea marca aquí su
estado y su commit. Una tarea está **hecha** cuando está subida, probada y con
su migración anotada si la lleva.

Al terminar una tarea, su fila se pasa a `hoja-de-ruta-hecho.md`. Cada fila
abierta lleva, como mucho, unas 5 líneas de resumen: el detalle largo va en su
documento (`docs/…`) o en el commit.

| Marca | Significa |
|---|---|
| ✅ | Hecha y subida |
| 🔨 | En marcha |
| 🟡 | A medias: hay una parte en el código (se dice cuál) |
| ⬜ | Sin empezar |
| ⏸ | Aparcada a propósito (se dice por qué) |

---

## Reparto entre los dos PC

Desde el 30-09-2026 se trabaja en dos equipos a la vez, cada uno con su Claude:

- **A**: las tareas más sencillas y acotadas.
- **B**: las complejas, las que necesitan más contexto y más tokens.

Cada uno coge **solo las suyas** (columna «PC»). La Fase 8 (preparar la venta) pasó entera al A el 11-10-2026 y, ese mismo día, tras sus etapas 1 y 3, al B, que hizo las etapas 2 y 4. **Desde la etapa 5 vuelve al A** (traspaso del 11-10, apartado 5): el B no la toca. Las marcadas con «—» están
hechas o aparcadas.

**Dependencias entre los dos:**

- El escaneo del QR necesita la papeleta con QR: hechas las dos (A).
- La lotería y la caja de tienda (A) apuntan en la contabilidad de hoy; la
  partida doble (B) tiene que recoger también lo que ellas apunten.
- Las remesas SEPA van antes que la Norma 43 (las dos, B).

**Para no pisarse:**

- `git pull` antes de empezar cada tarea (y `npx prisma generate` en el
  backend); subir cada tarea en cuanto esté en verde, sin acumular.
- Migraciones: `git pull` justo antes de crear una y subirla enseguida. La
  hora del nombre de la carpeta distingue al PC: `…100000_` en A, `…200000_`
  en B.
- `schema.prisma`, `app.ts`, las acciones de auditoría, el menú del CMS y
  este fichero los tocan los dos: en un conflicto, se juntan los cambios a
  mano, nunca se descarta lo del otro.
- Al empezar una tarea, marcarla 🔨 aquí y subirlo: así el otro sabe que está
  cogida.
- El grafo de graphify (`graphify-out/`) **solo lo regenera y lo sube el A**,
  con `/graphify . --update` tras un `git pull`. El B lo baja y lo consulta,
  pero nunca lo regenera: `graph.json` pesa 16 MB y un conflicto en él no se
  puede juntar a mano. Si el B lo ve viejo, se lo pide al A.

## Regla para todo lo que venga

Lo propio del Grupo (nombre, escudo, colores, salidas, puestos, importes, datos
bancarios) va en configuración o en `shared/`, **nunca escrito en el código**.
Así, instalarlo para otra corporación es rellenar su configuración.

---

## Fase 1 · Cobros

Todo hecho: ver `hoja-de-ruta-hecho.md`.

## Fase 2 · Procesión

| | PC | Tarea | Notas |
|---|---|---|---|
| ✅ | A | El ajuar: flechas a los lados | Hecho el 09-12-2026 (la D del lienzo): flechas blancas sin círculo a los lados de la foto en escritorio y sobre ella en el móvil, sin contador; la foto, más grande. **Desplegado** el 09-12 (fd3c8033); falta mirarlo en la real (portátil y fotos claras en el móvil). Plan en `docs/ajuar-una-a-una.md`, «Después: la D» |
| 🟨 | A | El ajuar: «Acercar» y foto ampliada | Hecho el 09-12-2026, **sin desplegar**. En el CMS, con «una a una», «Encuadrar la foto» gana «Acercar» (1×–3×, campo `encuadre.acercar` 100–300, sin migración) con vista previa; en la web, `FotoAcercada` lleva el punto marcado al centro sin dejar hueco (`colocacionDeFoto` en `lib/encuadre.ts`). Pulsar la foto central la abre entera a pantalla completa, sin pasar de pieza (✕, Esc o fuera; dos dedos en el móvil). Mirada en local la ampliada en escritorio; falta ver «Acercar» en el CMS y el toque contra deslizar en un móvil de verdad (`9c5176d8`, `8c3a1e15`) |
| ⏳ | A | Cabeceras encuadradas y la Virgen en el menú del móvil | Cabeceras HECHAS (09-12): en el CMS se marca dónde está la cara (`foco`, `SelectorDeFoco`) y la web la deja bajo la barra en cualquier ancho (`posicionDeFoco`, CSS con cqw/cqh). Menú del móvil HECHO (09-12): Portada → «Fondo del menú del móvil» lleva foto y encuadre propios, pintados detrás del panel en todas las páginas (sin foto, como antes). Foto de la Virgen ya subida en la real (opacidad 92, el usuario la deja así, 10-12). Falta: mirar las cabeceras en el navegador. Todo en `docs/cabeceras-y-menu-movil.md` |
| 🟨 | A | Correcciones del móvil (siete) | **Hechas el 10-12-2026 y desplegadas en www (`896f9e29`)**, miradas en local a 390 px: botón «Acceso hermanos» del PC en el menú del móvil (`BotonAcceso`, compartido con la barra); el atrás con el menú abierto solo lo cierra (entrada propia en el historial; los enlaces del menú navegan con `replace`); Patrimonio deja el apartado recién abierto con su título bajo la barra (el que se cierra lo hace sin animación); Grupo Joven una tarjeta cada vez (<600 px); ajuar sin vecinas y flechas en los huecos (`DetallesUnaAUna`); Dossier con la portada arriba (Newsletter ya apilaba); Acceso cabe sin scroll desde 540 px de alto. Falta probar el atrás en un teléfono de verdad. Detalle en `docs/correcciones-movil.md` |
| 🟨 | A | Perfil del hermano, tarjetas y pie | **Hecho y desplegado en www el 10-12-2026 (`34266ee6`)**, sin migraciones. Perfil: fuera «Fecha de jura» (también de la credencial), «Presentado por» y «Túnica»; «Puesto habitual» solo con el interruptor del número, y la API no lo manda apagado (`sinNumeroNiPuestoSiOculto`; el login aún trae `hermanos[].puesto`). Foto y certificado de bautismo desde el perfil (`DocumentosDeLaFicha`): `PUT`/`GET /api/hermanos/mis-perfiles/:id/foto` y `/certificado-bautismo`, propiedad por `fichaDeLaCuenta` antes de recibir el fichero, mismas comprobaciones que el alta (`comprobarFichero`, ClamAV, WebP) y el anterior borrado; sin aviso a Secretaría. Área: «Contacto» bajo «Avisos» (mailto a `secretaria.email`) y «Cambiar contraseña». Tarjetas: «Encuadrar la foto» (`EncuadrePlegable`, común con el ajuar; `FotoAcercada` con `cubrir`) en todos los estilos con foto. Pie: `sede.mapa` (`shared/mapa-de-google.mjs`), «cómo llegar» abre el enlace y el mapa va a sus coordenadas; JSON-LD con `geo`. Sede y encuadres puestos en el CMS y probado por el usuario (10-12). El puesto tampoco viaja en la sesión con el interruptor apagado (`perfilesDeSesionSegunInterruptor`, `7792fe01`, desplegado) |
| 🟡 | A | Primer acceso: añadir familiares desde el asistente | Hecho y desplegado el 13-12-2026 (sin migración), sin probar en el navegador. Especificación y maquetas en `docs/primer-acceso-familia.md`. API: `POST /hermanos/primer-acceso/familia` (el alta de «Mi familia» sin `pago`, con la cuota de la ficha titular; solo con el primer acceso pendiente) y el certificado de bautismo entre las rutas de la revisión. Web: el paso «Tu familia» sale siempre con `alta-web`, con el formulario dentro (`primerAcceso/ApuntarFamilia.tsx`). Falta: recorrerlo en local con una cuenta de prueba nueva (PC y 390 px). |
| ✅ | A | Mesa de reparto: Apuntar → Tesorería → Túnicas | **Hecho y desplegado el 13-12-2026 (lanzado por el usuario), sin probar en el navegador.** Rol `MESA_APUNTAR` («Mesa: apuntar»): entra en el CMS con 2FA, `/cms` le lleva a la mesa y solo ve la pestaña Apuntar; en la API, solo buscar (zona `apuntar` forzada), ficha, alta, corregir teléfono, correo y documento, inscribir sin puesto, colas y eventos; el resto, 403. Decidido por el usuario el 13-12: Tesorería y Albacería también usan Apuntar (ven el censo entero en la mesa y dan de alta; reactivar y aprobar siguen en Secretaría); el documento se corrige en la mesa (409 si es de otra ficha; `User.dni` no se toca); y corregir el correo de una ficha titular con la cuenta sin estrenar cambia también `User.email` (409 si es de otra cuenta) y anula la invitación anterior. Pestañas: Apuntar · Tesorería · Túnicas · Listado · Devolución; fuera «Preparar ropa» (ruta, servicio y pantalla). Apuntar: ficha corta con «Sin cuenta en la web», «En AAAA salió de X», casilla de invitación (primer acceso, 14 días; tras la operación y sin romperla) y «Apuntar y mandar a Tesorería»; el alta en la mesa apunta en la misma operación, nace activa, **sin número**, con primer acceso pendiente y `Hermano.altaEnMesaEn`; si apuntarla falla, el alta responde igual sin solicitud. Secretaría: bloque «Alta en la mesa» en Solicitudes (`GET /hermanos/admin/altas-en-mesa`, «Dar por revisada»). Tesorería solo cobra; la cola dice el origen (web, Apuntar, alta nueva); **con la cuota de salida a 0 € la API la da por saldada** y no sale línea; donativo vacío cuenta 0. **Al desplegar:** migración `20270115100000_mesa_apuntar` y `npx prisma generate`. Especificación en `docs/mesa-apuntar-tesoreria-tunicas.md`. |
| 🟡 | A | Procesión: llamar la atención con la solicitud abierta | Hecho y desplegado el 13-12-2026, solo web, sin probar en el navegador. Especificación y maquetas en `docs/aviso-papeletas.md`. Decidido por el usuario: cuenta con pedirla; la casilla «No volver a mostrar» vale para el año (se guarda en el navegador); ventana más etiqueta «Plazo abierto» en el menú y franja arriba del área. Falta: verlo en local con un plazo abierto (PC y 390 px). |
| ✅ | A | Aforo de los días de reparto, opcional | **Hecho y desplegado el 13-12-2026** (lanzado por el usuario; no se ha comprobado la base del servidor) (pedido para que la gente pueda apuntarse ya). `Turno.capacidadEstimada` pasa a opcional: nulo es sin tope. La migración `aforo_opcional` deja **sin aforo todos los días que ya había**. En el CMS, «Nuevo día de reparto» trae la casilla «Limitar el aforo», sin marcar; marcada, sale el campo «Aforo». La API solo cierra un día lleno si tiene aforo (al pedir y al cambiar de día); el área del hermano no da por completo un día sin tope; la lista del CMS dice «N de M» solo con aforo, y el Inicio deja de decir «capacidad para» si algún día próximo va sin tope. Los días ya creados no se pueden editar en el CMS: para ponerle aforo a uno, se borra y se crea otra vez. **Al desplegar:** migración y `npx prisma generate`. |
| ✅ | A | Comunicados: a todos por defecto, saludo con los nombres y prueba a otro correo | **Hecho el 12-12-2026 y desplegado el 13-12-2026**, visto en el navegador en local. «A quién va» plegado: por defecto «A todos los hermanos activos: N direcciones (un correo por dirección)» (en el boletín, «los suscritos»); «Solo a algunos…» abre los filtros de antes y «Quitar los filtros» los vacía y pliega; un comunicado con filtro guardado se abre desplegado. Saludo cuando varias fichas comparten correo (`lineaDeSaludo` en `domain/comunicados.ts`): de 2 a 4, «Estimados Pablo, Ana y Luis:» («Estimadas» si todas son mujeres); de 5 en adelante, «Estimada familia García:» si al menos la mitad comparte primer apellido (con sus partículas), y si no «Queridos hermanos:». Se calcula al enviar y se guarda en `ComunicadoEnvio.saludo`, porque la cola rehace el correo al salir; las filas anteriores saludan como antes. Prueba: campo «Mandar la prueba a» con el correo de la cuenta; `POST /api/comunicados/:id/prueba` admite `{ email }` (una sola dirección), tope de 20 por hora y usuario y auditoría `COMUNICADO_PRUEBA` cuando no es la propia cuenta. **Al desplegar:** migración `saludo_de_los_comunicados` y `npx prisma generate`. |
| ✅ | A | Vida, un mes cada vez | Programado el 09-12-2026, mirado en local y **desplegado** (fd3c8033, migración aplicada por el contenedor; falta mirarlo en la real): la F del lienzo (un mes a toda la pantalla, foto entera, texto al lado, anillo con «Pausa», 8 s, fundido). `relato` por mes, `disposicion: unMes`, `CalendarioUnMes.tsx` y migración `20270112100000_vida_un_mes`. Se para con el ratón sobre la columna del texto (no sobre la foto, que ocupa casi toda la pantalla) y con el foco de teclado. `instalacion/contenido-inicial.json` (fuera de git) sigue sin `unMes`: una instalación nueva sale en «Pared». Detalle en `docs/vida-un-mes-cada-vez.md` |
| 🔨 | A | Editor de páginas a todo el ancho y revisión de los 33 bloques | Etapa 1 hecha el 29-11-2026 (maqueta A): barra fina arriba (volver, estado, deshacer, historial, publicada, vista previa, descartar y guardar), editor a todo el ancho y «Vista previa» en una ventana aparte que sigue lo que se escribe (en el móvil, a pantalla completa). Etapa 2 hecha el 30-11-2026: las subidas ya no pierden lo escrito en otra fila, la foto va a su fila aunque se mueva o se quite, galería, cronología, foto fija y carrusel en `ListaEditable`, y fuera el fondo Papel de los bloques de colores oscuros fijos. El 30-11 también el título a la izquierda, alineado con el contenido de cada bloque (se mide; falta verlo en el navegador). Faltan los bloques uno a uno según `docs/revision-bloques-cms.md`. Sin migración |

**El código del QR de la papeleta** (contrato entre A y B), en
`backend-desamparados/src/domain/papeleta-qr.ts`:

- El QR lleva solo el texto `DSP1.<id de la papeleta>.<firma>`: sin datos
  personales ni URL.
- `codigoDePapeleta(id)` lo genera (la papeleta, A) y
  `leerCodigoDePapeleta(texto)` devuelve el id o null si es falso (el
  escaneo, B).
- Si la papeleta sigue valiendo (no anulada, de esta salida y año) lo decide
  el escaneo mirando la base, no el código.
- El QR de la familia es `DSF1.<id de la cuenta>.<id de la salida>.<año>.<firma>`,
  con la misma clave: `codigoDeFamilia` y `leerCodigoDeFamilia`. No dice qué
  papeletas son (las busca la puerta al leerlo) ni deja pasar a nadie solo: la
  lectura devuelve `FAMILIA` con la lista y cada entrada se apunta como a mano.

## Fase 3 · Comunicación

| | PC | Tarea | Notas |
|---|---|---|---|
| 🟡 | A | Noticias a Instagram y X | **X conectada y probada en pruebas (30-11-2026)** con la cuenta del Grupo. **Instagram (01-12-2026):** Meta ya no da el token `IG…`; da el `EA…` de un usuario del sistema, que no caduca y publica por `graph.facebook.com`. La API acepta los dos (la puerta la dice el prefijo); con el `EA…`, «Conectar Instagram» pide también el número de la cuenta (Meta no deja averiguarlo) y no se renueva. App de Meta, porfolio y token ya hechos por el usuario; pasos nuevos en `docs/despliegue.md`. Migración `instagram_token_sin_caducidad` (`caducaEl` opcional). **Desplegado y probado en pruebas el 01-12-2026: Instagram publica.** Fallaba porque el nginx del sistema tenía una copia vieja de `nginx-pruebas.conf` sin la excepción de la foto; se recopió con certbot. **Siguiente, con el «adelante» del usuario (01-12):** ficha de la noticia con pestañas Web, Instagram y X, cada una con su casilla y su plantilla, editor profesional con vídeo e IA gratuita (Gemini por la capa gratuita) para preparar las redes. Lo decidido, los datos y el orden de las cuatro etapas, en `docs/traspaso-2026-12-01.md`. **Etapa 1 hecha (01-12-2026):** las tres pestañas («Noticia (web)», «Instagram», «X») con su casilla, desde que se crea la noticia; una nueva sale marcada para las redes con cuenta conectada. Lo preparado en cada red se guarda en `Noticia` aunque se desmarque (migración `noticias_borradores_de_redes`; la web pública no lo recibe). El botón dice adónde va («Publicar en la web e Instagram»…): guarda, publica en la web y manda a las redes marcadas una tras otra; si una falla, se vuelve a la ficha, que lo dice en su pestaña con «Reintentar». La API compone el pie y el post con lo guardado (`domain/redes.ts`), ya no los recibe. Instagram: texto libre (sin tocar, el propuesto), hashtags en fichas con «+ Añadir hashtag» y «Guardarlo para otras veces» (`Configuracion.redes_hashtags`, ruta `/api/redes`), recorte 4:5, 1:1 o 1,91:1 con el encuadre de la foto, «Subir un cartel» y contadores. X: «Copiar de Instagram», anillo de 280, «Con la imagen» y aviso con más de dos hashtags. Selector de emojis con todos los de Unicode hasta la versión 15 (los de después Windows aún no los pinta) y buscador en español (`emojibase-data`, cargado al abrirlo). Visto en el navegador el 01-12. Vista previa de cada red a la derecha. Fuera el panel «Redes». **Etapa 2 hecha y subida (01-12-2026, 731f9bc9):** plantillas de noticias (`PlantillaNoticia`, migración `plantillas_de_noticias`, que siembra Agenda, Comunicado oficial y Merchandising con textos neutros y sin hashtags). En cada pestaña, «Plantilla ▾»: la de la web trae título, extracto y texto y marca las redes de la plantilla con cuenta conectada; la de Instagram pone la etiqueta en la primera línea, y la de X delante de « \| »; con algo escrito pregunta antes. Huecos `[…]` en dorado (editor y textos de las redes), con su aviso; no dejan publicar en la web ni mandar a las redes, y la API lo comprueba igual (`huecosEn` en `shared/redes.mjs`; una publicada con corchetes de antes solo se frena si se cambia su texto). Gestión en Web → «Plantillas de noticias» (ADMIN, REDES, HERMANO_MAYOR; ruta `/api/plantillas-noticia`), con los hashtags de siempre y los emojis a mano (`PUT /api/redes/listas`). Visto en el navegador. **Etapa 3 hecha (02-12-2026):** editor completo de la noticia (`features/cms/editor/`, opción `completo` de `EditorTexto`; el boletín, el acta y los bloques siguen con el sencillo): barra por grupos (deshacer, «Párrafo ▾» con Título y Subtítulo, negrita, cursiva, subrayado, tachado, listas, cita, enlace, foto con pie, vídeo, tabla, separador, emoji y quitar formato; a la derecha buscar y reemplazar —también Ctrl+F, sin tildes ni mayúsculas— y pantalla completa), menú al seleccionar, menú «/» para insertar, atajos de Markdown, pegado limpio desde Word y Google Docs, índice de los títulos (solo cuando cabe al lado: en pantalla completa o con el editor de 880 px o más), ortografía en español y pie con palabras, lectura, títulos, fotos, vídeos y la copia automática de la pestaña. **Vídeo** por enlace de YouTube o Vimeo o clip subido (topes de galería), con portada obligatoria: se guarda como `<figure data-video>` con la portada en su `img`, sin iframe; los dos saneados lo dejan pasar solo en `figure` y con la dirección ya sin cookies o un MP4 propio (`normalizarVideo` pasa a `shared/video.mjs`, que usa también el editor para avisar del enlace malo). La página pública cambia cada vídeo por el reproductor del bloque de vídeo (`ReproductorConPortada`, `HtmlConVideos`), que no carga nada hasta el play, y pone estilo a la tabla, la foto con pie y el separador. Línea en la política de cookies. Arreglado de paso: un cuerpo sin letras pero con tabla, foto o vídeo se mandaba vacío (`editor.isEmpty`). Paquetes nuevos `@tiptap/extension-table` y `@tiptap/extensions` (3.33.0). Sin migración. Visto en el navegador (ficha, pantalla completa, búsqueda, vídeo, página pública en escritorio y móvil). **Las etapas 1, 2 y 3, desplegadas en pruebas el 02-12-2026 (hasta e040d23e) y probadas por el usuario: van bien.** **Falta la etapa 4 (IA):** «Rellenar con IA» en las pestañas Instagram y X, que prepara los dos textos desde la noticia (emoji y etiqueta, cuerpo, hashtags) en una sola llamada; Gemini Flash-Lite por la capa gratuita de Google AI Studio, Groq de reserva, el proveedor y la clave en el `.env` (documentado en `docs/despliegue.md`); solo se manda el texto público de la noticia, nunca datos de hermanos. Detalle en `docs/traspaso-2026-12-01.md` §2. Instagram hecho el 03-11-2026 y desplegado en pruebas (suite del servidor entera en verde, 1855). En la ficha de una noticia publicada, panel **Redes** (sustituido el 01-12-2026 por las pestañas). **Instagram**, por su API (gratis): se revisa el pie (título, extracto y «enlace en el perfil», con los topes de Instagram) y se ve la foto con el recorte que tendrá (entre 4:5 y 1,91:1); la API la pasa a JPEG, Instagram se la descarga de `/storage/public/instagram/` y se borra. La ficha apunta el enlace y no deja mandarla dos veces sin pedirlo. La cuenta se conecta pegando el token del panel de Meta (pasos en `docs/despliegue.md`, «Instagram»): va cifrado con `TOTP_ENC_KEY` en `CuentaInstagram` y la API lo renueva sola cada semana. **X**, por su API de pago (08-11-2026; el Grupo tiene acceso): el texto propuesto es título y enlace, contado como X (280, cada enlace 23), con la foto o sin ella; las cuatro claves OAuth 1.0a se pegan en el CMS, cifradas en `CuentaX`, y no caducan. Si X rechaza las claves (cambiadas o de solo lectura), el panel lo avisa hasta que se vuelvan a pegar. Sin cuenta conectada queda el botón que abre X con el post escrito; el enlace es siempre el de la web pública, también desde pruebas. Migraciones publicar_en_instagram y publicar_en_x; en pruebas hay que volver a copiar `nginx-pruebas.conf` (deja pasar a Instagram a por la foto; X no lo necesita) |

## Fase 4 · Secretaría

Lo hecho, en `hoja-de-ruta-hecho.md`.

| | PC | Tarea | Notas |
|---|---|---|---|
| 🔨 | A | Ficha del hermano en pestañas y ropa antigua y nueva | Pedido y con «adelante» el 08-12-2026 (para una sesión nueva). Editar hermano en cuatro pestañas (en el móvil, desplegables); en Procesión, nº de túnica y nº de capirote o faraona, antiguo y nuevo, los cuatro editables; sin talla en ninguna parte (sin migración). El ropero aún no está renumerado. Especificación en `docs/ficha-en-pestanas.md` |

## Fase 5 · Tesorería avanzada

Todo hecho: ver `hoja-de-ruta-hecho.md`.

## Fase 6 · Patrimonio y recaudación

| | PC | Tarea | Notas |
|---|---|---|---|
| 🟡 | A | Textos legales al día | Hechos: «Condiciones de compra» (/condiciones-de-compra, con la tienda: desistimiento de 14 días, garantía de tres años, recogida, reclamaciones; enlazada en el pie y en el pago de la cesta), aviso legal sin la frase provisional, privacidad por módulos (hermanos con el art. 9.2.d del RGPD, menores, tienda, donativos y modelo 182, destinatarios, plazos) y cookies con la tabla real de lo que guarda la web. Después (06-10-2026): formulario de desistimiento en las condiciones; condiciones de uso y enlaces externos en el aviso legal; nota de privacidad en el donativo y el apadrinamiento; permiso para publicar fotos (`autorizaImagen`, en el alta, el perfil y la ficha del CMS; las fichas de antes quedan sin permiso) y su apartado en la privacidad; aviso «Ilustración generada con IA» en el bloque Dibujo (migración imagen_e_ia). **Pendiente del Grupo:** el correo sale por una cuenta de Gmail, sin contrato de encargado (pasar a Google Workspace o a un servicio europeo y nombrarlo en la privacidad). **Pendiente del asesor:** revisar los textos y decidir si se publican el NIF y el número del Registro de Entidades Religiosas (la LSSI los pide a quien vende en línea) |

## Fase 7 · Extras

| | PC | Tarea | Notas |
|---|---|---|---|
| ⏸ | — | Aprobar la entrada al CMS desde el móvil | Hecho y **quitado** el 14-10-2026, antes de llegar a usarse: no convenció y el acceso al CMS sigue solo con el código de la app (TOTP). Migración sin_aprobar_entrada_desde_el_movil (borra sus tablas). Lo que tenía en común con los avisos a los hermanos (Web Push, `sw.js`, claves VAPID, manifest en `standalone`) se queda para ellos. El código está en el historial (74a33388, 2e60a051, 48bfb410) |
| ⏸ | A | Avisos en el móvil para los hermanos | Hecho el 14-10-2026, sin desplegar (traspaso-2026-10-14 §5): correo de la web por Brevo con `noreply@` (`0998c40e`); módulo `avisos-a-los-hermanos` con interruptor en «Cuenta y contraseña» (en el menú del área desde el 16-10-2026) y pregunta la primera vez desde el móvil; la apertura de papeletas y los comunicados de tipo Aviso van al móvil de quien lo tiene (el boletín y las convocatorias, por correo); página «Avisos» en el área; cola de correos común con tope diario (`CORREOS_MASIVOS_POR_DIA`, 250) y lista de envíos en Comunicados. Migración avisos_a_los_hermanos. Desplegado y encendido en pruebas y probado en Android (15-10-2026). Después, solo se activan desde el móvil o la tableta (en el ordenador, la tarjeta manda al móvil) y «Activando… puede tardar unos segundos» con su rueda mientras el móvil se da de alta. Falta probarlo en un iPhone cuando haya uno **Quitado el 28-11-2026** (decidido el 08-11): todo va por correo, y los avisos volverán cuando la web pase a ser una app, como notificaciones suyas. Fuera el módulo, `web-push`, las claves VAPID, `/mis-avisos-movil`, el interruptor de «Cuenta y contraseña» y la pregunta de Mi perfil, y el estado «al móvil» de la cola. La página «Avisos» se queda solo para la papeleta pendiente (sin recoger, el recordatorio de la cita); los justificantes y los avisos de la Junta, solo por correo. `sw.js` se da de baja solo en los móviles que lo tenían. Migración `sin_avisos_al_movil`. |
| ⏸ | — | Firma en pantalla | Poco valor legal; basta un consentimiento registrado con fecha |
| ⏸ | — | Asistente con IA | Vistoso, pero lo último que decide una compra |

## Fase 8 · Preparar la venta

| | PC | Tarea | Notas |
|---|---|---|---|
| 🟡 | A | Apertura de la web real (04-12-2026) | Decidido el 03-12-2026: dos entornos, desarrollo → producción; se quita `pruebas.` y la base actual, limpia, es la de producción (plan en orden en `docs/traspaso-2026-12-03.md`). Hechos el 04-12 los pasos 1 (desplegar y apagar los módulos de cobro), 2 (base limpia: quedan davilecsgo@ y las cuentas de Juan Pedro, Daniel y Andrea con 5 fichas) y 3 (el aviso legal publica el NIF, `identidad.nif`; la inscripción en un registro, `identidad.inscripcion`, vacía hasta saberla). **Web abierta el 04-12-2026 (noche)**, antes de los pasos 6–9 a petición del usuario, y comprobada desde fuera: abierta en CMS → Sistema, `FRONTEND_URL`/`API_URL` a `https://www.desamparadosmalaga.com` (enlaces de los correos, `/completar-alta`, baja del boletín) y retirar `pruebas.`: su sitio del nginx del sistema con la contraseña, su certificado, su registro DNS y `WEB_SIEMPRE_ABIERTA_EN` del `.env`. En el repositorio: fuera `docker/servidor/nginx-pruebas.conf` y `scripts/exportar-base-pruebas.mjs`, `robots.txt` con `Disallow: /completar-alta` y `docs/servidor.md` sin la web de pruebas («Abrir y cerrar la web»). Las tres peticiones del 05-12 (títulos en mayúsculas, Bizum fuera y la agenda de 2027), hechas el 06-12. **Paso 6, seguridad, hecho el 06-12:** `JWT_SECRET` rotado y API recreada (copia del `.env` anterior en `~/env.antes-paso6`), `TOTP_ENC_KEY` guardada fuera del servidor, `2fa:cifrar-secretos` sin nada pendiente (4 revisados, ya cifrados), doble factor activo en los cuatro cargos y la clave privada de las copias en el gestor y un USB, borrada del PC. La contraseña de `noreply@` no ha circulado: no se cambia. **Paso 7, vigilantes, hecho el 06-12** (healthchecks.io y UptimeRobot; copias también en Backblaze B2). **Paso 8, correo, hecho el 06-12:** DNS en OVH sin restos de Brevo ni Mailjet; un correo de la web llega a la bandeja de entrada con SPF, DKIM y DMARC en PASS; un rebote de prueba se apuntó desde el buzón por IMAP. `CONTACT_EMAIL_TO` seguía en `secretaria@` (ya no existe): pasado a `info@` y API recreada. **Paso 9, comprobaciones de `docs/despliegue.md`, hecho el 06-12:** desde fuera, `http` lleva a `https://www` (sin `www`, en dos saltos), el certificado cubre los dos nombres (caduca el 12-02-2027, se renueva solo), `/actualidad/noticias` carga al entrar directo, `/api/health` da 200 y 3001, 8080 y 3306 no responden; no existen `admin@cofradia.com` ni `hermano@cofradia.com`; los registros de `web` van sin `?` y con la IP real; un PDF de 7,8 MB sube (201) y con ClamAV parado da 503; los datos legales ya salen de `instalacion/` (denominación, domicilio, NIF y normas; sin inscripción). **Quedan:** revisar los avisos de «Páginas» de Google Search Console cuando salgan (propiedad de dominio verificada y sitemap enviado el 05-12: `docs/traspaso-2026-12-05.md`) y el aviso por WhatsApp (`/completar-alta`, probado el 06-12). **Paso 11, documentación, hecho el 07-12:** `docs/servidor.md` ya iba sin la web de pruebas desde la apertura; en `docs/despliegue.md`, los datos legales de la lista final apuntan a `instalacion/datos-entidad.json` y no a `site.ts`; cerradas aquí «Vigilantes» y «Correo por OVH». **Nunca `npm run seed` en el servidor:** rellenaría con ejemplos las tablas vacías. El censo no se importa: cada hermano se registra con «Hazte hermano» |
| ⬜ | A | `desamparadosmalaga.es` redirige a la web | Decidido el 06-12-2026. El `.es` se tiene solo para que no lo cojan otros, y está en traslado de IONOS a OVH; hoy sus DNS siguen en IONOS y enseña una página de IONOS. **Cuando acabe el traslado:** A de `@` y `www` del `.es` al VPS (`51.255.45.220`), certificado con certbot y un `server` en `docker/servidor/nginx-principal.conf` que devuelva 301 a `https://www.desamparadosmalaga.com$request_uri` (el servicio de redirección de OVH no sirve bien HTTPS). Correo: con la redirección gratis de OVH del `.es` (ya en el panel, 0 redirecciones), `info@desamparadosmalaga.es` → `info@desamparadosmalaga.com`; sin buzones |
