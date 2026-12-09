-- «Un año en el Grupo», un mes cada vez y a toda la pantalla (09-12-2026,
-- elegida por el usuario en maqueta): el bloque `calendarioDePared` de la
-- página `vida` pasa de `disposicion: dosLados` a `disposicion: unMes`.
--
-- El bloque se localiza por su tipo con JSON_SEARCH y se lee con JSON_VALUE,
-- nunca con un LIKE sobre el JSON (nota 9 de docs/notas-del-proyecto.md). Solo
-- se toca si sigue en `dosLados`, como lo dejó la migración
-- `20270107100000_vida_meses_en_dos_lados`, o si no tiene valor: si el Grupo ya
-- lo cambió en el CMS (a `pared`, por ejemplo), se queda como esté. Repetirla
-- no cambia nada.
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'calendarioDePared', NULL, '$.bloques[*].tipo')), '.tipo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'vida');

UPDATE `ContenidoPagina` SET `datos` = JSON_SET(`datos`, CONCAT(@ruta, '.presentacion.disposicion'), 'unMes')
WHERE `slug` = 'vida'
  AND @ruta IS NOT NULL
  AND JSON_VALUE(`datos`, CONCAT(@ruta, '.tipo')) = 'calendarioDePared'
  AND (JSON_VALUE(`datos`, CONCAT(@ruta, '.presentacion.disposicion')) IS NULL
    OR JSON_VALUE(`datos`, CONCAT(@ruta, '.presentacion.disposicion')) = 'dosLados');
