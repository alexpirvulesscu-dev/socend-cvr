-- 0049: rândurile adăugate de om în grilă (cvr_tracker_rows) primesc secțiunea în
-- care stau (zona, capitolul, tipul de fundație, secțiunea de traseu) și semnul
-- „simplu" (rând fără preț, adăugat cu „+" pe secțiune; nu intră în Situații).
-- Lucrările adiționale fără secțiune rămân la „Lucrări adiționale".
-- Doar coloane noi în tabelul nostru.
--
-- Înapoi: alter table cvr_tracker_rows drop column section, drop column plain;

alter table cvr_tracker_rows add column if not exists section text;
alter table cvr_tracker_rows add column if not exists plain boolean not null default false;
