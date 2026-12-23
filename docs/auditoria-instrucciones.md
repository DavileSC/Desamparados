# Auditoría de las instrucciones de Claude Code (23-12-2026)

Repaso de `CLAUDE.md`, skills, agentes y reglas de la memoria. **Terminado el
23-12-2026:** todo aplicado menos el 8, descartado. Se fue punto por punto con
el usuario: enseñar la comprobación, esperar su sí o su no, aplicar solo ese
punto y marcarlo aquí.

Los números de línea son del 23-12-2026: buscar por el texto, no por la línea.
«Memoria» es `~/.claude/projects/C--Users-Davile-Documents-Proyecto-Desamparados/memory/`
(solo en el PC A, fuera de git).

## Cambios propuestos

### [x] 1. Sitemap: `.claude/skills/frontend/SKILL.md:65-66`

- **Ahora:** «`npm run sitemap` y commitear `public/sitemap.xml` (el CI lo exige)».
- **Cambio:** `public/sitemap.xml` → `shared/rutas-publicas.json`.
- **Comprobar:** `ls desamparados-web/public/sitemap.xml` (no existe) y
  `grep -n rutas-publicas .github/workflows/verificacion.yml` (es lo que compara el CI).

### [x] 2. Roles creados: `.claude/skills/backend/SKILL.md:37-40`

- **Ahora:** la lista de roles acaba en `SECRETARIA`; falta `PERSONALIZADO`.
- **Cambio:** sustituir el punto por estos dos:

  ```md
  - Roles (`enum Role` de Prisma): `USER`, `ADMIN`, `TESORERIA`, `ALBACERIA`,
    `HERMANO_MAYOR`, `REDES`, `SECRETARIA` y `PERSONALIZADO` (los creados desde
    Accesos). Cada router define su lista (`rolesCMS`…); `checkRole` es
    obligatorio en toda ruta de staff y ya exige la sesión del CMS.
  - Un rol creado solo pasa si la ruta declara sus secciones,
    `checkRole(roles, { secciones: ['agenda'] })`, o `{ todoElEquipo: true }` si
    es de todo el equipo. Sin eso queda cerrada para él
    (`docs/roles-personalizados.md`).
  ```
- **Comprobar:** `grep -n PERSONALIZADO backend-desamparados/prisma/schema.prisma
  backend-desamparados/src/middleware/checkRole.ts` y leer el «Caso 3» de `checkRole.ts`.

### [x] 3. Tope de las pruebas: memoria, `comprobar-tipos-del-frontend.md:24-25`

- **Ahora:** «para los tests, que van con `--testTimeout=20000` y `--pool=threads`».
- **Cambio:** «para los tests: el tope de 30 s ya está en `vitest.config.ts`, sin
  `--testTimeout`».
- **Comprobar:** `grep -n testTimeout desamparados-web/vitest.config.ts` (30000).

### [x] 4. Falsos rojos: memoria, `suite-frontend-falsos-rojos.md:34-37`

- **Ahora:** «`vitest.config.ts` lleva `testTimeout: 20000`»; la línea 41 ya dice 30 s.
- **Cambio:** dejar el párrafo en:

  ```md
  **How to apply:** `vitest.config.ts` lleva `testTimeout: 30000`: basta
  `npx vitest run`, sin `--testTimeout`. El backend no tiene este problema
  (`npm test`, en serie).
  ```
- **Comprobar:** lo mismo que el 3.

### [x] 5. Reparto con agentes: memoria, `trabajar-con-agentes.md:3,8,11` y `MEMORY.md:3`

Es una decisión del usuario (08-12-2026, para gastar menos): preguntarle antes si
quiere excepciones. Si no, se descarta.

- **Ahora:** «No escribo el código yo», también en cambios de dos líneas.
- **Cambio:**
  - Línea 8, última frase: «Delego lo que compensa el arranque en frío de un
    agente: búsquedas por muchos ficheros y tareas con entidad y plan cerrado. Lo
    que sale en pocas llamadas (leer unos ficheros, un puñado de ediciones) lo
    hago yo.»
  - Línea 11, última frase: «En una tarea ya delegada solo entro si Sonnet se
    queda dando vueltas y no pasa una barrera.»
  - Línea 3 (`description`) y `MEMORY.md:3`: Haiku explora y Sonnet escribe lo
    que tiene entidad; lo pequeño, yo; yo reviso.
- **Comprobar:** en un cambio pequeño real, comparar los tokens con y sin agente
  (skill `session-report`), sumando los del agente.

### [x] 6. `.claude/agents/implementer.md:6`

- **Ahora:** «Corre los tests antes de terminar», que se puede leer como la suite entera.
- **Cambio:** «Implementa solo lo que dice el plan. Antes de terminar, pasa los
  tipos y las pruebas de lo tocado como dice la skill `testing` («Qué suite
  pasar») y di cuáles has pasado y con qué resultado.»
- **Comprobar:** contrastarlo con «Solo lo tocado» de `CLAUDE.md`; en la siguiente
  tarea delegada, mirar qué pruebas lanza.

### [x] 7. Duración de la suite: `.claude/skills/testing/SKILL.md:22`

- **Ahora:** «`npm test` (≈3,5 min)». La memoria recoge 21-23 min medidos en local.
- **Cambio:** «`npm test` (entera es lenta)», sin cifra que caduque.
- **Comprobar:** `grep -n "21 min" ` en `suite-frontend-falsos-rojos.md` y
  `grep -n "23 min"` en `plazo-papeletas-cola-local.md`. No hace falta lanzar la suite.

### [x] 8. DESCARTADO: `~/.claude/skills/security-audit/SKILL.md:17` (afecta a todos los proyectos)

Opus 5.6 no siempre razona: lo decide en cada petición, y pedírselo influye.

- **Ahora:** «Use extended thinking throughout. Read carefully before reporting.»
- **Cambio:** quitar la línea. Opus 5.6 siempre razona; la profundidad la da el
  nivel de esfuerzo.
- **Comprobar:** pasar la skill al mismo fichero antes y después y comparar los hallazgos.

### [x] 9. `~/.claude/skills/graphify/SKILL.md:242` (afecta a todos los proyectos)

- **Ahora:** «MANDATORY: You MUST use the Agent tool here…», aunque haya dos documentos.
- **Cambio:**

  ```md
  Use the Agent tool when the uncached files fill more than one chunk: parallel subagents are much faster there. For a single chunk, or when the user has asked for no subagents, extract inline following `references/extraction-spec.md` and write the same chunk JSON to CHUNK_PATH, so Step B3 can merge it.
  ```
- **Comprobar:** en el próximo `/graphify . --update`, que no lance agentes y que el
  grafo salga. Una actualización de graphify puede deshacer el cambio.

## Decisiones del usuario (sin cambio propuesto)

- [x] **A. «Hermandad» y «Cofradía»:** `CLAUDE.md:9-10` y `revision/SKILL.md:35`
  las prohíben en texto visible; la memoria (`textos-reales-tal-cual.md`, 06-12)
  manda publicar tal cual los textos reales que las llevan. ¿Se añade la excepción
  a `CLAUDE.md`? El PC B no ve la memoria.
- [x] **B. Suite entera por lado:** la memoria (21-12) la limita al lado afectado;
  `CLAUDE.md:41-43` y `testing/SKILL.md:17-18` no lo dicen. ¿Se lleva allí?
- [x] **C. Commits:** `trabajar-con-agentes.md:11` dice «hago el commit» y
  `git/SKILL.md:11`, «solo cuando se pida». ¿El «adelante» incluye el commit?
- [x] **D. Comentarios:** `antislop-code/SKILL.md:126` pide una línea, dos como
  mucho; el código explica el porqué en párrafos. ¿Cuál manda?
- [x] **E. Antislop:** sin su bloque en `CLAUDE.md` puede lanzar su instalador, y
  sin preferencia guardada pregunta el modo en cada sesión. ¿Se fija un modo?

## Lo que no se miró

`hallmark` (enlace simbólico) no se leyó. De antislop, `graphify`,
`security-audit`, las skills de `synced/` y los plugins solo se leyó una parte o
se buscaron patrones.
