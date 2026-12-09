# El ajuar, una a una y con el texto sobre la foto

Decidido el 09-12-2026 (PC A), con «adelante» para una sesión nueva. Maquetas
en el lienzo «Sagrada Titular · El ajuar, maquetas»
(https://claude.ai/artifact/1tu4hDn3bY5re3TbxbEekc): el usuario eligió la **C**
y, en el móvil, **el velo a pantalla completa** (la «C en el móvil» del lienzo
aún lo enseña dentro de la foto: manda esta hoja).

## Qué es el ajuar

El bloque `detalles` de Sagrada Titular con ancla `ajuar`: hoy en
`tamano: compacto` (bandas de 270 px), siete piezas por defecto (el rostro, la
corona, el corazón, las manos, la saya, el manto y el rosario; las dos últimas
sin texto). La galería en mosaico que va debajo no se toca.

Los textos de ahora son cortos, pero cada uno admite hasta 1200 caracteres
(`topes.relato`) en párrafos separados por una línea en blanco: el diseño
tiene que aguantar textos de varios párrafos sin que la página salte.

## Cómo se ve

**Escritorio (md en adelante)**

- Arriba, los nombres de todas las piezas, pulsables (índice, como el raíl de
  la cronología «una a una»).
- En medio, la pieza actual a 4:5 (unos 480 px de ancho como mucho); la
  anterior y la siguiente asoman a los lados, apagadas (opacidad ~0,38) y
  pulsables. Sin vecina, el hueco se queda vacío.
- Sobre la foto, al pie, el título encima de una sombra suave y el botón
  **«Leer»** (dorado, con borde; solo si la pieza tiene texto).
- «Leer» sube desde abajo un **velo oscuro** que cubre la foto con el título,
  un filete de oro y los párrafos; la foto queda detrás, desenfocada y un poco
  acercada. Si el texto no cabe, se baja **dentro del velo**. La foto no cambia
  de tamaño nunca.
- El velo **sigue abierto al pasar de pieza** hasta que se cierra (✕ o
  Escape). En una pieza sin texto no hay velo.
- Debajo, las flechas y el contador «02 / 07». También ← → del teclado y
  deslizar con el dedo (como `CronologiaUnaAUna`: 50 px, solo táctil).
- El cambio de pieza, con la transición de la cronología (framer-motion; con
  «reducir movimiento», solo fundido).

**Móvil (por debajo de md)**

- La foto centrada (casi todo el ancho) con un borde de las vecinas a cada
  lado, el título y «Leer» al pie de la foto; flechas y contador debajo; sin el
  índice de nombres.
- «Leer» abre el texto **a pantalla completa**: la foto desenfocada de fondo,
  el título, los párrafos con su desplazamiento, la ✕ arriba y las flechas
  abajo para seguir leyendo pieza a pieza sin salir (también deslizando).

**Lo que se conserva del bloque:** `encuadre` de cada foto (`posicionDe`), la
foto que no carga (`useFotoQueFalla`: sin foto, el texto se ve directamente,
sin velo), el título h2/h3 según haya título de bloque, `parrafosDe` para los
párrafos.

## Plan

1. **`shared/presentacion-de-bloques.json`:** `detalles.tamano` gana
   `unaAUna`. Etiqueta en `features/cms/constructor/etiquetas.ts`:
   `'detalles.tamano.unaAUna': 'Una a una, el texto sobre la foto'`.
2. **Web:** `components/bloques/DetallesUnaAUna.tsx`, que `BloqueDetalles`
   usa con ese valor. Mecánica tomada de `CronologiaUnaAUna`
   (`BloqueCronologia.tsx`). Accesibilidad: «Leer» con `aria-expanded` y
   `aria-controls`; al abrir, el foco al título del velo; al cerrar, de vuelta
   a «Leer»; el velo cerrado, `inert`/oculto. En el móvil, un `Dialog`
   `fullScreen` de MUI (atrapa el foco y cierra con Escape).
3. **Migración de contenido** `20270111100000_ajuar_una_a_una` (fecha tras la
   última, `20270110100000_trono_a_dos_columnas`): en `ContenidoPagina` de
   Sagrada Titular, el bloque `detalles` con ancla `ajuar` pasa de `compacto`
   a `unaAUna`. Buscar la ruta y el valor como
   `20270106100000_sagrada_titular_detalles_compactos` (con `JSON_VALUE`, nunca
   `LIKE` sobre el JSON: notas §9); solo si sigue en `compacto`, así es
   repetible y respeta lo que el Grupo haya cambiado.
4. **Pruebas (Vitest):** pasar con flechas, teclado y nombres; «Leer» no sale
   sin texto; el velo sigue abierto al pasar, se cierra con Escape y devuelve
   el foco; en el móvil abre el diálogo; foto que falla. Contraste del texto
   sobre el velo (`#ece9e4` sobre `rgba(14,13,15,0.8)` encima de la foto).
5. Revisión (skill `revision`), `npx tsc -b`, `npx vitest run --reporter=dot`,
   y verlo en el navegador en escritorio y móvil. Commit; **no desplegar** sin
   que lo diga el usuario.

Reparto: lo escribe un implementer (Sonnet) con esta hoja; el líder revisa.

## Después: la D (09-12-2026, tarde, con «adelante» para una sesión nueva)

Ya desplegado: fotos enteras (`contain`), en círculo y del alto de la pantalla
(`cf8f36ea`, `ca5c8958`). El usuario eligió luego la **D** del lienzo
(«D · Flechas blancas sin círculo y sin número» y «D en el móvil, flechas
blancas»):

- **Escritorio:** las flechas salen de debajo y van a los lados de la foto,
  entre ella y las vecinas: blancas, sin círculo, finas (36 px, trazo 1,25,
  opacidad 0,85), con una zona de pulsar de 48 × 72. **Fuera el contador**
  «01 / 07». La fila de nombres sigue arriba. Lo que dejan libre las flechas
  de abajo va a la foto (en una pantalla de 552 px, de ~250 × 311 a ~301 × 376:
  recalcular `ANCHO` en `DetallesUnaAUna.tsx`).
- **Móvil:** las mismas flechas sobre la foto, a media altura y pegadas a sus
  bordes, con una sombra suave (`drop-shadow`) para fotos claras; sin
  contador. En el diálogo del texto a pantalla completa, igual: sin contador.
- Las pruebas que buscan el contador o «Pieza anterior/siguiente» bajo la foto
  se ajustan; los nombres accesibles de las flechas se quedan.
