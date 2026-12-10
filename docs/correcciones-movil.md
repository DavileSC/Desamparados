# Correcciones del móvil (pedidas el 10-12-2026)

Siete arreglos visuales del móvil que pidió el usuario tras la presentación.
Todos se vieron en la real a 390 px de ancho el 10-12 y pasan tal como los
describe. Tiene el «adelante»: se hacen las siete, en este orden o en el que
convenga, y se miran en el navegador antes de subir.

La foto de la Virgen del menú (Portada → «Fondo del menú del móvil») queda
como está, con opacidad 92: decisión del usuario, no tocarla.

## 1. Acceso hermanos en el menú del móvil

**Ahora:** en `CajonMovil` (`components/barra/`) es un enlace pequeño dorado
en mayúsculas, abajo, encima de las redes. En el PC es un botón en la barra.
**Quiere:** el mismo botón que en el PC, en el menú del móvil, en lugar de
ese enlace. El menú también tiene «Hermanos» (`/acceso`) en la lista: ese se
queda.

## 3. Patrimonio: al abrir un apartado, ir a su principio

`/sabado-de-pasion/patrimonio`: tres apartados en acordeón (El trono,
Enseres e insignias, El cortejo); al abrir uno se cierra el otro. Con El
trono abierto, al abrir Enseres el título quedó a −2.297 px (scrollY 3160):
caes a mitad. **Quiere:** al abrir uno, la página lo deja con su título
arriba, bajo la barra fija (contar su alto; mirar `scroll-margin-top` o
desplazar tras la animación de cierre del otro). Que funcione igual en el PC.

## 4. Grupo Joven: las tarjetas de foto, una a una

`/grupo-joven`, abajo: tira horizontal de tarjetas de 200 px (foto, ceja,
título y texto) con barra de desplazamiento visible; siempre queda una
cortada. **Quiere:** en el móvil, una tarjeta cada vez a todo el ancho del
contenido, que se pase de una en una (scroll-snap) y sin barra visible.

## 5. Sagrada Titular: carrusel de piezas sin las de los lados

`/sagrada-titular`, el carrusel del ajuar en «una a una» (`BloqueCarrusel`,
la D: `docs/ajuar-una-a-una.md`): en el móvil asoman las piezas vecinas a los
lados y las flechas («Pieza anterior/siguiente») van sobre la foto y se
pierden con ella. **Quiere:** en el móvil, solo la pieza actual y las flechas
en el hueco que dejan las vecinas, fuera de la foto. No tocar el escritorio
ni romper deslizar, «Acercar» y la foto ampliada.

## 6. Dossier de Prensa: imagen arriba, texto debajo

`/publicaciones/dossier-prensa`: portada de 120 px a la izquierda y columna
de texto estrecha al lado; cuanto más texto, más hueco bajo la portada.
**Quiere:** en el móvil, la imagen arriba (más grande) y el texto debajo a
todo el ancho. Mirar si Newsletter usa el mismo componente (577edda9) y
arreglar los dos.

## 7. Acceso hermanos sin scroll

`/acceso` (`features/altas/auth/AccesoPage.tsx`, marco `app/MarcoAcceso.tsx`,
que ya usa 100dvh). Medido: necesita ~595 px de alto; a 560 sobran 33 px.
Bloques (a 760 de alto): título 81, formulario 193–449, texto de alta 525,
«Ya soy hermano» 618, «Quiero hacerme hermano» 684. **Quiere:** sin scroll.
Apretar espacios verticales en el móvil hasta que quepa desde ~540 px, sin
quitar nada ni bajar la letra. Con el teclado abierto siempre habrá algo:
avisarle.

## 8. El botón de atrás cierra el menú

Con el menú del móvil abierto, el atrás del teléfono (o el gesto) cambia la
página de debajo y el menú sigue abierto: `components/barra/` no toca el
historial. **Decidido:** el atrás **solo cierra el menú** y te deja en la
página; una segunda pulsación ya va atrás. Al abrir, apuntar una entrada en
el historial; al cerrar con la X, Esc o un enlace, quitarla sin que el
enlace pierda su navegación (cuidado con el doble `history.back()` al pulsar
un enlace del menú). Prueba en `BarraDeNavegacion.test.tsx`.
