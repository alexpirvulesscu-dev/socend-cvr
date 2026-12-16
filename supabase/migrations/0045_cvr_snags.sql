-- 0045: lista de remedieri a unui proiect (snagging list). Un rând = un lucru
-- de remediat, cu locul lui; se bifează când e rezolvat. Doar un tabel nou.
--
-- Înapoi: drop table cvr_snags;

create table if not exists cvr_snags (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  body text not null check (length(btrim(body)) > 0),
  location text,
  done boolean not null default false,
  done_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists cvr_snags_project on cvr_snags (project_id);

alter table cvr_snags enable row level security;
drop policy if exists "read_cvr_snags" on cvr_snags;
create policy "read_cvr_snags" on cvr_snags for select to authenticated
  using (cvr_role() in ('admin', 'finance'));
drop policy if exists "office_write_cvr_snags" on cvr_snags;
create policy "office_write_cvr_snags" on cvr_snags for all to authenticated
  using (cvr_role() in ('admin', 'finance')) with check (cvr_role() in ('admin', 'finance'));
