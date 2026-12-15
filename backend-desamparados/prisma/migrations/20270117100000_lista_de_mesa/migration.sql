-- Las listas compartidas de la mesa de reparto: «En Inscripción» y «En el
-- probador» de Túnicas dejan de vivir en cada aparato (localStorage) y se
-- guardan aquí, para que las vean todos los puestos. Cada persona lleva quién
-- la atiende (SetNull: si se borra la cuenta, sigue en la lista). Se borran en
-- cascada con la salida y con el hermano. Solo CREATE: no toca datos.

-- CreateTable
CREATE TABLE `PersonaEnMesa` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `salidaId` INTEGER NOT NULL,
    `zona` ENUM('INSCRIPCION', 'TUNICAS') NOT NULL,
    `hermanoId` INTEGER NOT NULL,
    `atiendeId` INTEGER NULL,
    `desde` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PersonaEnMesa_hermanoId_idx`(`hermanoId`),
    INDEX `PersonaEnMesa_atiendeId_idx`(`atiendeId`),
    UNIQUE INDEX `PersonaEnMesa_salidaId_zona_hermanoId_key`(`salidaId`, `zona`, `hermanoId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `PersonaEnMesa` ADD CONSTRAINT `PersonaEnMesa_salidaId_fkey` FOREIGN KEY (`salidaId`) REFERENCES `Salida`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PersonaEnMesa` ADD CONSTRAINT `PersonaEnMesa_hermanoId_fkey` FOREIGN KEY (`hermanoId`) REFERENCES `Hermano`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PersonaEnMesa` ADD CONSTRAINT `PersonaEnMesa_atiendeId_fkey` FOREIGN KEY (`atiendeId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

