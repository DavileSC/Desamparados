-- Alta familiar: los adultos que otro apunta en su solicitud tienen cuenta
-- propia, ligada a la cuenta que mandó la solicitud para que Secretaría vea
-- la familia junta. `altaCompletadaEn` marca que el invitado ya puso lo suyo
-- (bautismo, foto, consentimiento y contraseña); sin ella no se aprueba.
ALTER TABLE `User` ADD COLUMN `altaCompletadaEn` DATETIME(3) NULL,
    ADD COLUMN `altaFamiliarDeId` INTEGER NULL,
    ADD COLUMN `altaFamiliarParentesco` ENUM('CONYUGE', 'PAREJA', 'HIJO', 'PADRE', 'HERMANO', 'OTRO') NULL;

-- CreateIndex
CREATE INDEX `User_altaFamiliarDeId_idx` ON `User`(`altaFamiliarDeId`);

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_altaFamiliarDeId_fkey` FOREIGN KEY (`altaFamiliarDeId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
