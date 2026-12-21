# Estadísticas de visitas para la Junta

Encargo del 21-12-2026 (PC A). El informe de GoAccess en un marco no lo
entiende la Junta: «yo como programador sí la entiendo, pero debe usarla más
gente». Se sustituye por un resumen en lenguaje llano. Maquetas en el lienzo
«Estadísticas de visitas · maquetas»: **elegida la A** («En una frase») y, en
«Este año», **la gráfica de meses con hitos de la B**.

## Por qué no se usa el JSON de GoAccess

Suma todo el histórico y no se filtra por semana. La API hace su propio
resumen diario en la base, leyendo el registro que ya escribe nginx.

## Lectura del registro (API)

- `compose.yaml`, servicio de la API: montar
  `./registros/visitas:/app/backend-desamparados/registros/visitas:ro`.
- Una vuelta al arrancar y luego cada hora (`setInterval(...).unref()`, como
  `arrancarRecordatorios`, arrancada desde `src/index.ts` con `void import`).
  Solo si el módulo `estadisticas-de-visitas` está encendido.
- Lee `visitas.log` y `visitas.log.1` (logrotate usa `delaycompress`: el `.1`
  sigue sin comprimir y tiene la semana anterior). Si no existen, no hace nada.
- Formato de cada línea (`log_format visitas` en `docker/nginx/comun.conf`):
  `IP_RECORTADA - - [21/Dec/2026:10:00:00 +0100] "GET /ruta HTTP/1.1" 200 0 "PROCEDENCIA" "USER_AGENT"`.
  Una línea que no encaje se salta sin romper la vuelta.
- Por cada día (fecha de Madrid) que aparece en los ficheros, rehace sus filas
  desde cero y las sustituye en una transacción. Así releer no cuenta dos
  veces. **Excepción**: si el día ya guardado tiene más páginas que lo leído
  ahora (los ficheros ya no lo tienen entero), no se toca.
- Fuera los robots: user agent vacío o con `bot|crawl|spider|slurp|preview|headless`.
- Una **persona** en un día = IP recortada + user agent, solo en memoria,
  nunca se guarda. Las personas de una semana, mes o año son la **suma de las
  de cada día**, igual que hace GoAccess: la página lo explica.
- **Móvil**: user agent con `Mobi|Android|iPhone` (las tabletas cuentan como
  no móvil).
- **Origen** de una persona en un día: la procedencia de su primera línea
  con procedencia; sin ninguna, «Directamente». Por host: `instagram` →
  Instagram, `google.` → Google, `facebook`/`fb.` → Facebook, `whatsapp`/`wa.me`
  → WhatsApp, `t.co`/`x.com`/`twitter` → X, `tiktok` → TikTok, `bing`/
  `duckduckgo`/`ecosia`/`yahoo` → Otros buscadores; el resto, «Otras webs».
- La ruta se guarda tal cual llega (sin consulta), decodificada y sin la `/`
  final (salvo `/`).

## Esquema (migración `…100000_resumen_de_visitas`)

Sin datos personales: solo cuentas por día.

- `VisitasDelDia`: `fecha` (`@db.Date`, único), `personas`, `paginas`,
  `personasMovil`, `actualizadoEl`.
- `VisitasDeRuta`: `fecha`, `ruta` (`VarChar(500)`), `personas`, `paginas`;
  `@@unique([fecha, ruta])`.
- `VisitasDeOrigen`: `fecha`, `origen` (`VarChar(40)`), `personas`;
  `@@unique([fecha, origen])`.

## Contrato

`GET /api/estadisticas-de-visitas/resumen?periodo=semana|mes|anio&anio=2026`
(arktype; `anio` solo con `anio`, por defecto el actual). Misma guarda que hoy
(ADMIN, HERMANO_MAYOR, sección `estadisticas`). Semana = de lunes a hoy; mes =
del día 1 a hoy; se compara con el periodo anterior **hasta el mismo día**
(semana pasada de lunes al mismo día de la semana) para que sea justo.

```ts
interface ResumenDeVisitas {
  actualizado: string | null        // la última vuelta que leyó algo
  periodo: 'semana' | 'mes' | 'anio'
  anio: number
  aniosConDatos: number[]
  personas: number
  personasAntes: number | null      // null en «anio» o sin datos de antes
  paginas: number
  diaConMas: { fecha: string; personas: number } | null
  movil: number                     // 0..1 de las personas
  origenes: { nombre: string; personas: number }[]          // de más a menos
  loMasVisto: { nombre: string; ruta: string; personas: number }[]  // 7 como mucho
  dias: { fecha: string; personas: number }[]    // semana y mes, todos los días, también los de 0
  meses: { mes: number; personas: number; paginas: number; hito: string | null }[]  // solo anio, 12
}
```

- **Nombre de cada página**: se resuelve al leer, no se guarda. `/` →
  «Inicio»; las páginas por bloques, su título en la base; `/noticias/:slug`,
  `/publicaciones/...`, el título de la noticia o publicación; las demás
  rutas fijas, un nombre legible (tabla en el servicio, a partir de
  `shared/rutas-publicas.json`). Lo que no se reconozca, la ruta tal cual.
  Rutas con token (`/apadrina/gracias/:token`, enlaces de correo…) se juntan
  en una sola por su patrón y nunca enseñan el token.
- **Hitos de «Este año»**: los meses con más personas que la media del año
  llevan el título del acto de la Agenda (`Evento`) más cercano antes del día
  con más gente de ese mes, dentro del mismo mes; acortado a ~18 caracteres.
  Sin acto, sin hito.

## Pantalla (web)

`EstadisticasDeVisitasPage.tsx` se rehace como la maqueta A:

- Cabecera «Estadísticas de visitas», «Puesto al día hoy a las 10:00 · se
  rehace cada hora» y las píldoras Esta semana / Este mes / Este año.
- La frase grande: «Esta semana han entrado en la web unas **340 personas**,
  58 más que la semana pasada.» (redondeo a decenas por encima de 100: «unas»;
  por debajo, la cifra exacta y sin «unas»; «menos» si baja; sin comparación
  si `personasAntes` es null). Debajo: «Entre todas han abierto 1.210
  páginas, unas 3 o 4 cada una. El día con más gente fue el jueves.»
- Tres fichas: Desde el móvil («8 de cada 10»), Llegan sobre todo desde (el
  primero, «4 de cada 10. Después, Google y WhatsApp.»), Lo más visto (la
  primera página y «La abrieron 190 personas.»).
- Semana y mes: barras de personas por día, la del día con más en granate.
  Este año: la gráfica de meses de la maqueta B, con el hito encima de la
  barra en granate y la nota «Los nombres en granate son de la agenda de la
  web…». Selector de año si hay más de uno.
- Lo más visto (barras horizontales con nombre y cifra) y De dónde llegan (con
  porcentaje), con sus notas al pie de la maqueta.
- Pie: la nota de que las personas son una cuenta aproximada (sin cookies;
  quien entra desde el móvil y el ordenador, y quien vuelve otro día, cuenta
  dos veces) y, **solo para ADMIN**, «Ver el informe técnico» (el de GoAccess,
  en una pestaña nueva). `GET /informe` pasa a ser solo ADMIN en la API.
- Sin datos todavía: un aviso llano («Aún no hay visitas apuntadas…»), no un
  error. Esqueleto de carga como en las demás pantallas.
- Todo en el sistema de la web (MUI, colores del tema), nada de colores
  sueltos de la maqueta. Gráficas con divs, sin librerías nuevas. Móvil: las
  fichas en columna y la gráfica de meses con desplazamiento horizontal.

## Servidor (lo lanza el usuario)

`docs/servidor.md`, «Estadísticas de visitas»: contar que la API lee también
el registro (montado en solo lectura) cada hora y guarda el resumen en la
base; que el `.1` debe seguir sin comprimir (`delaycompress`); que GoAccess
queda para el informe técnico de Administración.
