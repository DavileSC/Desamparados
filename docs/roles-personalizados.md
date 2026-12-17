# Roles creados desde el CMS

Decidido por el usuario el 17-12-2026 (PC A). Inventario del sistema de hoy al
final.

## Qué se quiere

- En **Accesos**, Administración crea un rol con un nombre (p. ej. «Mesa») y
  marca **entradas del menú del CMS una a una**, no grupos: un rol puede tener
  la Mesa de reparto sin nada más de «Censo y procesión» ni de «Web».
- Marcar una entrada es verla y tocarla, **con lo que puede en ella su cargo
  titular** (en Tesorería, lo del Tesorero; en Salidas, lo de Secretaría). Lo
  que hoy solo pueden Administración o el Hermano Mayor sigue siendo solo suyo.
- **No se marcan** las de Sistema: Accesos, Módulos, Auditoría, Abrir la web,
  ni Ajustes del Inicio. Datos de la corporación sí.
- Una persona lleva **un cargo fijo o un rol creado**, nunca los dos.
- Un rol con personas asignadas **no se borra** (409): antes se les cambia el
  cargo o se les quita el acceso.
- Los seis cargos fijos no cambian. Doble factor obligatorio, como todos.
  Administración crea los roles y lo ve todo.

## El catálogo: `shared/secciones-del-cms.json`

Una entrada por sección marcable:
`{ clave, nombre, grupo, rutasWeb: [claves de rolesPorRutaCms], titulares: [cargos] }`.

**Titulares** = los cargos fijos de la entrada **menos ADMIN y HERMANO_MAYOR**;
si no queda ninguno, HERMANO_MAYOR. Un rol creado con la sección S pasa una
comprobación con la lista de cargos L si algún titular de S está en L.

| Clave | Entrada | Titulares | Rutas web |
|---|---|---|---|
| `paginas` | Páginas | REDES | paginas, paginas/:slug |
| `portada` | Portada | REDES | portada |
| `noticias` | Noticias (+ Plantillas de noticias) | REDES | noticias, plantillas-noticia |
| `publicaciones` | Publicaciones | REDES | publicaciones |
| `comunicados` | Boletín y avisos | SECRETARIA, REDES | comunicados |
| `emails` | Emails | SECRETARIA | emails, emails/:id |
| `estadisticas` | Estadísticas de visitas | HERMANO_MAYOR | estadisticas |
| `agenda` | Agenda | SECRETARIA | agenda |
| `hermanos` | Hermanos | SECRETARIA | hermanos |
| `cartas` | Cartas | SECRETARIA | cartas |
| `procesion` | Procesión | SECRETARIA | procesion |
| `salidas` | Salidas | SECRETARIA | procesion/salidas |
| `mesa` | Mesa de reparto | SECRETARIA, TESORERIA, ALBACERIA | procesion/mesa |
| `puerta` | Puerta del templo | SECRETARIA, TESORERIA, ALBACERIA | procesion/puerta |
| `directo` | Cortejo en directo | SECRETARIA, ALBACERIA | procesion/directo |
| `inventario` | Inventario (y Ropero) | ALBACERIA | inventario |
| `apadrinamientos` | Apadrinamientos | ALBACERIA, TESORERIA | apadrinamientos |
| `tesoreria` | Tesorería | TESORERIA | tesoreria |
| `tienda` | Tienda | SECRETARIA, TESORERIA | tienda |
| `loteria` | Lotería | SECRETARIA, TESORERIA | loteria |
| `contabilidad` | Contabilidad | TESORERIA | contabilidad |
| `datos` | Datos e informes | HERMANO_MAYOR | datos |
| `informe-anual` | Informe anual | SECRETARIA (solo el epílogo) | informe-anual, informe-anual/:anio |
| `cabildos` | Cabildos | SECRETARIA | cabildos |
| `corporacion` | Datos de la corporación | SECRETARIA | corporacion |

Inicio y Mi seguridad las tiene todo el equipo. Una prueba comprueba que los
titulares de cada sección están en los `roles` de su entrada del menú.

## Base de datos

- Enum `Role` + `PERSONALIZADO`.
- `RolPersonalizado { id, nombre @unique (máx. 40), secciones Json (claves del
  catálogo), creadoEn, actualizadoEn }`.
- `User.rolPersonalizadoId Int?` con `onDelete: Restrict`. Invariante:
  `role = PERSONALIZADO` ⇔ `rolPersonalizadoId` no nulo (lo guarda el servicio
  de Accesos en una transacción).
- `Aviso.para` no admite PERSONALIZADO: un rol creado ve los avisos «para
  todos».
- Migración solo añade: no toca a nadie.

## API

**`checkRole(L, { secciones })`.** Caso 3 de hoy, igual para los cargos fijos.
Para PERSONALIZADO: pasa si alguna sección del rol está en `secciones` de la
ruta y uno de sus titulares está en L. **Sin `secciones`, un rol creado no
pasa** (por defecto, cerrado). Las rutas de todo el equipo (2FA, eventos, el
panel, mis datos) llevan `{ todoElEquipo: true }`.

- Cada router declara sus secciones; los compartidos (`procesion.routes.ts`:
  procesión, salidas, mesa, puerta; `subida.routes.ts`; `cuotas-de-hermano`)
  las declaran ruta a ruta. Una lectura que usa otra pantalla lleva las dos
  (p. ej. las cuotas: `tesoreria` y `mesa`).
- Las comprobaciones de dentro de los servicios (`esDelCensoEnMesa`,
  `puedeReembolsar`, `informe-anual.puedeEscribir`, `pendientes`) pasan a un
  `puede(sesion, cargos, seccion)` común en `domain/permisos.ts`.
- `ROLES_STAFF` (`jwt.handle.ts`, `roles.ts`) y `rolesStaffCMS` incluyen
  PERSONALIZADO: es del equipo y se le pide el 2FA.
- **Sesión**: `validateSessionAgainstDb` ya relee el usuario en cada petición;
  trae también `rolPersonalizado.secciones`. Cambiar las secciones de un rol
  vale en la siguiente petición, sin cerrar sesiones. Quitar a alguien el rol
  sí sube `tokenValidAfter`, como hoy.
- **Tiempo real**: `puedeVerElTema` usa `puede`; el canal se cierra si cambia
  el rol o sus secciones.
- **Accesos** (solo ADMIN): `GET/POST /api/admin/roles`, `PUT/DELETE
  /api/admin/roles/:id` (409 si tiene personas; 400 con claves fuera del
  catálogo o de Sistema; nombre repetido, 409). `promote` admite `{ role }` o
  `{ rolPersonalizadoId }`. Auditoría `ROL_CREAR`, `ROL_CAMBIAR`, `ROL_BORRAR`.
- La sesión que recibe la web (`/auth/me` y el login) lleva
  `rolPersonalizado: { id, nombre, secciones } | null`.

## Web

- `rolesPorRutaCms` sigue igual; `ExigeRol` y `menuCmsVisible` usan un
  `puedeEntrar(usuario, rutaWeb)` común: cargo fijo por la lista de hoy; rol
  creado por las `rutasWeb` de sus secciones.
- Las ~15 comprobaciones sueltas de las pantallas (`puedeGestionar`,
  `puedeCambiar`, `MESA_COMPLETA`, `llevaElCensoEnMesa`, `tareas.ts`…) pasan a
  `puede(usuario, cargos, seccion)`, la misma regla que el backend.
- **Accesos**: pestaña «Roles» (lista con cuántas personas lo tienen; crear o
  editar con nombre y casillas agrupadas como el menú; borrar desactivado con
  personas). El selector de cargo ofrece los seis fijos y los roles creados.
- El nombre del cargo que se enseña (barra, Accesos, Auditoría) es el del rol
  creado.
- Inicio: las tarjetas y tareas de las secciones que tiene.

## Etapas

1. Backend: catálogo, migración, `checkRole` y `puede`, secciones en cada
   router, sesión, tiempo real, API de roles y pruebas (por cada sección, un rol
   con solo ella entra en sus rutas y en ninguna otra; Sistema siempre 403).
2. Web: Accesos → Roles, menú y guardas, comprobaciones sueltas, Inicio.
3. Auditoría de seguridad (`security-audit`) sobre el diff entero.

## Inventario de hoy (17-12-2026)

207 `checkRole` en `src/routes` (33 con lista literal). Listas compartidas en
`routes/roles.ts`; copias en `jwt.handle.ts`, `mesa.service.ts`,
`admin.schema.ts`, `auth.routes.ts`, `lib/api/mesa.ts` y `lib/api/accesos.ts`.
Usos fuera de `checkRole`: `cms-eventos.controller`, `mesa.controller`,
`tienda.controller`, `panel.controller`, `aviso.service`, `domain/avisos.ts`,
`informe-anual.service`, `mis-datos.service`, `admin.service`.
