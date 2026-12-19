# Pagos en la mesa, cita del reparto y Contacto del área

Pedido y decidido por el usuario el 19-12-2026 (PC A). Tres tareas, **en este
orden y cada una en su sesión**. Maquetas:

- Mesa: https://claude.ai/artifact/LPQbJMFLHv5pH8VPfh3nt3, fila «Pagos» (8-10).
- Contacto: https://claude.ai/artifact/DRw73aEZvp6yQTVpfxqARs.

## 1. «Pagos» en la mesa de reparto (antes «Inscripción»)

Hay quien viene solo a pagar su cuota de hermano y no sale. Hoy, a quien ya
está apuntado solo se le puede «Cobrar · pasa a Túnicas».

- La zona se llama **Pagos** (`zonas.ts`, la etiqueta; el valor `inscripcion`
  puede quedarse: está en la URL y en lo guardado de cada ordenador). Cambiar
  también los textos visibles que dicen «Inscripción» («Búscalo en
  Inscripción», «En Inscripción» del lateral…).
- **Ya apuntado** (maqueta 8): dos botones, «Cobrar X € y listo» (secundario)
  y «Cobrar X € · pasa a Túnicas» (principal). «Y listo» cobra, cierra la
  ficha y vuelve al buscador, sin entrar en el probador.
- **No apuntado** (maqueta 9): la línea de la salida («Apuntarlo: cuota de
  salida · …») sale **desmarcada**. Sin marcar, solo «Cobrar X € y listo»
  (no apunta). Marcada: «Apuntar y cobrar X € y listo» y «… · pasa a
  Túnicas»; los datos de contacto y documento, como hoy, solo si se apunta.
  Sustituye a «Solo cobrar la cuota (no sale)».
- **Aviso** (maqueta 10): dice qué se cobró y siempre si pasa o **no pasa a
  Túnicas**.
- Se mantienen «Perdonar la cuota», «Cancelar la inscripción», la regla del
  14-12 (con todo desmarcado y pudiendo recoger, pasa sin cobrar) y la cuota
  del año sin recibo (`cuotaDelAnio`).
- Probablemente solo web (`ZonaInscripcion.tsx`, `MesaProcesionPage.tsx`):
  comprobar si `soloCuotas()` ya cobra la cuota del año sin recibo o hace
  falta tocar la API.

## 2. Cita del reparto en el área

- **Cambiar de día** también con la cita `RESERVADA` (hoy solo con
  `NO_PRESENTADO`). La API ya lo admite (`PATCH /procesion/avisar/:id`).
- **Cancelar** = dejar de salir ese año (lo de ahora, `anularCita`), solo sin
  pagar. **Pagada:** sin botón, con la línea «Para anularla y que te devuelvan
  el dinero, escribe a Tesorería».
- **Sin cita** (apuntado en la mesa): nada nuevo.
- En **Procesión** y en **Avisos** (el aviso de la cita, con las dos acciones).
- Por decidir con el usuario: la cuota del año sin recibo no sale en el área
  («Lista para recoger» aunque la mesa le cobrará). A: una línea «Cuota de
  hermano 2027: 25 €, se paga en la mesa» (recomendada); B: estado «Falta la
  cuota».

## 3. Contacto del área en una ventana

- «Contacto» del menú del área deja de ser `mailto:` y abre una ventana con
  **solo Asunto y Mensaje** (Para y De no se ven); a pantalla completa en el
  móvil; al enviar, «Mensaje enviado… te contestará a tu correo».
- API nueva solo con sesión: destino `secretaria.email` de los datos del
  Grupo; Reply-To, el correo de la **cuenta** (nunca uno que mande la web);
  mismos topes que `contactoSchema` (asunto ≤160, mensaje 10-5000); limitador
  propio. Reutilizar `EmailService.enviarContacto` si encaja.
