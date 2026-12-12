-- El saludo de cada envío de un comunicado, calculado al enviar: con varias
-- fichas en una dirección (una familia) la cola ya no puede deducirlo del
-- nombre. Nulo en los envíos anteriores, que siguen saludando como antes.
ALTER TABLE `ComunicadoEnvio` ADD COLUMN `saludo` VARCHAR(255) NULL;
