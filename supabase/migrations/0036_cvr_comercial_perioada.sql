-- Migration 0036: cvr_comercial_perioada (3 dec. 2026)
-- Perioada contractului: data de început și data de sfârșit. Aplicația
-- avertizează când contractul a expirat sau expiră înainte ca joburile lui
-- să se termine. Doar coloane noi, nimic șters.
alter table cvr_contracts add column if not exists start_date date;
alter table cvr_contracts add column if not exists end_date date;
alter table cvr_contracts add constraint cvr_contracts_period_check
  check (start_date is null or end_date is null or end_date >= start_date);
