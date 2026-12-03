-- Migration 0038: cvr_comercial_proiect (3 dec. 2026)
-- Proiectul unui document. Contractul-cadru rămâne fără proiect; fiecare act
-- adițional poate fi pe alt proiect (ex. ADC: Racari și Potlogi).
-- Doar o coloană nouă pe cvr_contracts; tabelul projects nu se schimbă.
alter table cvr_contracts add column if not exists project_id uuid references projects(id) on delete set null;
create index if not exists idx_cvr_contracts_project on cvr_contracts(project_id);
