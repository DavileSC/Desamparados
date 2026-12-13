# Mesa de reparto: «Inscripción» y el probador de Túnicas

Decidido por el usuario el 13-12-2026, sobre la mesa por puestos ya
desplegada (`docs/mesa-apuntar-tesoreria-tunicas.md`). Maquetas: lienzo
«Mesa de reparto · En el probador»,
https://claude.ai/artifact/LPQbJMFLHv5pH8VPfh3nt3 (1-3 el probador, 5-7
Inscripción; la nota de cada fila resume el funcionamiento).

## 1. Inscripción: Apuntar y Tesorería juntas

- Pestañas: **Inscripción · Túnicas · Listado · Devolución**.
- Una sola pantalla: se busca a la persona y, según lo que haga falta, se la
  apunta, se le cobra o las dos cosas en un paso, y pasa a Túnicas.
  - Ya apuntada (por la web o antes): solo cobrar. «Cobrar … · pasa a
    Túnicas» y «Perdonar la cuota»; las cuotas de su familia, sin marcar.
  - Hermano sin apuntar (con o sin cuenta): teléfono y correo corregibles,
    casilla de invitación al área (como el Apuntar de hoy), «Apuntar y
    cobrar … · pasa a Túnicas» y «Solo cobrar la cuota (no sale)».
  - No es hermano: el alta de hoy (adulto o menor) con lo que paga debajo,
    «Dar de alta, apuntar y cobrar».
- **Sin lateral** (ni «Por cobrar» ni «Apuntados aquí hoy»): se atiende de
  uno en uno.
- **Fuera el rol `MESA_APUNTAR`**: «no es viable». Inscripción la usa quien
  puede cobrar (los roles de la Tesorería de hoy). Quitarlo del enum lleva
  migración: antes, mirar en el servidor si hay cuentas con ese rol y a qué
  pasan.
- Se conserva lo decidido el 13-12 para Apuntar: DNI y correo corregibles,
  el correo cambia el de la cuenta si está sin estrenar, alta activa y sin
  número con «Alta en la mesa» para Secretaría, cuota de salida a 0 € saldada.

## 2. Túnicas: el probador

Se prueban varios a la vez y hoy solo hay una ficha (cambiar de persona
pierde lo no guardado).

- Panel derecho: **solo «En el probador»**, a lo largo de la columna, con
  **scroll dentro** (alto fijo; el título y «+ Añadir» siempre a la vista).
  Fuera la cola «Listos para la ropa».
- «+ Añadir» (o F2) abre el buscador; quien se elige entra en el probador
  sin cerrar a los demás.
- Cada persona guarda su borrador del formulario; punto naranja = sin
  guardar; la abierta, resaltada. Se recuerda en ese ordenador (sobrevive a
  recargar).
- «Dar la ropa» la saca del probador y abre la siguiente, con el aviso
  «Ropa dada a …».
- La × la quita (pregunta si tiene cambios sin guardar).
- Aviso si un n.º de túnica, capirote o faraona ya está puesto a otro del
  probador, con enlace para abrirlo. No bloquea.
- Solo en Túnicas.
