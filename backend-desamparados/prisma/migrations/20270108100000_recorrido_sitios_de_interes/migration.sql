-- Recorrido, sitios de interés (09-12-2026): de uno (la peña de C. Río
-- Duratón) a los cuatro que pasó el usuario, en el orden del recorrido:
-- el acto en la Parroquia Sagrada Familia, C. Alozaina, la peña y C. Río Mao.
-- Pulsar un sitio ya lleva el mapa hasta él; faltaban los sitios.
--
-- Dónde cae cada uno (`enRuta`, fracción de la línea de producción):
-- - La parroquia está en C. Corregidor Pedro Zapata, 16 (OpenStreetMap); su
--   punto más cercano de la línea, a 29 m, cae en 0,2576.
-- - C. Alozaina se pisa dos veces; la del usuario va antes de la peña, así que
--   es el primer paso (0,4479-0,5925): su mitad, 0,52.
-- - C. Río Mao va de 0,8969 a 0,9269: su mitad, 0,912.
-- La hora se deja vacía: la web la calcula desde la posición.
--
-- Solo si el itinerario sigue con su único sitio de partida: si alguien ya
-- los ha puesto en el CMS, no se toca. El bloque se busca por su tipo con
-- JSON_SEARCH, no como texto (nota 9 de docs/notas-del-proyecto.md).
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'itinerario', NULL, '$.bloques[*].tipo')), '.tipo', '')
  FROM `ContenidoPagina` WHERE `slug` = 'recorrido');

UPDATE `ContenidoPagina`
SET `datos` = JSON_SET(`datos`, CONCAT(@ruta, '.paradas'), JSON_ARRAY(
  JSON_OBJECT('hora', '', 'lugar', 'Parroquia Sagrada Familia', 'enRuta', 0.2576, 'nota', 'Acto'),
  JSON_OBJECT('hora', '', 'lugar', 'Calle Alozaina', 'enRuta', 0.52),
  JSON_EXTRACT(`datos`, CONCAT(@ruta, '.paradas[0]')),
  JSON_OBJECT('hora', '', 'lugar', 'Calle Río Mao', 'enRuta', 0.912)
))
WHERE `slug` = 'recorrido'
  AND @ruta IS NOT NULL
  AND JSON_LENGTH(`datos`, CONCAT(@ruta, '.paradas')) = 1
  AND JSON_VALUE(`datos`, CONCAT(@ruta, '.paradas[0].lugar')) = 'Peña de C. Río Duratón';
