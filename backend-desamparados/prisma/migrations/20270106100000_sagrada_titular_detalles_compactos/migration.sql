-- Sagrada titular, más baja (09-12-2026): los detalles pasan a bandas de unos
-- 270 px (`tamano: compacto`) para que quepan siete, se quita la cronología
-- «De Valencia a los Corazones», la galería (si la página la lleva) se pone en
-- mosaico y se añaden «El manto» y «El rosario» con las fotos del ajuar y el
-- texto vacío: lo escribe el Grupo en el CMS, aquí no se inventa ninguno.
--
-- Cada paso busca su bloque por tipo o por título con JSON_SEARCH y no por su
-- puesto ni con un LIKE sobre el texto del JSON (una fila que ha pasado por
-- JSON_SET queda con espacios y el LIKE no la encuentra: nota 9 de
-- docs/notas-del-proyecto.md). Si la página se ha rehecho y el bloque ya no
-- está, la ruta sale NULL y el paso no hace nada. Idempotente: repetirla no
-- cambia nada.

-- 1. Fuera la cronología, solo si es un bloque `cronologia` con ese título.
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'De Valencia a los Corazones', NULL, '$.bloques[*].titulo')), '.titulo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'sagrada-titular');

UPDATE `ContenidoPagina` SET `datos` = JSON_REMOVE(`datos`, @ruta)
WHERE `slug` = 'sagrada-titular'
  AND @ruta IS NOT NULL
  AND JSON_VALUE(`datos`, CONCAT(@ruta, '.tipo')) = 'cronologia';

-- 2. Los detalles, compactos. MERGE_PATCH conserva el ancla y lo que ya lleve
--    la presentación, y la crea si el bloque no tenía.
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'detalles', NULL, '$.bloques[*].tipo')), '.tipo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'sagrada-titular');

UPDATE `ContenidoPagina` SET `datos` = JSON_SET(`datos`, CONCAT(@ruta, '.presentacion'),
  JSON_MERGE_PATCH(COALESCE(JSON_QUERY(`datos`, CONCAT(@ruta, '.presentacion')), '{}'), '{"tamano":"compacto"}'))
WHERE `slug` = 'sagrada-titular'
  AND @ruta IS NOT NULL
  AND COALESCE(JSON_VALUE(`datos`, CONCAT(@ruta, '.presentacion.tamano')), '') <> 'compacto';

-- 3. La galería, en mosaico.
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'galeria', NULL, '$.bloques[*].tipo')), '.tipo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'sagrada-titular');

UPDATE `ContenidoPagina` SET `datos` = JSON_SET(`datos`, CONCAT(@ruta, '.presentacion'),
  JSON_MERGE_PATCH(COALESCE(JSON_QUERY(`datos`, CONCAT(@ruta, '.presentacion')), '{}'), '{"disposicion":"mosaico"}'))
WHERE `slug` = 'sagrada-titular'
  AND @ruta IS NOT NULL
  AND COALESCE(JSON_VALUE(`datos`, CONCAT(@ruta, '.presentacion.disposicion')), '') <> 'mosaico';

-- 4. «El manto» y «El rosario». La foto y su descripción se copian de la pieza
--    del mismo nombre del carrusel de la página del ajuar (la que se ve hoy
--    allí, sea la de partida o una subida desde el CMS). Sin esa pieza, o sin
--    foto o sin descripción (el esquema exige las dos), no se añade nada.
--    Van al final de los detalles y solo si caben (tope de 8).
SET @pieza = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'Manto', NULL, '$.bloques[*].piezas[*].titulo')), '.titulo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'ajuar');
SET @manto = (SELECT JSON_OBJECT('titulo', 'El manto', 'texto', '',
    'foto', JSON_OBJECT('url', JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.url')), 'alt', JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.alt'))))
  FROM `ContenidoPagina` WHERE `slug` = 'ajuar' AND @pieza IS NOT NULL
    AND COALESCE(JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.url')), '') <> ''
    AND COALESCE(JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.alt')), '') <> '');

SET @pieza = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'Rosario', NULL, '$.bloques[*].piezas[*].titulo')), '.titulo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'ajuar');
SET @rosario = (SELECT JSON_OBJECT('titulo', 'El rosario', 'texto', '',
    'foto', JSON_OBJECT('url', JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.url')), 'alt', JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.alt'))))
  FROM `ContenidoPagina` WHERE `slug` = 'ajuar' AND @pieza IS NOT NULL
    AND COALESCE(JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.url')), '') <> ''
    AND COALESCE(JSON_VALUE(`datos`, CONCAT(@pieza, '.foto.alt')), '') <> '');

SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'detalles', NULL, '$.bloques[*].tipo')), '.tipo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'sagrada-titular');

UPDATE `ContenidoPagina` SET `datos` = JSON_ARRAY_APPEND(`datos`, CONCAT(@ruta, '.detalles'), JSON_EXTRACT(@manto, '$'))
WHERE `slug` = 'sagrada-titular'
  AND @ruta IS NOT NULL AND @manto IS NOT NULL
  AND JSON_LENGTH(`datos`, CONCAT(@ruta, '.detalles')) < 8
  AND JSON_SEARCH(`datos`, 'one', 'El manto', NULL, CONCAT(@ruta, '.detalles[*].titulo')) IS NULL;

UPDATE `ContenidoPagina` SET `datos` = JSON_ARRAY_APPEND(`datos`, CONCAT(@ruta, '.detalles'), JSON_EXTRACT(@rosario, '$'))
WHERE `slug` = 'sagrada-titular'
  AND @ruta IS NOT NULL AND @rosario IS NOT NULL
  AND JSON_LENGTH(`datos`, CONCAT(@ruta, '.detalles')) < 8
  AND JSON_SEARCH(`datos`, 'one', 'El rosario', NULL, CONCAT(@ruta, '.detalles[*].titulo')) IS NULL;
