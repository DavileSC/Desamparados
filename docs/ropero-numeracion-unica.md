# Ropero: numeración única, tres estados y alta de las prendas

Decidido por el usuario el 16-12-2026. En producción (comprobado ese día) no
hay ninguna prenda, ninguna papeleta con ropa ni ningún hermano con número de
túnica o de tocado, antiguo o nuevo; un solo hermano tiene «Talla de túnica»,
y el usuario acepta perderla.

## 1. Numeración

- Cada prenda se numera **talla, guion y número**, y cada talla empieza en el
  1: `M-23`. `Prenda.talla` lleva la talla (`M`).
- El hermano tiene **un solo** n.º de túnica y un solo n.º de capirote o
  faraona («tocado»). Nada de antigua y nueva ni de talla aparte.

## 2. Estados de la prenda

`DISPONIBLE`, `PRESTADA` y `ARREGLANDO` («Arreglando», lo que antes era
`TALLER`). Fuera `LAVADO` (el lavado se hace a montones y no se sigue) y
`BAJA` (una prenda retirada se borra a mano desde el ropero).

- Devolver una prenda la deja `DISPONIBLE`.
- Fuera «Ya lavada», «Todo el lavado, limpio» y `POST /api/ropero/prendas/lavadas`.

## 3. Esquema y migración `20270118100000_ropero_numeracion_unica`

- `EstadoPrenda`: ampliar el enum con `ARREGLANDO`, `UPDATE` `TALLER` →
  `ARREGLANDO` y `LAVADO` → `DISPONIBLE`, `DELETE` las `BAJA` y dejar el enum
  en los tres valores.
- `Hermano`: fuera `tunica`, `tallaAntigua`, `tunicaAntigua`, `tocadoAntiguo`
  y `tallaNueva`; `tunicaNueva` → `numeroTunica` y `tocadoNuevo` →
  `numeroTocado` (renombrar con `CHANGE COLUMN`, `VARCHAR(40)` nulo).

## 4. Mesa

- La propuesta usa los números de la ficha (`numeroTunica`, `numeroTocado`)
  como hoy los «nuevos»: solo sin papeleta anterior. Se quita la búsqueda del
  número antiguo cuando el nuevo no está en el ropero.
- Fuera la propuesta «por talla» según la altura al hombro
  (`tunicaParaSuTalla`, `porTalla`): leía tallas en centímetros («145-31») que
  ya no existen. `alturaHombro` se queda (es del trono).

## 5. Otros sitios de `Hermano.tunica` y de la ropa antigua

Ficha y edición del hermano, filtro del censo, panel de tallas (agrupa por la
talla del n.º de túnica, lo de antes del guion), auditoría (etiquetas y
supresión), importador del censo (las columnas de túnica y de capirote o
faraona van a `numeroTunica` y `numeroTocado`; la talla suelta se ignora),
`lib/ropaAntigua.ts`.

## 6. Alta de las prendas: `npm run ropero:alta`

Orden de herramientas sin datos del Grupo en git (cada instalación da los
suyos):

```
npm run ropero:alta -- tunica XS=21 S=56 M=95 L=41 XL=44 XXL=26 3XL=16 4XL=1 \
  faraona S=4 M=28 L=29 XL=7 capirote XS=13 S=6 M=34 L=79
```

Crea `TALLA-1` … `TALLA-n` de cada tipo como `DISPONIBLE`. Sin `--confirmar`
solo cuenta lo que haría (cuántas crearía y cuántas ya existen); con él, las
crea con `createMany` + `skipDuplicates`. Repetirla no duplica nada.

El lote del Grupo: túnicas 300, faraonas 68, capirotes 132.
