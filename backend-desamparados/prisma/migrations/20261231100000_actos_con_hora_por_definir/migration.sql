-- Actos con la hora por definir (06-12-2026): el calendario de cultos llega
-- con los días y sin horas. Uno así se guarda a las 00:00 de Madrid de su
-- día, y la marca dice que esa no es su hora: una Misa del Gallo a las 00:00
-- sí la tiene. Los que ya hay tienen todos hora.

ALTER TABLE `Evento` ADD COLUMN `horaPorDefinir` BOOLEAN NOT NULL DEFAULT false;
