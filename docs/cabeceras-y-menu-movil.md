# Cabeceras bien encuadradas y la Virgen en el menú del móvil

Pedido el 09-12-2026 (PC A), para una sesión nueva. Se despliega junto con lo
del ajuar que está sin desplegar («Acercar» y la foto ampliada). Antes de
programar, enseñarle el plan y esperar su «adelante».

## 1. Las cabeceras, encuadradas desde el principio

**Qué pasa:** en las cabeceras a sangre (`CabeceraASangre.tsx`, p. ej.
Historia), la barra fija tapa la parte de arriba de la foto y, según la foto,
la Virgen sale sin cabeza (captura del 09-12: Historia, en escritorio de 1915
de ancho, con la cara bajo el menú).

**Lo que hay:** la cabecera ya tiene `encuadre` (0–100, solo la altura,
`objectPosition: 50% y%`) editable en el CMS, con `ENCUADRE_POR_DEFECTO`.

**Lo que hay que mirar:**
- Por qué falla con el encuadre que hay: ¿la foto empieza debajo de la barra
  o detrás? Si va detrás, el punto elegido debe caer en la parte *visible*,
  bajo la barra, no en el centro geométrico de la foto.
- Que el encuadre valga en todos los anchos, del móvil a 1920. Quizá haga
  falta un encuadre por pantalla, como ya tiene la portada (`EncuadrePorPantalla`).
- Si «desde el principio» significa un valor por defecto mejor (las caras
  suelen ir en el tercio de arriba) o encuadrar al subir la foto. Preguntárselo.

## 2. Siempre la misma foto de la Virgen en el menú del móvil

**Qué pasa:** el menú del móvil y la tableta (`CajonMovil`) es translúcido y deja
ver la foto de la página que hay debajo, así que cambia según la página.

**Lo que quiere:** que al abrirlo se vea siempre la foto del rostro de la
Virgen con la corona (su fichero: `C:\Users\Davile\Downloads\006_TRIDUO-25-compressed.jpg`,
2352 × 1568, 4,9 MB; pasarla a WebP con sus tamaños, como las demás).

**Lo que hay:** en el CMS, Portada → «Fondo del menú del móvil»
(`FondoDelMenuMovil.tsx`), que hoy solo regula la opacidad.

**Plan probable:** un ajuste editable «Foto del fondo del menú» (foto y
encuadre del móvil), con esa foto por defecto, pintada detrás del menú en todas
las páginas. Con el menú abierto, las letras deben seguir leyéndose sobre la
foto (velo oscuro, comprobar el contraste).
