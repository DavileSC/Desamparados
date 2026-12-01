-- Lo preparado para Instagram y X en la ficha de cada noticia, con su casilla.
-- Las de antes quedan sin marcar: lo que ya se mandó sigue en instagramId y xId.
ALTER TABLE `Noticia`
    ADD COLUMN `igActiva` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `igTexto` TEXT NULL,
    ADD COLUMN `igHashtags` JSON NULL,
    ADD COLUMN `igRecorte` VARCHAR(10) NULL,
    ADD COLUMN `igImagenUrl` VARCHAR(191) NULL,
    ADD COLUMN `xActiva` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `xTexto` TEXT NULL,
    ADD COLUMN `xHashtags` JSON NULL,
    ADD COLUMN `xConImagen` BOOLEAN NOT NULL DEFAULT true;
