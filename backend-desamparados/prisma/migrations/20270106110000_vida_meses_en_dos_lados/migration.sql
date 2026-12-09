-- Vida, el año en dos lados (09-12-2026): vuelven los doce meses con sus
-- textos de antes (los de la migración `20261222120000_vida_calendario_de_pared`,
-- con las mismas fotos) en el bloque «Calendario de pared», con la disposición
-- «dosLados» (enero-junio a la izquierda, julio-diciembre a la derecha), y se
-- quita el bloque de ocho tarjetas que ocupaba su sitio.
--
-- Solo si la página `vida` no tiene ya un calendario de pared y tiene
-- exactamente UN bloque `tarjetas` con ocho elementos: si alguien ha rehecho la
-- página en el CMS, o las tarjetas son otras, no se toca (y correrla otra vez
-- tampoco hace nada, porque ya hay calendario). Los bloques se buscan por su
-- `tipo` con JSON_SEARCH, no como texto con su formato (nota 9).
--
-- El calendario hereda el fondo del bloque que sustituye, para no partir la
-- franja de la página; uno de foto se queda en «ninguno», porque necesita su
-- foto de fondo y no hay de dónde sacarla. Los meses van con las fotos que
-- traía la migración vieja y, los que no traían, sin foto: las ponen ellos
-- desde el CMS.

UPDATE `ContenidoPagina` c
JOIN (
  SELECT `slug`,
         CONCAT('$.bloques[', SUBSTRING_INDEX(SUBSTRING_INDEX(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'tarjetas', NULL, '$.bloques[*].tipo')), ']', 1), '[', -1), ']') AS `ruta`
  FROM `ContenidoPagina`
  WHERE `slug` = 'vida'
    AND JSON_SEARCH(`datos`, 'one', 'calendarioDePared', NULL, '$.bloques[*].tipo') IS NULL
    AND JSON_TYPE(JSON_SEARCH(`datos`, 'all', 'tarjetas', NULL, '$.bloques[*].tipo')) = 'STRING'
) d ON d.`slug` = c.`slug`
SET c.`datos` = JSON_REPLACE(
  c.`datos`,
  d.`ruta`,
  JSON_EXTRACT(
    CONCAT('{"tipo":"calendarioDePared","titulo":"Un año en el Grupo","presentacion":{"fondo":"',
      CASE WHEN JSON_VALUE(c.`datos`, CONCAT(d.`ruta`, '.presentacion.fondo')) IN ('vino', 'oscuro', 'granate')
           THEN JSON_VALUE(c.`datos`, CONCAT(d.`ruta`, '.presentacion.fondo')) ELSE 'ninguno' END,
      '","disposicion":"dosLados"},"meses":[{"titulo":"","texto":"Misa de hermandad","foto":"","fotoAlt":"","tono":"normal"},{"titulo":"Cuaresma","texto":"Montaje y ensayos","foto":"/images/cabeceras/hombres-de-trono-1000.webp","fotoAlt":"Hombres de trono bajo los varales","tono":"normal"},{"titulo":"Sábado de Pasión","texto":"La Virgen sale por el barrio","foto":"/images/cabeceras/trono-en-la-calle-1000.webp","fotoAlt":"El trono de la Virgen por las calles del barrio","tono":"destacado"},{"titulo":"","texto":"Semana Santa en Málaga","foto":"","fotoAlt":"","tono":"normal"},{"titulo":"Cruz de mayo","texto":"Convivencia","foto":"","fotoAlt":"","tono":"crema"},{"titulo":"","texto":"Misa de hermandad","foto":"","fotoAlt":"","tono":"normal"},{"titulo":"","texto":"Verano","foto":"","fotoAlt":"","tono":"normal"},{"titulo":"","texto":"Verano","foto":"","fotoAlt":"","tono":"normal"},{"titulo":"","texto":"Vuelta al curso","foto":"","fotoAlt":"","tono":"normal"},{"titulo":"Rosario","texto":"Por el barrio, al caer la tarde","foto":"/images/cabeceras/virgen-de-noche-1000.webp","fotoAlt":"La Virgen de los Desamparados de noche, en el Rosario","tono":"normal"},{"titulo":"Triduo y besamanos","texto":"La fiesta de la Virgen","foto":"/images/cabeceras/virgen-en-su-altar-1000.webp","fotoAlt":"La Virgen en su altar de cultos, entre candeleros","tono":"destacado"},{"titulo":"","texto":"Adviento","foto":"","fotoAlt":"","tono":"normal"}]}'),
    '$'))
WHERE JSON_LENGTH(c.`datos`, CONCAT(d.`ruta`, '.tarjetas')) = 8;
