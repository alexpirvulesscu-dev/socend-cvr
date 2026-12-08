-- 0040 — Repară valoarea contractului, stricată de 0039.
--
-- Pe tabela tasks stătea declanșatorul trg_sync_contract_value: la orice
-- schimbare a unui task, recalcula projects.contract_value ca sumă a
-- taskurilor. Ștergerea taskurilor din 0039 l-a pornit și a pus 0 pe cele
-- trei proiecte care aveau taskuri cu valoare. Valorile de dinainte, citite
-- din baza de date chiar înainte de 0039:
--   CHE Vidraru   733.236,35 lei
--   Bess Răcari     7.050,00 lei
--   Bess Potlogi        1,00 leu
--
-- Declanșatorul pleacă: taskurile nu mai există, iar dacă cineva ar rula
-- copia de siguranță din supabase/backups, ar suprascrie din nou contractele.

drop trigger if exists trg_sync_contract_value on tasks;
drop function if exists cvr_sync_contract_value();

update projects set contract_value = 733236.35 where name = 'CHE Vidraru';
update projects set contract_value = 7050.00   where name = 'Bess Răcari';
update projects set contract_value = 1.00      where name = 'Bess Potlogi';
