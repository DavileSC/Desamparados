-- «Hazte hermano» rehecho (03-12-2026):
--  * El documento de identidad puede ser DNI, NIE o pasaporte. El número sigue
--    en la columna `dni`; el tipo, en `tipoDocumento`. Las filas de antes solo
--    podían ser DNI o NIE (el validador no admitía otra cosa): NIE si empiezan
--    por X, Y o Z; DNI si no. Una ficha sin número (un niño) se queda sin tipo.
--  * `User.fechaNacimiento`: la de quien abre la cuenta, también el tutor que
--    no se hace hermano y no tiene ficha.
--  * `AltaRetenida.passwordsAdultos`: las contraseñas cifradas de los otros
--    adultos que pusieron su acceso, fuera del formulario guardado.

ALTER TABLE `AltaRetenida` ADD COLUMN `passwordsAdultos` JSON NULL;

ALTER TABLE `Hermano` ADD COLUMN `tipoDocumento` ENUM('DNI', 'NIE', 'PASAPORTE') NULL;

ALTER TABLE `User` ADD COLUMN `fechaNacimiento` DATETIME(3) NULL,
    ADD COLUMN `tipoDocumento` ENUM('DNI', 'NIE', 'PASAPORTE') NOT NULL DEFAULT 'DNI';

UPDATE `User` SET `tipoDocumento` = 'NIE' WHERE `dni` REGEXP '^[XYZxyz]';

UPDATE `Hermano` SET `tipoDocumento` = IF(`dni` REGEXP '^[XYZxyz]', 'NIE', 'DNI') WHERE `dni` IS NOT NULL;
