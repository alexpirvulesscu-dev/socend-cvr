-- 0056: factura unei situații de lucrări (numărul și data ei).
-- O situație semnată fără factură = „de facturat". Doar adăugiri, pe tabele
-- create de CVR. Înapoi: alter table ... drop column factura_nr, drop column factura_data.
alter table cvr_measurements add column if not exists factura_nr text;
alter table cvr_measurements add column if not exists factura_data date;
alter table cvr_sit_manual add column if not exists factura_nr text;
alter table cvr_sit_manual add column if not exists factura_data date;
