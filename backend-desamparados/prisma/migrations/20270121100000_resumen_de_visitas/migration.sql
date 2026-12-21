-- Estadísticas de visitas: el resumen diario que la API hace al leer el
-- registro de nginx. Solo cuentas por día (personas, páginas, móvil, rutas y
-- orígenes); nunca una IP ni un navegador. Tablas nuevas: no toca nada de lo que hay.

-- CreateTable
CREATE TABLE `VisitasDelDia` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATE NOT NULL,
    `personas` INTEGER NOT NULL,
    `paginas` INTEGER NOT NULL,
    `personasMovil` INTEGER NOT NULL,
    `actualizadoEl` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `VisitasDelDia_fecha_key`(`fecha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- CreateTable
CREATE TABLE `VisitasDeRuta` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATE NOT NULL,
    `ruta` VARCHAR(500) NOT NULL,
    `personas` INTEGER NOT NULL,
    `paginas` INTEGER NOT NULL,

    UNIQUE INDEX `VisitasDeRuta_fecha_ruta_key`(`fecha`, `ruta`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- CreateTable
CREATE TABLE `VisitasDeOrigen` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATE NOT NULL,
    `origen` VARCHAR(40) NOT NULL,
    `personas` INTEGER NOT NULL,

    UNIQUE INDEX `VisitasDeOrigen_fecha_origen_key`(`fecha`, `origen`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
