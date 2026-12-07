-- Migration 0037: cvr_comercial_termen_fisiere (3 dec. 2026)
-- 1. Termenul de execuție (zile) și data predării șantierului. Aplicația
--    calculează: predare + termen trebuie să încapă până la sfârșitul contractului.
-- 2. Mai multe fișiere pe un document (contract + anexe): `files` = listă de
--    { path, name }. file_path / file_name și doc_date rămân, nefolosite.
-- Doar coloane noi; nimic șters, nimic modificat.
alter table cvr_contracts add column if not exists termen_zile int check (termen_zile is null or termen_zile > 0);
alter table cvr_contracts add column if not exists predare_date date;
alter table cvr_contracts add column if not exists files jsonb not null default '[]'::jsonb;
