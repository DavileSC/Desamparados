# El CMS en directo y las listas compartidas de la mesa

Pedido y con «adelante» el 15-12-2026. Tres cosas:

1. Hermanos, Inventario (y ropero), Noticias y la Mesa de reparto se refrescan
   solos cuando otro cambia algo, sin recargar.
2. El probador de Túnicas deja de vivir en cada aparato (hoy en `localStorage`,
   `useProbador.ts`): la lista de personas se guarda en el servidor y la ven
   todos los aparatos de la mesa. Inscripción gana la misma lista a la derecha.
3. El número del menú en Hermanos cuenta las solicitudes pendientes (hoy cuenta
   los hermanos sin número, `contadoresDelPanel`).

## Decisiones

- **Lo escrito sin guardar se queda en el aparato** (borrador por persona en
  `localStorage`, punto naranja como hoy). Solo se comparte la lista de personas
  y quién atiende a cada una. Decidido por el usuario.
- **Un único canal para todo el CMS**: sustituye al de la mesa. Una conexión por
  pestaña, no una por pantalla.
- **Los avisos no llevan datos**: solo el tema (y, en la mesa, lo que ya
  llevaban). Cada pantalla vuelve a pedir lo suyo por su ruta normal, con sus
  permisos. Aun así, el servidor solo manda a cada sesión los temas de las
  secciones que su cargo puede abrir.
- **Un solo proceso de la API**: el canal es un `EventEmitter` en memoria. Con
  dos procesos (idea de `docs/servidor.md`) dejaría de funcionar sin un bus
  común. Anotarlo en `notas-del-proyecto.md`.
- Inscripción: la lista se llama **«En Inscripción»**; Túnicas sigue
  **«En el probador»**. Decisión mía, reversible.
- Pasar de Inscripción a Túnicas (al cobrarlo todo o con «Pasar a Túnicas»)
  quita a la persona de una lista y la pone en la otra. Decisión mía.

## Contrato

### Canal: `GET /api/cms/eventos` (SSE)

- Cualquier sesión del CMS (`checkRole` con todos los cargos del CMS). Mismo
  latido de 25 s que revalida la sesión (`canalSigueValiendo`) y mismas
  cabeceras que el canal actual de la mesa (`mesa.controller.ts`, `eventos`).
- Mensajes: `data: {"tema": T, ...}` con `T`:
  - `hermanos`: cualquier escritura de hermanos o solicitudes (aprobar,
    rechazar, editar, baja, reactivar, alta en secretaría, importar, listas,
    retenidas) y **las altas que entran desde fuera**: registro público,
    alta invitada, `mi-familia/alta`, `mis-perfiles`, alta en la mesa.
    Cargos: los mismos que las rutas admin de hermanos.
  - `inventario`: enseres (`/api/inventario`) y ropero (`/api/ropero`: prendas,
    asignar, devolver, lavadas, cíngulos). Cargos: los de esas rutas.
  - `noticias`: crear, editar, borrar noticias. Cargos: los de sus rutas admin.
  - `mesa`: lo que hoy manda `avisarALaMesa` (mismos campos: `que`,
    `hermanoId`, `salidaId`, `puesto`), más `que: "lista"` cuando cambia una
    lista compartida (con `salidaId` y `zona`). Cargos: `rolesMesaReparto`.
- El canal antiguo `GET /api/procesion/admin/mesa/eventos` desaparece y la
  mesa usa este.
- Los avisos se emiten **después** de que la escritura haya terminado bien
  (fuera de la transacción), nunca si falla.

### Listas compartidas de la mesa

Modelo nuevo `PersonaEnMesa`: `salidaId`, `zona` (enum `INSCRIPCION` |
`TUNICAS`), `hermanoId`, `atiendeId` (usuario, `SetNull`), `desde` (fecha).
Único por `(salidaId, zona, hermanoId)`; se borra en cascada con la salida y
con el hermano. Migración `20270117100000_lista_de_mesa`.

Rutas (`rolesMesaReparto`, módulo `procesion`, validación arktype):

- `GET /api/procesion/admin/mesa/lista?salidaId=N&zona=Z` →
  `{ personas: { hermanoId, nombre, apellidos, atiende: { id, nombre } | null, desde }[] }`
  ordenadas por `desde`. `atiende.nombre` es `User.nombre`: nunca el correo.
- `POST /api/procesion/admin/mesa/lista` `{ salidaId, zona, hermanoId }`:
  la añade (si ya estaba, no falla) y la atiende quien llama.
- `POST /api/procesion/admin/mesa/lista/atender` `{ salidaId, zona, hermanoId }`:
  pasa a atenderla quien llama.
- `POST /api/procesion/admin/mesa/lista/quitar` `{ salidaId, zona, hermanoId }`:
  la quita (si no estaba, no falla).

Cada una emite `tema: mesa, que: lista`. El hermano tiene que estar en la salida
o ser alguien que la mesa puede atender: mismas comprobaciones que la ficha de
mesa (`GET /mesa/fichas/...`).

### Panel

`censo.solicitudesPendientes: number` en `GET /api/panel`: **la misma cifra
que la pestaña «Solicitudes (n)»** de Hermanos (pendientes + retenidas). El menú
de Hermanos pasa a contar esto; sin pendientes no sale número. `sinNumeroHermano`
se queda para las tareas del Inicio.

## Web

- Un único `EventSource` por pestaña, abierto en el marco del CMS
  (`MarcoCms.tsx`). Las pantallas se suscriben a su tema (`useAlCambiar(tema, fn)`
  o parecido). Al reconectar tras un corte, todas las suscritas recargan una vez.
  Ráfagas de avisos se juntan en una recarga (como el `setTimeout` de 150 ms
  de `enVivo.ts`).
- `hermanos` y `noticias` invalidan también `CLAVE_PANEL_HOY` (números del menú).
- Hermanos, Inventario y Noticias: **recarga silenciosa**, sin spinner, sin
  perder página, filtros, desplazamiento, selección ni diálogos abiertos. Las
  fichas de edición no se tocan: solo las listas.
- Mesa: `useMesaEnVivo` usa el canal común y conserva su aviso de «sin
  conexión».
- Túnicas: «En el probador» sale de `GET /mesa/lista` (React Query bajo
  `CLAVE_MESA`). Añadir, quitar, «Dar la ropa» y abrir a alguien llaman a la
  API. Si a alguien lo atiende otro usuario, se ve «Atiende: nombre»; al
  abrirlo pasa a atenderlo quien lo abre. Los borradores siguen en
  `localStorage`, por hermano y salida. El aviso de n.º repetido sigue
  funcionando con los borradores de este aparato.
- Inscripción: lista «En Inscripción» a la derecha, mismo componente que el
  probador. Se añade con el buscador; al acabar con alguien (cobrado, «Solo
  cobrar la cuota», o pasado a Túnicas) sale de la lista.
- Móvil: el lateral del probador ya tiene su forma; Inscripción usa la misma.

## Servidor

- `docker/nginx/ubicaciones.conf` y `sitio-local.conf`: un `location` propio
  para `/api/cms/eventos` con `proxy_buffering off`, `proxy_cache off` y
  `proxy_read_timeout` de 1 h, que va en la imagen. En
  `docker/servidor/nginx-principal.conf` (fuera de la imagen), lo mismo si hace
  falta: si cambia, se dice en el traspaso porque lo aplica el usuario.

## Pruebas

- Backend: cada tema llega solo a los cargos que le tocan; un aviso por
  escritura correcta y ninguno si falla; listas: añadir dos veces, quitar lo
  que no está, atender, permisos (un cargo sin mesa recibe 403), cascada.
  Contador de solicitudes igual al de la pestaña.
- Web: el probador lee de la API y deja borradores locales; Inscripción con su
  lista; recarga silenciosa de las tres pantallas al llegar un aviso; menú de
  Hermanos sin número cuando no hay pendientes.
- A mano: dos pestañas (o PC y teléfono) en la mesa y en Hermanos.
