-- Encuadre de las fotos de la cabecera por pantalla: PC, tableta y móvil, cada
-- uno con su punto (x, y). Hasta ahora había un solo número, el horizontal que
-- compartían el móvil y la tableta, y el PC iba siempre centrado. Ese número
-- pasa a la tableta y al móvil (con el centro en vertical, que es como se
-- veía), para que al desplegar no se mueva ninguna foto.
ALTER TABLE `ImagenPortada`
    ADD COLUMN `encuadrePcX` INTEGER NULL,
    ADD COLUMN `encuadrePcY` INTEGER NULL,
    ADD COLUMN `encuadreTabletaX` INTEGER NULL,
    ADD COLUMN `encuadreTabletaY` INTEGER NULL,
    ADD COLUMN `encuadreMovilX` INTEGER NULL,
    ADD COLUMN `encuadreMovilY` INTEGER NULL;

UPDATE `ImagenPortada`
SET `encuadreTabletaX` = `encuadre`, `encuadreTabletaY` = 50,
    `encuadreMovilX` = `encuadre`, `encuadreMovilY` = 50
WHERE `encuadre` IS NOT NULL;

ALTER TABLE `ImagenPortada` DROP COLUMN `encuadre`;
