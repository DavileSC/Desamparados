-- Las plantillas de noticias: en cada pestaña de la ficha (web, Instagram, X)
-- se elige una y trae su texto, con huecos entre corchetes que no dejan
-- publicar hasta rellenarlos. Se gestionan en Web → Plantillas de noticias.
--
-- Las tres de partida se siembran aquí y no en la semilla, para que lleguen
-- a una instalación que ya está en marcha (pruebas, cada venta) sin pasar por
-- ella. Escritas para cualquier corporación (ni su nombre ni el de sus
-- titulares) y sin hashtags: los de cada una los pone ella en la pantalla de
-- gestión. Los textos de Instagram y X van sin la etiqueta, que la ficha pone
-- delante.

-- CreateTable
CREATE TABLE `PlantillaNoticia` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(60) NOT NULL,
    `etiqueta` VARCHAR(60) NOT NULL DEFAULT '',
    `uso` VARCHAR(200) NOT NULL DEFAULT '',
    `orden` INTEGER NOT NULL DEFAULT 0,
    `igActiva` BOOLEAN NOT NULL DEFAULT true,
    `xActiva` BOOLEAN NOT NULL DEFAULT true,
    `webTitulo` VARCHAR(191) NOT NULL DEFAULT '',
    `webExtracto` VARCHAR(300) NOT NULL DEFAULT '',
    `webContenido` TEXT NOT NULL,
    `igTexto` TEXT NOT NULL,
    `igHashtags` JSON NULL,
    `xTexto` TEXT NOT NULL,
    `xHashtags` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PlantillaNoticia_nombre_key`(`nombre`),
    INDEX `PlantillaNoticia_orden_idx`(`orden`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `PlantillaNoticia`
    (`nombre`, `etiqueta`, `uso`, `orden`, `igActiva`, `xActiva`, `webTitulo`, `webExtracto`, `webContenido`, `igTexto`, `igHashtags`, `xTexto`, `xHashtags`, `updatedAt`)
VALUES
    ('Agenda', '📆 AGENDA', 'Cultos, actos y citas con día y hora.', 1, true, true,
     '[Acto] el [día]',
     '[Cuándo]. [Resumen en una frase].',
     '<p>Invitamos a todos los hermanos, devotos y vecinos a [acto], que tendrá lugar [día y fecha] en [lugar].</p><p>[Horario y detalles].</p>',
     '[Qué], [cuándo].\n\n🕙 [Primera cita y hora]\n🙏 [Segunda cita y hora]\n📍 [Lugar]\n\nOs esperamos. La noticia completa, en el enlace de nuestro perfil.',
     '[]',
     '[Qué], [cuándo]. [Horas].',
     '[]',
     CURRENT_TIMESTAMP(3)),
    ('Comunicado oficial', 'ℹ️ COMUNICADO OFICIAL', 'Avisos de la Junta de Gobierno a los hermanos.', 2, true, true,
     '[Asunto del comunicado]',
     '[Resumen en una o dos frases].',
     '<p>La Junta de Gobierno comunica a sus hermanos que [qué se comunica].</p><p>[Detalle, plazos o lo que tienen que hacer los hermanos].</p><p>[Ciudad], a [fecha]. La Secretaría.</p>',
     '[Resumen del comunicado en dos o tres frases].\n\nEl comunicado completo, en el enlace de nuestro perfil.',
     '[]',
     '[Resumen en una frase].',
     '[]',
     CURRENT_TIMESTAMP(3)),
    ('Merchandising', '🔆 MERCHANDISING 🔆', 'Artículos a la venta: precio, dónde y hasta cuándo.', 3, true, false,
     'Ya a la venta: [artículo]',
     '[Artículo] por [precio]. [Dónde y hasta cuándo].',
     '<p>Ponemos a la venta [artículo]: [descripción breve].</p><p>Precio: [precio]. Se puede pedir en [tienda o lugar] hasta el [fecha].</p>',
     '[Artículo]: [descripción breve].\n\n💶 [Precio]\n📍 [Dónde se recoge]\n\n[Cómo pedirlo]. Toda la información, en el enlace de nuestro perfil.',
     '[]',
     '[Artículo] por [precio]. [Cómo pedirlo].',
     '[]',
     CURRENT_TIMESTAMP(3));
