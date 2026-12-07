-- Migration 0035: cvr_comercial (3 dec. 2026)
-- Fila „Comercial": registrul contractelor cu partenerii (clienți și
-- subcontractori). Contracte, acte adiționale și NDA-uri. FĂRĂ contracte de muncă.
-- Acces DOAR pentru emailurile din cvr_comercial_access(); toți ceilalți
-- (inclusiv alți admini) primesc 0 rânduri și nu pot urca sau citi fișiere.
-- Totul aditiv: 2 tabele noi cvr_*, o funcție nouă, un bucket privat nou.

-- ── Cine are acces ───────────────────────────────────────────────────────
-- Lista se schimbă DOAR printr-o migrare nouă, nu din aplicație.
create or replace function public.cvr_comercial_access()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(lower(auth.jwt() ->> 'email'), '') = any (array[
    'alex.pirvulescu@socend-construct.com'
  ]);
$$;
revoke all on function public.cvr_comercial_access() from public, anon;
grant execute on function public.cvr_comercial_access() to authenticated;

-- ── Parteneri ────────────────────────────────────────────────────────────
create table if not exists cvr_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('client', 'subcontractor')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists uq_cvr_partners_name on cvr_partners (lower(trim(name)));

-- ── Contracte, acte adiționale, NDA-uri ──────────────────────────────────
create table if not exists cvr_contracts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references cvr_partners(id) on delete restrict,
  -- actul adițional arată spre contractul pe care îl modifică
  parent_id uuid references cvr_contracts(id) on delete set null,
  doc_type text not null check (doc_type in ('contract', 'act_aditional', 'nda')),
  number text,
  title text,
  doc_date date,
  -- text, nu boolean: se pot adăuga valori mai târziu fără să mutăm date
  signed text not null default 'nesemnat' check (signed in ('nesemnat', 'semnat')),
  stage text not null default 'in_curs' check (stage in ('in_curs', 'incheiat')),
  -- joburile CVR acoperite de document (pentru semnalul „lucrăm fără contract")
  job_ids uuid[] not null default '{}',
  notes text,
  file_path text,
  file_name text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists idx_cvr_contracts_partner on cvr_contracts(partner_id);
create index if not exists idx_cvr_contracts_jobs on cvr_contracts using gin (job_ids);

-- ── RLS: doar lista de acces ─────────────────────────────────────────────
alter table cvr_partners enable row level security;
alter table cvr_contracts enable row level security;

drop policy if exists "comercial_partners" on cvr_partners;
create policy "comercial_partners" on cvr_partners for all to authenticated
  using (public.cvr_comercial_access())
  with check (public.cvr_comercial_access());

drop policy if exists "comercial_contracts" on cvr_contracts;
create policy "comercial_contracts" on cvr_contracts for all to authenticated
  using (public.cvr_comercial_access())
  with check (public.cvr_comercial_access());

-- ── Fișierele semnate: bucket privat ─────────────────────────────────────
-- Fără linkuri publice. Aplicația cere un link valabil 60 de secunde.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cvr-contracte', 'cvr-contracte', false, 26214400,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists "cvr_contracte_select" on storage.objects;
create policy "cvr_contracte_select" on storage.objects for select to authenticated
  using (bucket_id = 'cvr-contracte' and public.cvr_comercial_access());
drop policy if exists "cvr_contracte_insert" on storage.objects;
create policy "cvr_contracte_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'cvr-contracte' and public.cvr_comercial_access());
drop policy if exists "cvr_contracte_update" on storage.objects;
create policy "cvr_contracte_update" on storage.objects for update to authenticated
  using (bucket_id = 'cvr-contracte' and public.cvr_comercial_access())
  with check (bucket_id = 'cvr-contracte' and public.cvr_comercial_access());
drop policy if exists "cvr_contracte_delete" on storage.objects;
create policy "cvr_contracte_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'cvr-contracte' and public.cvr_comercial_access());
