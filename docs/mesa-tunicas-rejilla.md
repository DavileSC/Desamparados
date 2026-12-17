# Mesa · Túnicas: la ficha en rejilla, con desplegables y autocompletado

Decidido por el usuario el 17-12-2026, sobre las maquetas E1 (nazareno) y E2
(portador de trono) del lienzo «Túnicas y alta de prendas · maquetas»
(https://claude.ai/artifact/KyPbg3QaBwmjLdD8AHUG2M), con el autocompletado D1.

## 1. Fuera los números «de la ficha»

- Fuera los campos «Túnica de la ficha» y «Capirote o faraona de la ficha»
  y los `numeroTunica` / `numeroTocado` del borrador y del DTO de entregar.
- Al **entregar**, el servidor apunta solo en la ficha del hermano lo que se
  lleva: túnica del ropero → `Hermano.numeroTunica`; capirote o faraona →
  `Hermano.numeroTocado`. Túnica propia o «no lleva», o sin tocado: ese campo
  de la ficha **no se toca**. El cambio se audita como hoy (`diferenciasFicha`).
- La ficha se sigue corrigiendo a mano desde la edición del censo.

## 2. El puesto manda, también al abrir

- `borradorInicial` aplica el catálogo de la salida (`tunica`, `tocado`,
  `alturaHombro`), no solo `elegirPuesto`: un puesto sin túnica llega con
  túnica «No lleva» y cíngulo «No lleva», aunque el año pasado llevara.
- Las filas que el puesto no lleva **no se pintan**. En su lugar, un botón
  de texto discreto («+ Túnica», «+ Capirote o faraona») abre la fila para el
  caso raro (un monaguillo con túnica propia). La altura al hombro, solo en
  puestos con `alturaHombro`.

## 3. La rejilla

Una sola rejilla para toda la ficha: `110px | 1fr | 1fr`, `column-gap` 16 px.

| Fila | Col. 1 | Col. 2 | Col. 3 |
|---|---|---|---|
| Puesto | «Puesto» | desplegable de puestos (ocupa 2 y 3), cupo debajo | |
| Túnica | «Túnica» | desplegable Del ropero / Propia / No lleva | n.º con autocompletado (solo «Del ropero») |
| Tocado | «Tocado» | desplegable Capirote / Faraona / Ninguno | n.º con autocompletado |
| Hombro | «Hombro» | altura en metros, «La del año pasado» si viene de ahí | |
| Cíngulo | «Cíngulo» | desplegable Se lo lleva / Se le debe / Propio / No lleva | |
| Notas | «Notas» | observaciones (ocupa 2 y 3) | |
| | | «Dar la ropa» | «Cancelar la inscripción» (con borde) |

- Todos los campos con la misma altura; la etiqueta de la fila, centrada con
  el campo. Los mensajes («Libre en el ropero», «Quedan 63 en el ropero»,
  el cupo) **debajo de su campo**, con hueco reservado aunque no haya mensaje
  para que nada se descuadre. Separador fino entre puesto, ropa y notas.
- Debajo de los botones: «Al dar la ropa, su ficha queda con túnica M-23 y
  capirote L-41.» (solo lo que se va a apuntar; nada si no se apunta nada).
- Se mantiene el crecimiento con el alto de pantalla (`crece`) y que a
  1280×552 quepa sin scroll. En pantallas estrechas las columnas se apilan
  (container query que ya usa la ficha).
- El lateral del probador pasa de 300 a **380 px**.

## 4. El n.º con autocompletado (D1)

`CampoPrenda` pasa a ser un autocompletado (MUI `Autocomplete`, sin
`freeSolo`): no se puede dejar un número que no esté en el ropero.

- Se escribe y salen: «M» → solo las M; «M-2» o «M2» → M-2, M-20…M-29;
  «XL1» → XL-1, XL-10…; solo cifras («23») → el 23 de todas las tallas.
  Orden natural: talla y número (`M-2` antes que `M-10`).
- Cada opción: el número y su estado — «Libre», «Ya la tiene esta persona»,
  «Prestada · Nombre Apellidos», «Arreglando», «Va en la papeleta de …». Solo
  se pueden elegir las libres y las suyas; las demás, en gris.
- Flechas e Intro (`autoHighlight`), Tab elige la resaltada.
- Debajo del campo, el mensaje de la elegida, como hoy (verde si libre).
- Fuera de Túnicas desaparece «Darla de alta en el ropero»; en
  `FormularioCorreccion` el número ya asignado (`asignada`) sigue valiendo
  aunque no esté en el ropero.

Servidor, `MesaService.prendas`: normaliza «M2» → «M-2» (talla de letras con
o sin cifra delante, 3XL, y número), busca por cifras solas tras el guion,
ordena de forma natural y devuelve hasta 40.
