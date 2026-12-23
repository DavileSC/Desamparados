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
- **Contestar dudas no es la orden de empezar**: con las dudas resueltas,
  resumir el plan y esperar un «adelante». Leer código para prepararlo sí se
  puede.
- Hacer lo pedido. Si aparece otra cosa que convendría arreglar, apuntarla al
  final sin tocarla.
- **El backend y la web los arranca el usuario**, cada uno en su PowerShell: si
  hacen falta y no responden (puertos 3001 y 5173), pedírselo.

## Mapa

| Carpeta | Qué es |
|---|---|
| `shared/` | JSON que leen los dos lados (tipos de bloque, páginas, topes…). Un cambio aquí toca a ambos |
| `docs/` | notas, despliegue, `servidor.md` (el VPS tal como está y cómo se abre y cierra la web), `hoja-de-ruta.md` (qué falta y cómo va: se actualiza con cada commit) y traspasos (`traspaso-*.md`: al empezar, solo el más reciente) y `hoja-de-ruta-hecho.md` (las tareas ya terminadas: no se lee al empezar) |

Una tarea que cruza API, web y `shared/` se diseña de punta a punta antes de
escribir código: primero el contrato (esquema arktype y tipo de `lib/api/`).

## Comprobar

| | Tipos | Pruebas |
|---|---|---|
| Backend | `npm run comprobar-tipos` (`tsc --noEmit` se deja fuera las pruebas) | `npm test` (necesita MariaDB) |
| Frontend | `npx tsc -b` (`tsc --noEmit` no comprueba nada y sale siempre en verde) | `npx vitest run` |
| Punta a punta | (en el `tsc -b` de la web) | `npm run e2e` en la web, con backend y Vite levantados (skill `testing`) |

**Solo lo tocado:** en local se pasan las pruebas de los ficheros cambiados
(`npx vitest related … --run`, `npx tsx --test test/<tema>.test.ts`); las
suites enteras las pasa GitHub en cada subida. Los pocos cambios que piden una
entera en local están en la skill `testing` («Qué suite pasar»). Lo que ya ha
salido en verde no se repite si no ha cambiado el código. En una migración, o
en un fallo difícil de reproducir, se comprueba todo lo que haga falta.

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

## Diseño y textos: antislop

Las skills `antislop*` se cargan **al tocar interfaz o texto visible**, no en lo
demás: la base sola son unos 15.000 tokens. Para los comentarios del código
basta la regla de arriba.

- Modo «during» (aplicar las reglas mientras se trabaja), sin preguntarlo, salvo
  que el usuario pida «after» (auditar lo ya hecho). Ya están instaladas: no
  lanzar su asistente.
- La dirección de diseño que piden es la que ya tiene la web: su tema y sus
  páginas.
- De su «Delivery Gate», comprobar lo que ha cambiado y contar solo lo que
  falle o no se haya podido mirar, no la lista entera.
- Son de terceros: no se editan, se actualizan copiando la versión nueva.
- `hallmark` (global) no se usa aquí salvo que el usuario la nombre: hace lo
  mismo con otras reglas.

## Permisos

`.claude/settings.json` bloquea o pregunta lo que no se puede deshacer (leer
`.env` y las copias, `push --force`, `migrate dev`, `ssh`, desplegar…). Si algo
queda bloqueado, no buscar otro camino: decírselo al usuario.
