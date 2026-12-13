-- El aforo de los días de reparto pasa a ser opcional: nulo es sin tope.
-- Los días que ya había se quedan sin él, que es lo que pidió el Grupo
-- (13-12-2026): que se apunte quien quiera. Quien lo quiera, lo marca al crear el día.
ALTER TABLE `Turno` MODIFY `capacidadEstimada` INTEGER NULL;
UPDATE `Turno` SET `capacidadEstimada` = NULL;
