-- 0048: (1) jobul se finalizează singur, nu proiectul: jobs.completed_at (gol = în lucru).
-- Când toate joburile unui proiect sunt finalizate, aplicația trece și proiectul la
-- Finalizate (projects.active, ca vechiul buton). (2) Lista de remedieri a jobului:
-- nume (body), descriere, locație și stare (neînceput / în lucru / finalizat).
-- Doar coloane noi: jobs face parte din scheletul CVR, cvr_snags e al nostru (gol).
--
-- Înapoi:
--   alter table jobs drop column completed_at;
--   alter table cvr_snags drop column description, drop column status;

alter table jobs add column if not exists completed_at timestamptz;

alter table cvr_snags add column if not exists description text;
alter table cvr_snags add column if not exists status text not null default 'ns'
  check (status in ('ns', 'ip', 'done'));
