-- Fuera el cargo MESA_APUNTAR: la pestaña Inscripción la atiende quien ya cobra
-- en la mesa (Administración, Secretaría, Tesorería y Albacería). Deja las
-- tres columnas del enum Role como estaban antes de `mesa_apuntar`.
-- Solo ALTER, sin UPDATE ni DELETE: en producción no hay ninguna fila con ese
-- valor (comprobado). Si alguna quedara, MariaDB rechaza el ALTER y la
-- migración falla, en vez de cambiar datos a ciegas.
ALTER TABLE `User` MODIFY `role` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA') NOT NULL DEFAULT 'USER';
ALTER TABLE `AvisoJunta` MODIFY `para` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA') NULL;
ALTER TABLE `AvisoJunta` MODIFY `creadorRol` ENUM('USER', 'ADMIN', 'TESORERIA', 'ALBACERIA', 'HERMANO_MAYOR', 'REDES', 'SECRETARIA') NOT NULL;
