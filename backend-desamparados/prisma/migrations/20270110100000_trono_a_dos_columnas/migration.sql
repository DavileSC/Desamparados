-- El trono, a dos columnas (09-12-2026, elegido por el usuario en maqueta): sus
-- cuatro párrafos iban en la columna estrecha de 720 px, con unos 720 px de
-- alto entre el díptico y los datos. A dos columnas y ancho normal (1100 px),
-- algo más de la mitad, y se sigue leyendo entero.
--
-- El bloque se reconoce por su texto, con JSON_SEARCH (nota 9 de
-- docs/notas-del-proyecto.md), y solo se toca si sigue como en producción hoy:
-- estrecho y a una columna. Si ya se cambió en el CMS, se queda como esté.
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', '%Archicofradía de los Dolores de San Juan%', NULL, '$.bloques[*].html')), '.html', '')
  FROM `ContenidoPagina` WHERE `slug` = 'patrimonio');

UPDATE `ContenidoPagina`
SET `datos` = JSON_SET(JSON_REMOVE(`datos`, CONCAT(@ruta, '.presentacion.ancho')), CONCAT(@ruta, '.presentacion.columnas'), '2')
WHERE `slug` = 'patrimonio'
  AND @ruta IS NOT NULL
  AND JSON_UNQUOTE(JSON_EXTRACT(`datos`, CONCAT(@ruta, '.tipo'))) = 'texto'
  AND JSON_UNQUOTE(JSON_EXTRACT(`datos`, CONCAT(@ruta, '.presentacion.ancho'))) = 'estrecho'
  AND JSON_EXTRACT(`datos`, CONCAT(@ruta, '.presentacion.columnas')) IS NULL;
