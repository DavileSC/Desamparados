# Primer acceso: apuntar a la familia desde el asistente

Aprobado por el usuario el 13-12-2026. Maquetas:
https://claude.ai/artifact/PsxweNsRpZYuqzEbPbx6TX (1 con familia del censo,
2 sin nadie, 3 el formulario, 4 la vuelta con los apuntados).

## Qué se quiere

En el asistente (`desamparados-web/src/features/areaHermano/primerAcceso/`,
`RevisarFichaPage.tsx`), el paso «Tu familia» deja apuntar a menores y adultos
de la familia sin salir de él. Reutiliza el alta familiar
(`AltaFamiliarService.altaDesdeLaCuenta`, notas §19): lo apuntado va a
Solicitudes y Secretaría lo aprueba como cualquier alta.

Decisiones del usuario:

- **Se manda al guardar cada persona** («Apuntar a Pablo»), no al confirmar la
  ficha. Un error (DNI ya registrado, etc.) sale en el formulario y no bloquea
  la confirmación.
- **La cuota es la del titular, sin preguntar**: no hay paso de cuota. Si la
  quiere de otra forma, se cambia luego en «Mi perfil».
- Lo apuntado **no frena** «Confirmar mi ficha»: las fichas nuevas nacen
  `activo: false` y `confirmar` solo mira las activas. No cambiar eso.

## Contrato

`POST /api/hermanos/primer-acceso/familia`: multipart, el **mismo cuerpo y los
mismos documentos** que `POST /hermanos/mi-familia/alta` (`recibirAlta`,
`altaDesdeLaCuentaSchema`, `comprobarDocumentosDelAlta`), **sin `pago`**: si
llega, se ignora o se rechaza con 400 (esquema propio que lo omita). Misma
respuesta que la ruta de la cuenta. `conModulo('alta-web')`.

- Solo para una cuenta con `primerAccesoPendiente: true`; si ya confirmó, 409
  («Tu revisión ya está hecha: apunta a tu familia desde «Mi familia».»).
- Entra en `RUTAS_DE_LA_REVISION` sin tocarla, porque cuelga de
  `/primer-acceso/` (`middleware/session.ts`).
- La cuota la pone el servidor desde la ficha titular activa de la cuenta: si
  `formaPagoPref === 'DOMICILIACION'` con IBAN y las remesas encendidas, el
  pago es `DOMICILIACION` con ese IBAN; `titularidadCuenta === 'PROPIA'` pasa
  como `PROPIA` (el servicio ya lo traduce a `FAMILIAR_HERMANO`) y las demás,
  con su `titularCuenta`. Si no, `EFECTIVO`. Sin ficha titular, `EFECTIVO`.
  Hacerlo con un parámetro opcional del servicio o construyendo el `pago` en
  el controlador; no duplicar `altaDesdeLaCuenta`.
- Auditoría como el alta de la cuenta; si se distingue el origen, mejor.

Web, `lib/api/primerAcceso.ts`: `apuntarFamiliaEnElPrimerAcceso(...)`, misma
forma que `altaDesdeLaCuenta` de `lib/api/auth.ts` menos `pago`.

## El certificado de bautismo en la revisión

En «Tus datos» → «Hay algo que cambiar» sale `CertificadoDeBautismo`
(`perfil/apartados.tsx`), que llama a `GET` y `PUT
/hermanos/mis-perfiles/:id/certificado-bautismo`, fuera de
`RUTAS_DE_LA_REVISION`: 403 `PRIMER_ACCESO_PENDIENTE`. Añadir esas dos (y la
`foto` si algún apartado de la revisión la usa; comprobarlo) a la lista, con
prueba. El `PUT` ya pasa por `exigirFichaPropia`.

## La web

- El paso `familia` sale **siempre** que el módulo `alta-web` esté encendido;
  apagado, como hoy (solo con familia del censo).
- Con familia del censo (maqueta 1): las tarjetas de hoy y debajo
  «¿Falta alguien de tu familia?» con «Apuntar a un menor» / «Apuntar a un
  adulto» y la línea del adulto con cuenta propia e invitación.
- Sin nadie (maqueta 2): dos tarjetas-botón (menor / adulto) y «No, seguir».
- El formulario (maqueta 3) sustituye el contenido del paso, con el índice
  igual. Reutiliza `PantallaFamiliar` y `useEditorFamilia` /
  `menorParaLaApi` / `adultoParaLaApi` de `features/altas/public/` (los de
  `ApuntarFamiliaPage`), para una sola persona. Nota de la cuota del titular
  en vez de `PasoCuota`. «Apuntar a <nombre>» manda y vuelve al paso;
  «Cancelar» vuelve sin mandar. Errores de la API, en el formulario.
- Vuelta (maqueta 4): aviso «<Nombre>, apuntado. Secretaría ya tiene su
  solicitud.», las fichas del censo como antes y la lista «Apuntados ahora ·
  los revisa Secretaría» (nombre, parentesco, edad o la invitación al correo
  del adulto, «Pendiente de Secretaría»). Esa lista vive en el estado de la
  página. «¿Alguien más?» con los dos botones.
- El botón de seguir: «Están bien, seguir» si hay familia del censo (como
  hoy, espera a que estén listos); sin ella, «No, seguir» o «Seguir» si ya
  apuntó a alguien.
- Repaso final: los apuntados como líneas con «Lo revisa Secretaría».
- Textos: «Grupo Parroquial», nunca «Hermandad». Botones de 44 px como
  mínimo, sin desbordar a 390 px.
