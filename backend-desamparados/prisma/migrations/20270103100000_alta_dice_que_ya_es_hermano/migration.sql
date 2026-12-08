-- «Ya soy hermano» en el alta de la web: quien se registra dice que ya figura
-- en el censo. Solo lo ve Secretaría en Solicitudes, para cotejarlo.
ALTER TABLE `User` ADD COLUMN `diceQueYaEsHermano` BOOLEAN NOT NULL DEFAULT false;
