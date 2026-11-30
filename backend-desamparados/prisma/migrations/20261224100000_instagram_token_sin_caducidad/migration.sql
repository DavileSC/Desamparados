-- Meta ya solo da el token de usuario del sistema (`EA…`), que no caduca: la
-- cuenta de Instagram se queda sin fecha de caducidad cuando se conecta con él.
ALTER TABLE `CuentaInstagram` MODIFY `caducaEl` DATETIME(3) NULL;
