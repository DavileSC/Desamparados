-- La mesa de reparto se reparte en Apuntar, Tesorería y Túnicas: las dos
-- personas de Apuntar tienen un cargo propio (MESA_APUNTAR) que solo ve esa
-- pestaña, y el alta hecha en la mesa se marca para que Secretaría la revise.
-- El valor nuevo va en las tres columnas que usan el enum Role.
ALTER TABLE `User` MODIFY `role` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA', 'MESA_APUNTAR') NOT NULL DEFAULT 'USER';
ALTER TABLE `AvisoJunta` MODIFY `para` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA', 'MESA_APUNTAR') NULL;
ALTER TABLE `AvisoJunta` MODIFY `creadorRol` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA', 'MESA_APUNTAR') NOT NULL;

-- Cuándo se dio de alta en la mesa; null = revisada o no viene de la mesa.
ALTER TABLE `Hermano` ADD COLUMN `altaEnMesaEn` DATETIME(3) NULL;
CREATE INDEX `Hermano_altaEnMesaEn_idx` ON `Hermano`(`altaEnMesaEn`);
