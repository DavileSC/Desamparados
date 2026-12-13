# Mesa de reparto: Apuntar → Tesorería → Túnicas

Pedido el 13-12-2026 por el usuario, que lo ha vivido en el reparto real.
Maquetas aprobadas el mismo día: https://claude.ai/artifact/V8YPMejnWh2dFxGYMfLuLh
(1 Apuntar a un hermano sin cuenta, 2 Apuntar a quien no es hermano,
3 Tesorería solo cobrar, 4 Túnicas como hoy).

## Cómo se reparten el día

1. **Apuntar** (dos personas): quien no es hermano o no pidió la papeleta por
   la web. Se le da de alta si hace falta y se le apunta a la salida. Ni puesto
   ni cobro.
2. **Tesorería**: solo cobra. Quien la pidió por la web empieza aquí.
3. **Túnicas**: puesto, túnica, capirote o faraona, talla y cíngulo. La ropa se
   busca en el momento, aquí.

## Decisiones del usuario (13-12-2026)

- Las dos personas de Apuntar tienen **cuentas que solo ven eso**: rol nuevo.
- A quien no tiene cuenta se le **manda la invitación** al área (la del primer
  acceso, 14 días), con una casilla marcada por defecto.
- El alta hecha en la mesa **queda en activo** (puede pagar y salir ese día);
  Secretaría la revisa después y le pone número.
- **Fuera la pestaña «Preparar ropa»**: no se prepara la ropa antes.
- Maquetas aprobadas tal cual.

## Qué cambia

### Rol nuevo `MESA_APUNTAR` (nombre visible «Mesa: apuntar»)

- `enum Role` + migración. Revisar cada lista de roles (21 ficheros del
  backend usan `Role.SECRETARIA`; en la web, `app/rolesCms.ts` y
  `app/cmsNavegacion.ts`): el rol nuevo solo entra donde se dice aquí.
- El CMS le enseña solo la Mesa de reparto, y en ella solo la pestaña
  Apuntar. Mismo inicio de sesión del CMS (con su 2FA) que el resto de cargos.
- Rutas que puede usar: buscar personas (`GET /admin/mesa/personas`), ficha
  (`GET /admin/mesa/personas/:id`), alta (`POST /admin/mesa/personas`, hoy
  solo Admin y Secretaría), inscribir (`POST /admin/mesa/inscribir`),
  corregir teléfono y correo (`PATCH /admin/mesa/personas/:id`), colas y
  eventos si la pestaña los usa. **Nada de** cobrar, perdonar, entregar,
  listado, papeletas, reactivar ni aprobar.
- Se crea desde donde se crean hoy las cuentas de cargo; una cuenta por
  persona.

### Pestaña Apuntar (nueva, color propio)

- Buscador del censo: no salen los ya apuntados ni los que tienen papeleta.
- Ficha corta: nombre, nacimiento, «Sin cuenta en la web» / «En activo»,
  teléfono y correo corregibles, casilla de invitación, «En 2026 salió de X»
  como dato. Botón «Apuntar y mandar a Tesorería».
- «No es hermano: dar de alta»: el `AltaEnMesa` de hoy más la casilla de
  invitación. Un botón da de alta, apunta y manda a Tesorería.
- Lista lateral «Apuntados aquí hoy».
- Inscribir **sin puesto**: `Solicitud.puesto` ya es opcional (etapa 2 de la
  Mesa de reparto); el esquema de `inscribir` tiene que admitirlo.
- Invitación: reutilizar `PrimerAccesoService.invitar` (cola, 14 días). Para el
  alta nueva, la cuenta debe nacer con el primer acceso pendiente en vez del
  «He olvidado mi contraseña» de hoy. Sin correo, la casilla no sale.
- El alta en la mesa sale en Solicitudes de Secretaría marcada «Alta en la
  mesa», ya en activo y sin número, para revisarla.

### Tesorería (sale de «Inscripción y Tesorería»)

- Solo cobra: sin puesto ni observaciones. Las líneas son las de hoy.
- **La línea de la cuota de salida no aparece si su precio es 0 €** (hoy sale
  vacía y bloquea el botón). Con donativo, revisar lo mismo: que vacío no
  bloquee.
- Cola «Por cobrar» con el origen: por la web, de Apuntar, alta nueva.
- Si llega alguien sin apuntar: aviso y «Apuntarlo aquí» (sin puesto), y se
  cobra. «Solo cobrar la cuota» (quien no sale) se queda.
- Botón «Cobrar X € en efectivo · pasa a Túnicas».

### Túnicas

- Igual que hoy. Comprobar que acepta bien la solicitud sin puesto (lo elige
  aquí; ya existe «Falta el puesto: elige uno de la lista»).

### Fuera

- Pestaña «Preparar ropa» (`PreparacionRopa.tsx`, `GET /admin/mesa/preparacion`
  y su servicio, si nada más lo usa). Atajos Alt+número reajustados.

## Pruebas

- Backend: rol nuevo rechazado en cobrar/entregar/listado; alta e inscripción
  sin puesto; invitación en cola; cuota de salida a 0 sin línea.
- Web: pestañas por rol; Apuntar; Tesorería sin cuota de salida a 0.
- En el navegador (local): los tres casos de punta a punta (web, hermano sin
  pedirla, no hermano) con una cuenta de prueba del rol nuevo.

## Antes del reparto (no es código)

- Crear los días de reparto y abrir el plazo en el servidor: sin un día por
  venir nadie puede pedir la papeleta por la web.
- Comprobar el precio de la cuota de salida y las cuotas por edad.
- Crear las dos cuentas «Mesa: apuntar».
