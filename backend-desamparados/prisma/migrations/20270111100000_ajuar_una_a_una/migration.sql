-- El ajuar de Sagrada titular, una pieza a la vez y con el texto sobre la foto
-- (09-12-2026, elegida por el usuario en maqueta): el bloque `detalles` con
-- ancla `ajuar` pasa de `tamano: compacto` a `tamano: unaAUna`.
--
-- El bloque se reconoce por su ancla con JSON_SEARCH y se lee con JSON_VALUE,
-- nunca con un LIKE sobre el JSON (nota 9 de docs/notas-del-proyecto.md). Solo
-- se toca si sigue en `compacto`, como lo dejó la migración
-- `20270106100000_sagrada_titular_detalles_compactos`: si el Grupo ya lo cambió
-- en el CMS, se queda como esté. Repetirla no cambia nada.
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'ajuar', NULL, '$.bloques[*].presentacion.ancla')), '.presentacion.ancla', '')
  FROM `ContenidoPagina` WHERE `slug` = 'sagrada-titular');

UPDATE `ContenidoPagina` SET `datos` = JSON_SET(`datos`, CONCAT(@ruta, '.presentacion.tamano'), 'unaAUna')
WHERE `slug` = 'sagrada-titular'
  AND @ruta IS NOT NULL
  AND JSON_VALUE(`datos`, CONCAT(@ruta, '.tipo')) = 'detalles'
  AND JSON_VALUE(`datos`, CONCAT(@ruta, '.presentacion.tamano')) = 'compacto';
