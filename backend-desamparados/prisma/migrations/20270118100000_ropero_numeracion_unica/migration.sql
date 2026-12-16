-- Ropero con numeración única «talla-número» y tres estados de prenda.
-- Se amplía el enum antes de mover filas: MariaDB no deja UPDATE a un valor
-- que aún no existe.
ALTER TABLE `Prenda` MODIFY `estado` ENUM('DISPONIBLE', 'PRESTADA', 'LAVADO', 'TALLER', 'BAJA', 'ARREGLANDO') NOT NULL DEFAULT 'DISPONIBLE';

UPDATE `Prenda` SET `estado` = 'ARREGLANDO' WHERE `estado` = 'TALLER';
UPDATE `Prenda` SET `estado` = 'DISPONIBLE' WHERE `estado` = 'LAVADO';
DELETE FROM `Prenda` WHERE `estado` = 'BAJA';

ALTER TABLE `Prenda` MODIFY `estado` ENUM('DISPONIBLE', 'PRESTADA', 'ARREGLANDO') NOT NULL DEFAULT 'DISPONIBLE';

-- Hermano: fuera la talla genérica y la ropa antigua; la «nueva» pasa a ser
-- la única (CHANGE COLUMN conserva los datos).
ALTER TABLE `Hermano`
    DROP COLUMN `tunica`,
    DROP COLUMN `tallaAntigua`,
    DROP COLUMN `tunicaAntigua`,
    DROP COLUMN `tocadoAntiguo`,
    DROP COLUMN `tallaNueva`,
    CHANGE COLUMN `tunicaNueva` `numeroTunica` VARCHAR(40) NULL,
    CHANGE COLUMN `tocadoNuevo` `numeroTocado` VARCHAR(40) NULL;
