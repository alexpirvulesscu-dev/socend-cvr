-- 0047: lista de remedieri trece de pe proiect pe job (cerut de Alex: un proiect ca
-- Termoficare durează ani, remedierile țin de jobul predat, ex. PT10).
-- Doar o coloană nouă în tabelul nostru cvr_snags (era gol).
--
-- Înapoi: alter table cvr_snags drop column job_id;

alter table cvr_snags add column if not exists job_id uuid references jobs(id) on delete cascade;
create index if not exists cvr_snags_job on cvr_snags (job_id);
