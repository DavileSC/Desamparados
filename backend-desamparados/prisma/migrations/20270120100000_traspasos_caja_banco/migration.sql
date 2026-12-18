-- CreateTable
CREATE TABLE `TraspasoCajaBanco` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATETIME(3) NOT NULL,
    `importe` DECIMAL(10, 2) NOT NULL,
    `sentido` ENUM('A_BANCO', 'A_CAJA') NOT NULL,
    `nota` VARCHAR(300) NULL,
    `apuntadoPor` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TraspasoCajaBanco_fecha_idx`(`fecha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
