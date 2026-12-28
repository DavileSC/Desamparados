-- Solicitudes apartadas en «Finalizar en Secretaría»: la persona tiene que pasar
-- a terminar el alta. Es la fecha en que se apartó; nula, está por atender.
ALTER TABLE `User` ADD COLUMN `finalizaEnSecretariaDesde` DATETIME(3) NULL;
