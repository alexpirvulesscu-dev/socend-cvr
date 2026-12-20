-- 0057 · Nivelul de acces „Execuție"
--
-- Două niveluri:
--   · complet  = rolurile admin și finance, exact ca până acum (nimic nu se schimbă pentru ele)
--   · executie = vede trackerul, cantitățile și numele proiectelor, joburilor și lucrărilor;
--                NU vede prețuri, valori, oferte, situații, costuri, comercial. Doar citește.
--
-- Cum se ține ascunderea, în bază (nu doar pe ecran):
--   · nivelul Execuție NU primește nicio politică pe tabelele cu bani (projects, jobs,
--     cvr_trackers, cvr_tracker_rows, cvr_measurements, cvr_sub_payments, cvr_sit_*, ...)
--   · citește în schimb vederile cvr_x_*, care scot prețurile înainte să plece din bază
--   · pe tabelele doar cu cantități primește o politică nouă, numai de citire
-- Totul e aditiv: nicio politică veche nu e schimbată, nicio coloană atinsă.
--
-- Un tip nou de tracker trebuie adăugat în cvr_config_fara_preturi; până atunci
-- nivelul Execuție primește pentru el o configurație goală (se închide, nu se deschide).

-- ── cine are nivelul Execuție ───────────────────────────────────────────
create table if not exists public.cvr_acces (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  nivel text not null default 'executie' check (nivel in ('executie')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.cvr_acces enable row level security;

drop policy if exists acces_admin on public.cvr_acces;
create policy acces_admin on public.cvr_acces for all to authenticated
  using (public.cvr_comercial_access()) with check (public.cvr_comercial_access());

create or replace function public.cvr_nivel()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.cvr_role() in ('admin', 'finance') then 'complet'
    when exists (
      select 1 from public.cvr_acces a
      where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    ) then 'executie'
    else null
  end
$$;
revoke all on function public.cvr_nivel() from public, anon;
grant execute on function public.cvr_nivel() to authenticated;

-- ── configurația unui tracker, fără prețuri ─────────────────────────────
create or replace function public.cvr_config_fara_preturi(p_kind text, c jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
begin
  if c is null then
    return null;
  end if;

  -- trasee și zone: nu au prețuri în configurație
  if p_kind in ('traseu', 'zone') then
    return c;
  end if;

  -- poziții din ofertă: pu și puSub pe fiecare linie
  if p_kind = 'pozitii' then
    return (c - 'oferte' - 'contractSub' - 'situatii')
      || jsonb_build_object(
        'oferte', '[]'::jsonb,
        'contractSub', '',
        'situatii', false,
        'capitole', coalesce((
          select jsonb_agg(
            cap || jsonb_build_object('linii', coalesce((
              select jsonb_agg(l || '{"pu":0,"puSub":0}'::jsonb order by lo)
              from jsonb_array_elements(cap -> 'linii') with ordinality as x(l, lo)
            ), '[]'::jsonb))
            order by co)
          from jsonb_array_elements(c -> 'capitole') with ordinality as y(cap, co)
        ), '[]'::jsonb)
      );
  end if;

  -- fundații: pretADC și pretSub pe tip; în liniile ofertei, pozițiile 4 și 5 sunt prețuri
  if p_kind = 'fundatii' then
    return (c - 'oferte' - 'situatii')
      || jsonb_build_object(
        'oferte', '[]'::jsonb,
        'situatii', false,
        'tipuri', coalesce((
          select jsonb_agg(
            case
              when jsonb_typeof(t -> 'linii') = 'array' then
                t || jsonb_build_object(
                  'pretADC', 0,
                  'pretSub', 0,
                  'linii', coalesce((
                    select jsonb_agg(jsonb_build_array(l -> 0, l -> 1, l -> 2, 0, 0) order by lo)
                    from jsonb_array_elements(t -> 'linii') with ordinality as x(l, lo)
                  ), '[]'::jsonb))
              else t || '{"pretADC":0,"pretSub":0}'::jsonb
            end
            order by ord)
          from jsonb_array_elements(c -> 'tipuri') with ordinality as y(t, ord)
        ), '[]'::jsonb)
      );
  end if;

  -- galerie: valorile stau doar în liniile situațiilor (sit)
  if p_kind = 'galerie' then
    return c - 'sit' - 'sitCaps' - 'contractSub';
  end if;

  -- tip necunoscut: nimic
  return '{}'::jsonb;
end
$$;

-- ── vederile pentru nivelul Execuție (aceleași coloane, banii scoși) ────
create or replace view public.cvr_x_projects as
  select p.id, p.name, p.client, p.billing_mode,
         0::numeric as contract_value,
         p.start_date, p.end_date, p.created_at, p.active, p.location,
         null::uuid as pnl_proiect_id,
         p.is_small, p.sort_order, p.updated_at,
         0::numeric as retentie_pct,
         p.color, p.is_overhead,
         null::numeric as planned_hours
  from public.projects p
  where (select public.cvr_nivel()) = 'executie';

create or replace view public.cvr_x_jobs as
  select j.id, j.project_id, j.name, j.start_date, j.end_date, j.sort_order,
         j.created_at, j.updated_at, j.baseline_start_date, j.baseline_end_date,
         null::numeric as planned_hours,
         0::numeric as value,
         j.done_pct, j.completed_at, j.subcontractor
  from public.jobs j
  where (select public.cvr_nivel()) = 'executie';

create or replace view public.cvr_x_trackers as
  select t.id, t.project_id, t.job_id, t.kind, t.name, t.subtitle,
         public.cvr_config_fara_preturi(t.kind, t.config) as config,
         t.created_at
  from public.cvr_trackers t
  where (select public.cvr_nivel()) = 'executie';

create or replace view public.cvr_x_tracker_rows as
  select r.id, r.tracker_id, r.grp, r.label, r.um, r.cant, r.custom, r.sort_order,
         r.created_at,
         0::numeric as pu,
         r.section, r.plain
  from public.cvr_tracker_rows r
  where (select public.cvr_nivel()) = 'executie';

revoke all on public.cvr_x_projects, public.cvr_x_jobs, public.cvr_x_trackers, public.cvr_x_tracker_rows from anon, public;
revoke insert, update, delete, truncate, references, trigger
  on public.cvr_x_projects, public.cvr_x_jobs, public.cvr_x_trackers, public.cvr_x_tracker_rows from authenticated;
grant select on public.cvr_x_projects, public.cvr_x_jobs, public.cvr_x_trackers, public.cvr_x_tracker_rows to authenticated;

-- ── citire (doar citire) pe tabelele care țin numai cantități ───────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'cvr_tracker_cells', 'cvr_tracker_map', 'cvr_tracker_plan', 'cvr_tracker_points',
    'cvr_tracker_segments', 'cvr_tracker_segment_notes', 'cvr_snags'
  ] loop
    execute format('drop policy if exists read_x_%1$s on public.%1$I', t);
    execute format(
      'create policy read_x_%1$s on public.%1$I for select to authenticated using ((select public.cvr_nivel()) = ''executie'')',
      t);
  end loop;
end
$$;
