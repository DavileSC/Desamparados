-- Desde el área de hermanos la papeleta se pide sin elegir puesto: quien no
-- tiene uno del año pasado se apunta sin él y se le da en la mesa.
ALTER TABLE `Solicitud` MODIFY `puesto` VARCHAR(191) NULL;
