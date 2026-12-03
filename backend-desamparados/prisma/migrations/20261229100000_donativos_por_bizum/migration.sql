-- Los donativos por Bizum (03-12-2026): la web ya no cobra nada y el Grupo
-- recibe donativos solo por Bizum. Tres sitios:
--   · Caridad: la puerta «Quiero ayudar» enseña el número y su botón lleva a un
--     bloque de donativo nuevo (ancla #donativo), antes de la cita del final.
--   · Sagrada Titular: un bloque de donativo abajo del todo.
--   · Portada: la tesela «Caridad» dice que se dona por Bizum; a dónde lleva
--     lo pone el código (AccesosRapidos.tsx).
-- El número va en los bloques y se cambia en el CMS. Cada UPDATE solo toca la
-- página si sigue como la dejó el contenido inicial y aún no tiene donativo:
-- en otra instalación, o si ya se ha retocado a mano, no hace nada.

UPDATE `ContenidoPagina`
SET `datos` = JSON_SET(`datos`,
  '$.bloques[1].puertas[1].texto', 'No hace falta ser hermano ni tener experiencia: basta con ganas y un par de horas cuando se pueda, o con un donativo por Bizum. Para echar una mano, escríbenos desde Contacto.',
  '$.bloques[1].puertas[1].datos[1]', JSON_EXTRACT('{"etiqueta":"Donativo","valor":"644900167","nota":"Por Bizum, con «Caridad» en el concepto","copiable":true}', '$'),
  '$.bloques[1].puertas[1].boton', 'Cómo donar por Bizum',
  '$.bloques[1].puertas[1].enlace', '/nuestros-fines/caridad#donativo')
WHERE `slug` = 'caridad'
  AND JSON_SEARCH(`datos`, 'one', 'donativo', NULL, '$.bloques[*].tipo') IS NULL
  AND JSON_VALUE(`datos`, '$.bloques[1].tipo') = 'puertas'
  AND JSON_VALUE(`datos`, '$.bloques[1].puertas[1].titulo') = 'Quiero ayudar'
  AND JSON_VALUE(`datos`, '$.bloques[1].puertas[1].datos[1].etiqueta') = 'Donativo'
  AND JSON_VALUE(`datos`, '$.bloques[1].puertas[1].datos[1].valor') = '';

UPDATE `ContenidoPagina`
SET `datos` = JSON_ARRAY_INSERT(`datos`, '$.bloques[3]', JSON_EXTRACT('{"tipo":"donativo","titulo":"Haz un donativo","presentacion":{"ancla":"donativo"},"texto":"Cualquier cantidad ayuda. Lo que llega con «Caridad» en el concepto se destina a las familias que atendemos.","importes":[5,10,20,50],"destinos":["Caridad"],"bizum":"644900167"}', '$'))
WHERE `slug` = 'caridad'
  AND JSON_SEARCH(`datos`, 'one', 'donativo', NULL, '$.bloques[*].tipo') IS NULL
  AND JSON_VALUE(`datos`, '$.bloques[1].puertas[1].enlace') = '/nuestros-fines/caridad#donativo'
  AND JSON_LENGTH(`datos`, '$.bloques') = 4
  AND JSON_VALUE(`datos`, '$.bloques[3].tipo') = 'cita';

UPDATE `ContenidoPagina`
SET `datos` = JSON_ARRAY_APPEND(`datos`, '$.bloques', JSON_EXTRACT('{"tipo":"donativo","titulo":"Colabora con un donativo","presentacion":{"ancla":"donativo"},"texto":"","importes":[5,10,20,50],"destinos":[],"bizum":"644900167"}', '$'))
WHERE `slug` = 'sagrada-titular'
  AND JSON_SEARCH(`datos`, 'one', 'donativo', NULL, '$.bloques[*].tipo') IS NULL
  AND JSON_VALUE(`datos`, '$.bloques[0].tipo') = 'texto';

UPDATE `ContenidoPagina`
SET `datos` = JSON_SET(`datos`, '$.accesos.teselas[1].descripcion', 'Haz tu donativo por Bizum')
WHERE `slug` = 'portada'
  AND JSON_VALUE(`datos`, '$.accesos.teselas[1].clave') = 'caridad'
  AND JSON_VALUE(`datos`, '$.accesos.teselas[1].descripcion') = 'Ayuda social y obra asistencial';
