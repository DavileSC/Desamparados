-- Roles creados desde Accesos: un nombre y una lista de secciones del menú del
-- CMS. Una persona lleva un cargo fijo o uno de estos (role = PERSONALIZADO con
-- rolPersonalizadoId). Solo añade: no toca a nadie. Restrict: un rol con
-- personas no se borra.

-- AlterTable
ALTER TABLE `User` MODIFY `role` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA', 'PERSONALIZADO') NOT NULL DEFAULT 'USER';
ALTER TABLE `AvisoJunta` MODIFY `para` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA', 'PERSONALIZADO') NULL;
ALTER TABLE `AvisoJunta` MODIFY `creadorRol` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA', 'PERSONALIZADO') NOT NULL;

-- CreateTable
CREATE TABLE `RolPersonalizado` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(40) NOT NULL,
    `secciones` JSON NOT NULL,
    `creadoEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizadoEn` DATETIME(3) NOT NULL,

    UNIQUE INDEX `RolPersonalizado_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `User` ADD COLUMN `rolPersonalizadoId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `User_rolPersonalizadoId_idx` ON `User`(`rolPersonalizadoId`);

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_rolPersonalizadoId_fkey` FOREIGN KEY (`rolPersonalizadoId`) REFERENCES `RolPersonalizado`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
