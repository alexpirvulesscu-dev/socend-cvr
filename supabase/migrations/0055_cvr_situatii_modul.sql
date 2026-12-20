-- 0055 · Modulul „Situații" (planul aprobat de Alex, 19.12.2026). Doar adăugiri.
--  · cvr_measurements.stare: Ciornă / Semnată. Tot ce există deja rămâne semnat.
--  · cvr_sit_manual: situații scrise ca cifre, pentru joburile fără tracker cu prețuri.
--  · cvr_sit_miscari: plăți (către subcontractor sau de la beneficiar) și deduceri, pe partener.
--  · cvr_sit_alocari: cât dintr-o plată sau deducere s-a așezat pe o situație anume.
--  · cvr_sit_garantii: procentul de garanție de bună execuție, pe job și parte.
--  · plățile și reținerile existente (cvr_sub_payments) se COPIAZĂ în cvr_sit_miscari;
--    tabelul vechi rămâne neatins.
--
-- Înapoi:
--   drop table cvr_sit_alocari, cvr_sit_garantii, cvr_sit_miscari, cvr_sit_manual;
--   alter table cvr_measurements drop column stare;

alter table cvr_measurements
  add column if not exists stare text not null default 'semnata' check (stare in ('ciorna', 'semnata'));

create table if not exists cvr_sit_manual (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  party text not null check (party in ('client', 'sub')),
  nr integer not null,
  sit_date date not null,
  lucrari text,
  valoare numeric not null,
  stare text not null default 'ciorna' check (stare in ('ciorna', 'semnata')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (job_id, party, nr)
);

create table if not exists cvr_sit_miscari (
  id uuid primary key default gen_random_uuid(),
  party text not null check (party in ('client', 'sub')),
  partener text not null,
  kind text not null check (kind in ('plata', 'deducere')),
  data date not null,
  document text,
  suma numeric not null check (suma > 0),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists cvr_sit_alocari (
  id uuid primary key default gen_random_uuid(),
  miscare_id uuid not null references cvr_sit_miscari(id) on delete cascade,
  measurement_id uuid references cvr_measurements(id) on delete cascade,
  manual_id uuid references cvr_sit_manual(id) on delete cascade,
  suma numeric not null check (suma > 0),
  created_at timestamptz not null default now(),
  check ((measurement_id is null) <> (manual_id is null))
);
create index if not exists cvr_sit_alocari_miscare on cvr_sit_alocari (miscare_id);

create table if not exists cvr_sit_garantii (
  job_id uuid not null references jobs(id) on delete cascade,
  party text not null check (party in ('client', 'sub')),
  pct numeric not null default 0 check (pct >= 0 and pct <= 100),
  primary key (job_id, party)
);

do $$
declare t text;
begin
  foreach t in array array['cvr_sit_manual', 'cvr_sit_miscari', 'cvr_sit_alocari', 'cvr_sit_garantii'] loop
    execute format('alter table %I enable row level security', t);
    if not exists (select 1 from pg_policies where tablename = t and policyname = 'read_' || t) then
      execute format($p$create policy "read_%1$s" on %1$I for select to authenticated
        using (cvr_role() in ('admin', 'finance'))$p$, t);
    end if;
    if not exists (select 1 from pg_policies where tablename = t and policyname = 'office_write_' || t) then
      execute format($p$create policy "office_write_%1$s" on %1$I for all to authenticated
        using (cvr_role() in ('admin', 'finance')) with check (cvr_role() in ('admin', 'finance'))$p$, t);
    end if;
  end loop;
end $$;

insert into cvr_sit_miscari (party, partener, kind, data, document, suma)
select 'sub',
       coalesce(j.subcontractor, t.config->>'sub'),
       case p.kind when 'plata' then 'plata' else 'deducere' end,
       p.pay_date,
       coalesce(p.note, p.reason),
       p.amount
from cvr_sub_payments p
join cvr_trackers t on t.id = p.tracker_id
left join jobs j on j.id = t.job_id
where coalesce(j.subcontractor, t.config->>'sub', '') <> ''
  and not exists (select 1 from cvr_sit_miscari);
