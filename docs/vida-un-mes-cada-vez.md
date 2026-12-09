# Vida, un mes cada vez

Decidido el 09-12-2026 (PC A), con «adelante» para una sesión nueva. Maquetas
en el lienzo «Vida · Un año en el Grupo, maquetas»
(https://claude.ai/artifact/RRrZppTN9NxgH9hXEhG8ge): vale la **F** («El texto
al lado» y «F en el móvil»), con la reproducción del anillo. Las otras del
lienzo (el texto sobre la foto, los cuatro estilos) son descartes.

## Qué es

El bloque `calendarioDePared` de la página `vida` («Un año en el Grupo»): doce
meses (`MesDeCalendario`: `titulo`, `texto`, `foto`, `fotoAlt`, `tono`), hoy
en `disposicion: dosLados`. En la real, seis meses no tienen foto.

## Cómo se ve

**Escritorio (md en adelante)**

- Un solo mes visible, a toda la pantalla bajo la barra fija (alto de la
  pantalla menos la barra, como el ajuar: `100svh` menos lo de arriba).
- Dos columnas: la foto (el resto del ancho) y el texto (400 px, fondo
  `#0e0d0f`, filete dorado a la izquierda).
- La foto **entera** (`object-fit: contain`), sobre la misma foto desenfocada
  y oscurecida que rellena el hueco. Sin foto: el vino de la web y el nombre
  del mes en grande, muy apagado.
- Columna del texto: «Un año en el Grupo», el mes en grande, filete, el
  título, el texto corto y el **relato** (nuevo). Si no cabe, se baja dentro
  de la columna; la foto no se mueve nunca.
- Flechas blancas sin círculo, a los lados de la foto (las mismas del ajuar).
  Los meses van en círculo.
- Abajo de la columna, un botón: el **anillo** fino (se cierra en 8 s) con el
  icono de pausa dentro y la palabra **«Pausa»** al lado («Seguir» parado);
  `aria-pressed`. Pasa **cada 8 segundos**. Pasar a mano reinicia el anillo.
- Cambio de mes: **fundido lento** (~0,6 s apagar + 0,6 s encender, opacidad).
  Con «reducir movimiento»: no pasa solo (se queda en pausa) y el cambio es
  inmediato.
- Pasando solo, sin anunciar cada cambio (`aria-live="off"`); parado, `polite`.
  Se para al pasar el ratón por encima o al tener el foco dentro, y no avanza
  con la pestaña oculta.

**Móvil:** la foto arriba (400 px de alto) con las flechas sobre sus bordes y
el texto debajo, en su bloque con su propio desplazamiento; el anillo y
«Pausa» al pie. Deslizar con el dedo pasa de mes (50 px, como el ajuar).

## Plan

1. **Contrato:** `MesDeCalendario` gana `relato?: string` (hasta
   `topes.relato`, párrafos con línea en blanco, `parrafosDe`), en el esquema
   arktype del backend y en `lib/api/contenido.ts`. Opcional: lo guardado
   sigue valiendo sin migrar la forma.
2. **`shared/presentacion-de-bloques.json`:** `calendarioDePared.disposicion`
   gana `unMes`. Etiqueta: «Un mes cada vez, a toda la pantalla».
3. **CMS:** en el formulario del calendario, el campo «Relato» por mes
   (varias líneas, con su contador).
4. **Web:** `components/bloques/CalendarioUnMes.tsx`, que
   `BloqueCalendarioDePared` usa con ese valor.
5. **Migración de contenido** `20270112100000_vida_un_mes` (tras
   `20270111100000_ajuar_una_a_una`): el `calendarioDePared` de `vida` pasa a
   `unMes` solo si sigue en `dosLados` o sin valor (`JSON_VALUE`, nunca
   `LIKE`: notas §9).
6. **Pruebas (Vitest):** pasa solo a los 8 s (temporizadores falsos), pausa y
   «Seguir», flechas y círculo, se para con el foco dentro, mes sin foto,
   relato largo. Una del backend para `relato` y la migración.
7. Revisión, `tsc -b`, suites, y verlo en el navegador (escritorio de 552 px
   de alto y móvil). Commit; desplegar solo si lo dice el usuario.
