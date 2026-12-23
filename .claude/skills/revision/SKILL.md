---
name: revision
description: Revisión de cambios propia del proyecto Desamparados, con las trampas conocidas de este código. Usar cuando se pida revisar un diff, una rama o un trabajo antes de commitear o desplegar. Complementa a /code-review (fallos generales) y a security-audit (seguridad a fondo); no los sustituye.
---

# Revisión de cambios

Primero `git status` y `git diff --stat`, para ver qué ha cambiado y si hay
ficheros que no deberían estar (`.env`, volcados, `storage/`); luego, el diff.

Además de los fallos, mirar que cada cosa esté en su capa (skills `backend` y
`frontend`), que lo de `shared/` se haya tocado en los dos lados y que no haya
consultas en bucle ni fotos sin tope: el VPS es modesto. Para algo delicado de
permisos o datos personales, pasar además `security-audit`.

## Lista propia de este proyecto

- ¿Ruta nueva declarada **antes** de un `.use(authenticateToken)`? ¿Lleva sus
  middlewares en línea? ¿`checkRole` en toda ruta de staff?
- ¿`orderBy` paginado sin desempate `{ id: 'asc' }`? ¿Esquema con `query` que
  olvida `...paginacionQuery`?
- ¿Cambia la forma de un JSON guardado sin migración de contenido?
- ¿Migración nueva con nombre y fecha correlativos? ¿Anotada para el despliegue?
- ¿Datos personales en logs, auditoría, asuntos de correo o respuestas que no
  los necesitan? ¿HTML del CMS saneado?
- ¿Texto visible nuestro con «Hermandad», «Cofradía» o «Sagrados Titulares»
  (los textos reales del Grupo van tal cual)? ¿«Tus hijos» donde el tutor
  puede no ser el padre?
- ¿Datos del Grupo escritos a mano en vez de `instalacion/datos-entidad.json` o
  `config/site.ts`? ¿Algo inventado sin marcar como ejemplo?
- ¿Prueba que pasa sin mirar (skip como función, `queryByRole` con un diálogo
  abierto, `as unknown as`)?
- ¿Color nuevo sin contraste AA comprobado?

## Informe

Cada hallazgo con fichero y línea, qué falla, cómo se reproduce y la
propuesta. Si no hay nada, decirlo claro.
