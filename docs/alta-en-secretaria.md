# Alta desde el CMS y «Dar de baja» a la vista

Pedido y decidido el 08-12-2026, con «adelante» ese día. Maquetas vistas:
https://claude.ai/artifact/8C7QNWiN85RX3bQsnfk5Uk (1 alta de un adulto, 5 solo
menores con su tutor, 2 alta hecha, 3 ficha con «Dar de baja», 4 móvil).

## Qué se quiere

Secretaría da de alta en CMS → Hermanos a quien se presenta en persona. La
ficha nace **activa**, sin pasar por Solicitudes, y sin número si el número
está oculto (como el alta en mesa). Dos casos:

- **Un adulto** que se hace hermano, y si quiere los menores a su cargo.
- **Solo menores**, con el adulto que los trae (padre, madre, abuelo, tío,
  padrino: vocabulario neutro, memoria `tutor-no-siempre-es-el-padre`):
  - ya en el censo (se busca por nombre o DNI): los menores entran en su
    familia y **se le avisa por correo** de que tiene menores nuevos
    (decisión del 08-12). No es invitación: ya tiene cuenta;
  - no es hermano: se le abre cuenta (nombre, apellidos, documento,
    teléfono, correo) sin ficha, para llevar a sus menores.

Cuenta nueva (adulto con correo o tutor nuevo): contraseña que nadie sabe,
`primerAccesoPendiente: true`, y **la invitación del primer acceso sale sola**
al dar el alta (decisión del 08-12), con `PrimerAccesoService.invitar([id])`.
Si el área de hermanos está apagada, el alta se hace igual y la respuesta lo
dice (se invita luego desde «Primer acceso»). Adulto **sin correo**: solo la
ficha, colgada de la cuenta de custodia (`cuentaDeCustodia`, como la
importación); si luego quiere entrar, «Ya soy hermano».

Menores: nombre, apellidos, nacimiento, sexo opcional, parentesco
(HIJO, SOBRINO, NIETO, AHIJADO, OTRO); documento obligatorio desde los 14.
Parentesco distinto de hijo: aviso en amarillo de que hace falta la
autorización firmada de los padres (no bloquea). Tope de menores: el mismo
que el alta pública.

Adulto: los campos del titular del formulario público (nombre, apellidos,
documento, nacimiento, sexo, estado civil, teléfono, correo opcional,
dirección, población, código postal, provincia), bautismo opcional y cuota
(efectivo o domiciliada, con IBAN, como el formulario público).
`autorizaImagen` y boletín, en no: los cambia él en su área.

**Ojo con un texto de la maqueta:** dice que al entrar «acepta la privacidad
y las fotos», pero el primer acceso de hoy no pide aceptar nada (solo enseña
«Publicar fotos: Sí/No»). Decirle al usuario y ajustar el texto, o preguntarle
si quiere que el primer acceso lo pida.

## Contrato (propuesta, revisar al empezar)

`POST /api/hermanos/admin/alta`, `ROLES_CENSO` (Administración, Secretaría,
Hermano Mayor). Esquema arktype nuevo; cuerpo con **uno** de los dos:

- `adulto: { …titular…, menores?: Menor[] }`
- `tutor: { hermanoId } | { nuevo: { nombre, primerApellido, segundoApellido?, tipoDocumento?, dni, telefono, email } }` y `menores: Menor[]` (al menos uno)

Errores 409 sin crear nada: DNI ya en una ficha; correo o DNI ya con cuenta
(«búscalo en el censo»); tutor de baja o cuenta de custodia (como
`MesaService.darDeAlta`, que es la base a reutilizar: sacar lo común en vez
de copiarlo). Respuesta: `{ hermanoIds, titularId?, correo: 'invitacion' | 'aviso-al-tutor' | 'sin-correo' | 'area-apagada' }`.
Todo en una transacción; correos después. Auditoría con acción nueva.

Web: `lib/api/hermanos.ts`; página `/cms/hermanos/alta` (maquetas 1, 5 y 4);
botón «+ Dar de alta» junto a Importar y Exportar en el censo; al guardar,
vuelve al censo con la ficha abierta y el aviso verde (maqueta 2).

## «Dar de baja» a la vista

«Dar de baja» (y «Reactivar» si está de baja) pasa de `HermanoEditPage.tsx`
(~421-427, diálogo ~499-547) a la cabecera de `FichaCenso.tsx` (~155),
junto a «Editar ficha». Mismo diálogo y mismo endpoint; se saca a un
componente y se quita de la página de edición. En el móvil, los dos botones
bajo el nombre, a todo el ancho.

## Pruebas

Backend: adulto con y sin correo, solo menores con tutor del censo y nuevo,
los 409, menor de 14+ sin documento, número oculto y visible, invitación
encolada. Web: la página (los dos casos, aviso de parentesco) y la cabecera
de la ficha.

## Después: el primer acceso pide privacidad y fotos

Decidido por el usuario el 08-12 (noche): el primer acceso pedirá aceptar la
privacidad y decir sí o no a publicar sus fotos (y las de los menores a su
cargo). Hoy solo enseña «Publicar fotos: Sí/No» sin dejar cambiarlo. Modelo:
`CompletarAltaPage` y `alta-familiar.schema.ts` (`aceptarPolitica: 'true'`,
`autorizaImagen?`). **A todos** los que hacen el primer acceso (también
el censo importado), con «adelante» del 08-12, para una sesión nueva.

Plan aprobado:

- Casilla obligatoria «He leído y acepto la política de privacidad» (con
  enlace) y «¿Podemos publicar fotos en las que aparezcas?» Sí/No sin nada
  marcado; con menores a su cargo, la misma pregunta por ellos.
- La API exige `aceptarPolitica: 'true'` en `confirmar` y guarda
  `autorizaImagen` en su ficha titular (si la tiene) y en las de los menores;
  la aceptación queda en la auditoría de la confirmación. Sin migración.
- Mismos textos y validación que «Completar alta». Pruebas en los dos lados
  (sin aceptar, 400; las fotos se guardan; tutor sin ficha propia).
