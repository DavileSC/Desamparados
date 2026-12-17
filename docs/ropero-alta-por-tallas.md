# Ropero: añadir prendas por tallas, siguiendo la numeración

Decidido por el usuario el 17-12-2026 (maqueta «B · Por tallas» del lienzo
https://claude.ai/artifact/KyPbg3QaBwmjLdD8AHUG2M, simplificada a su gusto).

## Qué hace

En Inventario → Ropero, junto a «Nueva prenda» (que sigue para dar de alta una
suelta), un botón **«Añadir varias»** abre una ventana:

- Arriba, el tipo: **Túnicas · Capirotes · Faraonas** (botones).
- **Una sola línea** al abrir: **Talla** (desplegable) · **Cuántas** · y a la
  derecha lo que se va a crear: «Hasta el 40 · se crean M-41 a M-70».
- **«+ Añadir otra talla»** añade otra línea igual; cada una con su × para
  quitarla (la primera no se quita). Una talla ya elegida no sale en las demás.
- Abajo, el total y el botón: «Añadir 30 túnicas». Sin cantidades, apagado.

## La numeración sigue desde el número más alto

Para cada tipo y talla, la siguiente es **el número más alto que exista + 1**
(no el recuento: si se borró la M-12 quedan 39, pero la más alta sigue siendo
la M-40 y contar crearía otra M-40). Sin ninguna de esa talla, empieza en el 1.
El número sale de `Prenda.numero` («M-40»: lo que va tras el último guion).
La ventana enseña «Hasta el 40» (o «Ninguna todavía»).

## Tallas del desplegable

Las de siempre (XS, S, M, L, XL, XXL, 3XL, 4XL) más cualquier otra que ya
exista en el ropero para ese tipo, en ese orden. Opción «Otra…» para escribir
una talla nueva (mayúsculas, solo letras y cifras, como valida `ropero-alta`).

## Servidor

- `GET /api/ropero/prendas/ultimas?tipo=TUNICA` → `[{ talla, ultimo, total }]`
  por talla de ese tipo. Mismos roles que crear una prenda (`ROLES_PATRIMONIO`).
- `POST /api/ropero/prendas/lote` `{ tipo, tallas: [{ talla, cantidad }] }`
  (cantidad 1–500 por talla, tallas sin repetir, como mucho 20 líneas). En una
  transacción calcula el más alto de cada talla y crea las siguientes como
  `DISPONIBLE` con su `talla`. Si otro puesto ha creado alguna a la vez, la
  restricción única `[tipo, numero]` salta: responde 409 «Alguien ha añadido
  prendas a la vez: vuelve a abrir la ventana» y no crea nada. Devuelve qué
  creó: `[{ talla, desde, hasta }]`. Se audita como el alta suelta.
- Reutilizar lo que se pueda de `domain/ropero-alta.ts` (validación de talla,
  tope); la orden `npm run ropero:alta` no cambia.

Al terminar, aviso: «Añadidas 30 túnicas: M-41 a M-70.» y el listado se
recarga.
