-- 0058 · Ofertele (Excel sau PDF), pe proiect și pe job
--
-- Același fișier se vede în două locuri: fila „Oferte" a jobului și „Comercial".
-- Doar nivelul complet (admin, finance) îl vede: nivelul Execuție nu are nicio
-- politică aici, nici pe tabel, nici pe fișiere.

create table if not exists public.cvr_oferte (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  file_name text not null,
  file_path text not null unique,
  size_bytes bigint,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists cvr_oferte_project_idx on public.cvr_oferte (project_id);
create index if not exists cvr_oferte_job_idx on public.cvr_oferte (job_id);

alter table public.cvr_oferte enable row level security;

drop policy if exists oferte_complet on public.cvr_oferte;
create policy oferte_complet on public.cvr_oferte for all to authenticated
  using ((select public.cvr_role()) in ('admin', 'finance'))
  with check ((select public.cvr_role()) in ('admin', 'finance'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cvr-oferte', 'cvr-oferte', false, 26214400,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.ms-excel.sheet.macroEnabled.12'
  ]
)
on conflict (id) do nothing;

drop policy if exists "cvr_oferte_select" on storage.objects;
create policy "cvr_oferte_select" on storage.objects for select to authenticated
  using (bucket_id = 'cvr-oferte' and public.cvr_role() in ('admin', 'finance'));
drop policy if exists "cvr_oferte_insert" on storage.objects;
create policy "cvr_oferte_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'cvr-oferte' and public.cvr_role() in ('admin', 'finance'));
drop policy if exists "cvr_oferte_update" on storage.objects;
create policy "cvr_oferte_update" on storage.objects for update to authenticated
  using (bucket_id = 'cvr-oferte' and public.cvr_role() in ('admin', 'finance'))
  with check (bucket_id = 'cvr-oferte' and public.cvr_role() in ('admin', 'finance'));
drop policy if exists "cvr_oferte_delete" on storage.objects;
create policy "cvr_oferte_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'cvr-oferte' and public.cvr_role() in ('admin', 'finance'));
