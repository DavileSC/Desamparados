-- Las fichas emancipadas conservaban el parentesco que tenían en la cuenta
-- del tutor («Hijo»), y en la suya son titulares: ya no es de nadie.
-- Desde ahora la emancipación lo quita; esto limpia las de antes.
UPDATE `Hermano` SET `parentesco` = NULL WHERE `esTitular` = true AND `parentesco` IS NOT NULL;
