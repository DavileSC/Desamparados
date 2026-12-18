# Cuentas para la tesorera

Decidido el 18-12-2026. Maqueta elegida: la **A · El dinero a la vista** del
lienzo https://claude.ai/artifact/BqkwWWVwE61xj5JuRSdGjq (`Main.dc.html`), con
el título «Cuentas de <año>», y la ventana común «Apuntar un gasto y deshacer»
(`Apuntar.dc.html`). La maqueta es la referencia visual; se pinta con el tema y
los componentes del CMS (no con su letra ni sus colores escritos a mano).

Para una tesorera que empieza: el dinero está **parte en efectivo (caja) y
parte en el banco**; ve el total y el desglose, apunta gastos e ingresos, lleva
efectivo al banco o lo saca, y puede **deshacer el mismo día** lo que apuntó o
cobró. La partida doble, el plan de cuentas y el Modelo 182 quedan apartados
«Para el asesor».

## Caja o banco: de dónde sale

No hay campo nuevo en `Transaccion`: se usa `metodoPago`, igual que la partida
doble (`domain/partida-doble.ts`): `EFECTIVO` es caja; cualquier otro, también
`null`, es banco. Las dos cuentas tienen que dar lo mismo que 570 y 572.

- Saldo de caja = ingresos en efectivo − gastos en efectivo − efectivo llevado
  al banco (los `IngresoEfectivoTienda` de la tienda y los traspasos nuevos
  hacia el banco) + lo sacado del banco.
- Saldo de banco = el resto, con los traspasos al revés.
- Desde el principio de los tiempos, sin saldo de partida (aún no se sabe;
  cuando se sepa será otra tarea).
- Puede salir negativo (falta el saldo de partida): se enseña tal cual.

## Traspasos entre caja y banco

Modelo nuevo `TraspasoCajaBanco`: `fecha`, `importe` Decimal(10,2) > 0,
`sentido` (`A_BANCO` | `A_CAJA`), `nota?`, `apuntadoPor?`, `createdAt`.
Migración `20270120100000_traspasos_caja_banco`. Entran en la partida doble
como los de la tienda (570 → 572 o 572 → 570), en el diario y en el Excel. No
tocan `efectivoPorIngresar` de la tienda.

## La pantalla

Ruta `/cms/cuentas`, primera entrada del grupo «Cuentas» del menú, con el
nombre «Cuentas del año». Roles y módulo: los de Contabilidad (ADMIN,
TESORERIA, HERMANO_MAYOR, sección `contabilidad`, módulo `contabilidad`).
La entrada «Contabilidad» pasa a llamarse «Para el asesor» (misma página).

De arriba abajo, como la maqueta A:

1. Título «Cuentas de <año en curso>» y, a la derecha, el enlace «Para el
   asesor: partida doble, Modelo 182» a `/cms/contabilidad`.
2. Tres cifras: «Tenemos en total» (la destacada), «En la caja (efectivo)» y
   «En el banco», con sus líneas de ayuda de la maqueta.
3. Cuatro botones: «Apuntar un gasto», «Apuntar un ingreso» (principales),
   «Llevar efectivo al banco», «Sacar del banco».
4. «Últimos movimientos»: los 7 más recientes (apuntes y traspasos), con día
   («Hoy», «16 dic»), concepto, detalle (categoría, o el hermano y «cobrada en
   la mesa»), dónde (Caja, Banco, Caja → Banco, Banco → Caja), importe con
   signo y «Deshacer» solo donde se puede. «Ver todos» lleva a
   `/cms/contabilidad`.
5. «Quién debe»: cuántos hermanos y cuánto en total, los tres primeros (el que
   más debe primero) y «Ver los N» a la pestaña Impagos de Tesorería. Mismo
   criterio que Impagos (reemisiones incluidas).
6. «En lo que va de año»: ha entrado, ha salido y la diferencia, del año en
   curso, sin contar traspasos.

Estados: cargando (esqueleto con la forma de la página), error (qué ha fallado
y «Reintentar») y vacío (sin movimientos: «Aún no hay nada apuntado» y los
botones de apuntar). En el móvil las cifras se apilan y los botones bajan.

## Apuntar un gasto o un ingreso

Ventana como `Apuntar.dc.html`: ¿Cuánto? (grande), ¿En qué? (las categorías
activas de ese tipo en botones; si hay muchas, las demás en «Otro…»), ¿De
dónde sale el dinero? / ¿Dónde entra? (De la caja / Del banco, con lo que hay
en cada uno), ¿Qué día? (hoy por defecto), Nota (si quieres), y el botón que
repite la frase: «Apuntar 85,00 € de la caja». Caja guarda `EFECTIVO`; banco,
`TRANSFERENCIA`. Usa la API de apuntes que ya existe (`POST /transacciones`).

Al guardar, aviso abajo «Apuntado: Flores y exorno, 85,00 € de la caja.» con
«Deshacer».

«Llevar efectivo al banco» y «Sacar del banco»: ventana con ¿Cuánto?, ¿Qué
día? y Nota; enseña lo que hay en el sitio de donde sale. Mismo aviso.

## Deshacer el mismo día

Solo lo **apuntado hoy** (por `createdAt`, día de Madrid). Pasado el día no
sale el botón y la API responde 409.

- Apunte a mano: se borra (como el borrado que ya existe, con su foto en
  Auditoría).
- Cobro de un recibo en mano (el ingreso con `reciboId` de un cobro, no la
  devolución ni la comisión): pide confirmación («¿Deshacer este cobro?»,
  texto de la maqueta); se borra el apunte y el recibo vuelve a `PENDIENTE`
  sin fecha ni forma de pago, en una transacción; Auditoría guarda quién lo
  deshizo. No vale para cobros en línea, por remesa ni para un recibo que
  después se haya devuelto o tenga otros apuntes.
- Traspaso: se borra.
- Lotería, ventas de la tienda, pedidos, apadrinamientos y donativos en línea
  tienen su propio deshacer en su sección: aquí no sale botón.

## API

Todo bajo `/api/cuentas` (guarda y módulo de Contabilidad):

- `GET /resumen` → saldos (total, caja, banco), año en curso (entrado,
  salido), quién debe (hermanos, importe, los tres primeros) y los 7 últimos
  movimientos con `deshacer: 'apunte' | 'cobro' | 'traspaso' | null`.
- `POST /traspasos` y `DELETE /traspasos/:id` (solo el mismo día).
- `POST /apuntes/:id/deshacer` (apunte a mano o cobro de recibo, mismo día).
