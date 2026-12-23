# Desamparados

Web del Grupo Parroquial Nuestra Señora de los Desamparados (Málaga): web
pública, CMS y área de hermanos.

## Siempre

- **Hablar en español**, también en commits, comentarios y mensajes al usuario.
- La corporación es **el Grupo Parroquial** (masculino). Nunca «Hermandad» ni
  «Cofradía» en el texto visible que escribamos nosotros. Sus miembros sí son
  «hermanos». Excepción: los textos reales que entrega el Grupo se publican
  tal cual, aunque digan «hermandad», «cofradía» o «Titulares».
- Antes de tocar nada delicado, leer en `docs/notas-del-proyecto.md` el índice
  y el apartado que toque: recoge las trampas que no se ven en el código. No
  repetirlas aquí.
- Los comentarios explican **por qué**, no qué: así está escrito todo el código.
  Lo normal, una o dos líneas; más solo si cuentan una trampa, una decisión o
  un asunto de seguridad que no se ve en el código. Esto manda sobre el tope de
  `antislop-code`, y los comentarios que ya hay no se recortan por su largo.
- Se trabaja en **dos PC a la vez (A y B)**, cada uno con sus tareas: antes de
  coger una, leer el reparto en `docs/hoja-de-ruta.md`. Si no sabes en cuál
  estás, pregúntalo.

## Mapa

| Carpeta | Qué es |
|---|---|
| `backend-desamparados/` | API: Express 5, TypeScript, Prisma 7 sobre MariaDB, validación con arktype |
| `desamparados-web/` | React 19, Vite, MUI 9, React Query; web pública, CMS (`/cms`) y área de hermanos |
| `shared/` | JSON que leen los dos lados (tipos de bloque, páginas, topes…). Un cambio aquí toca a ambos |
| `docs/` | notas, despliegue, `servidor.md` (el VPS tal como está y cómo se abre y cierra la web), `hoja-de-ruta.md` (qué falta y cómo va: se actualiza con cada commit) y traspasos (`traspaso-*.md`: al empezar, solo el más reciente) y `hoja-de-ruta-hecho.md` (las tareas ya terminadas: no se lee al empezar) |

Una tarea que cruza API, web y `shared/` se diseña de punta a punta antes de
escribir código: primero el contrato (esquema arktype y tipo de `lib/api/`).

## Comprobar

| | Tipos | Pruebas |
|---|---|---|
| Backend | `npm run comprobar-tipos` (no `tsc --noEmit`) | `npm test` (necesita MariaDB) |
| Frontend | `npx tsc -b` (no `tsc --noEmit`) | `npx vitest run` (el tope de 30 s ya está en `vitest.config.ts`) |
| Punta a punta | (en el `tsc -b` de la web) | `npm run e2e` en la web, con backend y Vite levantados (skill `testing`) |

**Solo lo tocado:** en local se pasan las pruebas de los ficheros cambiados
(`npx vitest related … --run`, `npx tsx --test test/<tema>.test.ts`); las
suites enteras las pasa GitHub en cada subida. En local, entera solo la del
lado afectado, y solo si se toca `shared/` (las dos), el esquema, `checkRole`
o la sesión (detalle en la skill `testing`).

**Salidas cortas:** cada línea que devuelve un comando se relee en todos los
pasos siguientes de la sesión. Las suites, con salida corta y solo los fallos
(`npx vitest run --reporter=dot`, `npm test 2>&1 | tail -40`); `git diff
--stat` antes que el diff entero; registros con `tail` o `grep`. En el
navegador, leer el texto o el DOM antes que pedir capturas.

**Traspasos cortos:** al empezar se lee **solo el traspaso más reciente** y
solo su apartado de arriba («Para empezar» y los pendientes); los anteriores,
solo si hace falta algo concreto. Debajo, por cada tarea, solo lo que la hoja
de ruta y las notas no recogen (decisiones del usuario, lo que falta, lo hecho
fuera del código). El detalle de lo programado va en la hoja de ruta, no se
repite. Cada traspaso, como mucho unos 3 KB: lo que es especificación de una
tarea va a su propio documento en `docs/` y el traspaso lo enlaza.

Después de un `git pull`, `npx prisma generate` en el backend. Los datos de la
corporación están fuera de git, en `instalacion/datos-entidad.json`: sin él no
arranca nada (las pruebas usan el ejemplo, `shared/datos-entidad.ejemplo.json`).

## Skills del proyecto

`backend`, `frontend`, `cms`, `database`, `testing`, `revision` y `git`, en
`.claude/skills/`. La auditoría de seguridad es la skill global `security-audit`.

También en `.claude/skills/`, las de antislop (filtro contra diseño, textos y
comentarios genéricos): `antislop` (la base, va siempre), `antislop-ui`,
`antislop-copywriting`, `antislop-human`, `antislop-layoutmobile` y
`antislop-code`. Son de terceros: no se editan, se actualizan copiando la
versión nueva. Ya están instaladas: no lanzar su asistente de instalación. El
modo es «during» (aplicar las reglas mientras se trabaja), sin preguntarlo,
salvo que el usuario pida «after» (auditar lo ya hecho).
