# Hermanos en el CMS: rediseño

Pedido el 30-12-2026 (PC A). **«Adelante» dado para las dos partes.** Maqueta
elegida, la **A, ficha en pestañas** (y la de móvil):
https://claude.ai/artifact/RrcWkP6ydGTriwP3te3CnY

## Qué fallaba (leído en el código, sin reproducir en el navegador)

- `ScrollRestoration` (`routes/index.tsx`) sube la página arriba en cada
  `?ficha=`: los enlaces de `ListaCenso` y los de familia de `FichaCenso` no
  llevan `preventScrollReset`, ni `cerrarFicha` en `HermanosAdminPage`.
- La ficha es `sticky`: si es más alta que la ventana, su final no se ve hasta
  acabar la lista.
- `FichaCenso` solo enseña foto y partida si existen, y no dice si faltan.
  `HermanoEditPage` no las enseña nunca. La API ya las manda
  (`HERMANO_SAFE_SELECT`). Si el fichero no está en disco, sale una imagen rota.

## Parte 1: la web

1. Lista y ficha con scroll propio en escritorio, y sin saltar arriba al abrir
   una ficha. En ventanas bajas, el scroll normal de la página: mirar
   `useAltoHastaAbajo` de `CalendarioAgenda.tsx`, que ya resuelve eso.
   En el móvil, al volver a la lista se conserva el sitio.
2. Cabecera de la ficha siempre a la vista: foto grande que se amplía al
   pulsarla, o «Sin foto»; y «Partida de bautismo subida · Ver» o «Falta la
   partida de bautismo». Si la foto no carga, el hueco, no la imagen rota.
3. Pestañas Personales, Contacto, Familia, y Procesión y recibos, con teclado.
   En el móvil, desplegables. Sin perder ningún dato ni aviso de los de ahora
   (correo que rebota, baja y reactivación, papeleta y ropero solo con el
   módulo de procesión).
4. Barra: «Dar de alta» a la vista; Excel, asignar números y número visible, en
   «Más acciones». Filtros y listas guardadas en una fila.
5. «Editar ficha»: arriba, la foto y el estado de la partida.

Solicitudes, Impagos y Difuntos no cambian por dentro.

## Parte 2: Secretaría sube la foto y la partida

- Dos rutas `PUT /api/hermanos/admin/:id/foto` y `…/certificado-bautismo`, con
  `checkRole(rolesGestionCenso, { secciones: ['hermanos'] })` y `validateId`
  **antes** de recibir el fichero, y `recibirDocumentoPropio` (mismas
  comprobaciones que el alta).
- Comprobar que la ficha existe antes de recibirlo. Si no llega a guardarse, se
  borra el fichero nuevo; al cambiarlo, el anterior
  (como `MisFichasService.ponerDocumento`).
- Auditoría de quién lo subió, sin guardar el nombre del fichero ni el dato.
- Sin migración. La web reutiliza las reglas de `DOCUMENTOS_ALTA` y
  `reducirFoto`, como `DocumentosDeLaFicha.tsx`.

## Comprobar

Pruebas: `FichaCenso`, `HermanosAdminPage` y `HermanoEditPage` en la web;
`documentos-privados` y `mis-documentos` en el backend, y las nuevas de permisos
(un cargo sin censo, 403). En el navegador: claro, oscuro, 390 px, ventana baja
(1280×552) y teclado. Los servidores los arranca el usuario.

## Estado (30-12-2026)

**Las dos partes, escritas, con sus pruebas en verde y vistas en el navegador**
(claro, oscuro, 390 px, 1280x551, 1440x900 y teclado). Desplegado el
30-12-2026 (39a372a5); visto en la web real por el usuario.

- Piezas: `FichaCenso`, `ListaCenso`, `DocumentosDelCenso` (foto y partida, también
  en `HermanoEditPage`), `MasAcciones`, `hooks/useAltoHastaAbajo` (compartido con la
  Agenda) y `Paginador compacto`. En la API, `CensoService.ponerDocumento` y la
  acción `HERMANO_DOCUMENTO`.
- En ventana baja manda el scroll de la página y la ficha queda pegada arriba,
  con tope de alto y scroll propio.
- El filtro «Número» pasó a «Más filtros». La pestaña elegida se conserva al
  pasar de un hermano a otro.
- En las pruebas no hay `matchMedia`: salen como móvil; `simularAncho()`
  (`src/test/pantalla.ts`) las pone en escritorio.
