-- 0043: Tracker v2 (Peștișani, apoi celelalte). O grilă tip foaie colectivă:
-- un rând = o lucrare pe o secțiune, o celulă = metrii executați într-o zi.
-- Doar tabele noi (cvr_), plus copierea datelor vechi. Nimic vechi nu se schimbă
-- și nu se șterge: bifele, jurnalul zilnic și observațiile rămân în tabelele lor.
--
-- Cheia unui rând (row_key):
--   w|<secțiune>|<lucrare>  lucrare pe secțiune, cantitatea = lungimea secțiunii
--   p|<cod punct>           cămin sau lucrare separată, 1 buc
--   x|<id cvr_tracker_rows> sudură pe echipe, lucrări adiționale, lucrări adăugate

create table if not exists cvr_tracker_cells (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  row_key text not null,
  work_date date, -- gol = „Executat anterior" (înainte de începutul trackerului)
  qty numeric not null check (qty > 0),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (tracker_id, row_key, work_date)
);
create index if not exists cvr_tracker_cells_tracker on cvr_tracker_cells (tracker_id);

create table if not exists cvr_tracker_rows (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  grp text not null check (grp in ('sud', 'adi')),
  label text not null check (length(btrim(label)) > 0),
  um text not null default 'ml',
  cant numeric check (cant is null or cant > 0), -- gol = fără cantitate țintă
  custom boolean not null default false, -- adăugată de om, se poate șterge
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists cvr_tracker_plan (
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  row_key text not null,
  people numeric not null default 2 check (people >= 0),
  days numeric not null default 1 check (days >= 0),
  start_date date,
  after_key text,
  updated_at timestamptz not null default now(),
  primary key (tracker_id, row_key)
);

do $$
declare t text;
begin
  foreach t in array array['cvr_tracker_cells', 'cvr_tracker_rows', 'cvr_tracker_plan'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "read_%1$s" on %1$I', t);
    execute format($p$create policy "read_%1$s" on %1$I for select to authenticated
      using (cvr_role() in ('admin', 'finance'))$p$, t);
    execute format('drop policy if exists "office_write_%1$s" on %1$I', t);
    execute format($p$create policy "office_write_%1$s" on %1$I for all to authenticated
      using (cvr_role() in ('admin', 'finance')) with check (cvr_role() in ('admin', 'finance'))$p$, t);
  end loop;
end $$;

-- ── Peștișani: datele vechi intră în grilă ──────────────────────────────

-- începutul grilei și versiunea ecranelor
update cvr_trackers
   set config = config || '{"v": 2, "start": "2026-10-12"}'::jsonb
 where id = 'd1000000-0000-4000-8000-000000000001';

-- fiecare bifă (secțiune, lucrare, zi) = toată lungimea secțiunii, în ziua bifei
insert into cvr_tracker_cells (tracker_id, row_key, work_date, qty)
select m.tracker_id, 'w|' || m.segment_code || '|' || m.stage, m.done_on, s.length_m
  from cvr_tracker_marks m
  join cvr_tracker_segments s on s.tracker_id = m.tracker_id and s.code = m.segment_code
 where m.tracker_id = 'd1000000-0000-4000-8000-000000000001' and s.length_m > 0
on conflict do nothing;

-- căminele gata n-au dată: stau în „Executat anterior"
insert into cvr_tracker_cells (tracker_id, row_key, work_date, qty)
select tracker_id, 'p|' || code, null, 1
  from cvr_tracker_points
 where tracker_id = 'd1000000-0000-4000-8000-000000000001' and status = 'done'
on conflict do nothing;

-- rândurile zilnice de la final: sudura pe echipe și lucrările adiționale
insert into cvr_tracker_rows (id, tracker_id, grp, label, um, cant, sort_order) values
  ('f1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'sud', 'Echipa 1', 'buc', null, 1),
  ('f1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'sud', 'Echipa 2', 'buc', null, 2),
  ('f1000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000001', 'adi', 'Piconare stâncă/beton', 'ml', null, 1),
  ('f1000000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-000000000001', 'adi', 'Parapet demolare', 'ml', null, 2),
  ('f1000000-0000-4000-8000-000000000005', 'd1000000-0000-4000-8000-000000000001', 'adi', 'Parapet refacere', 'ml', null, 3)
on conflict (id) do nothing;

insert into cvr_tracker_cells (tracker_id, row_key, work_date, qty)
select d.tracker_id, 'x|' || r.id, d.work_date, (d.qty ->> r.col)::numeric
  from cvr_tracker_days d
  join (values
    ('f1000000-0000-4000-8000-000000000001'::uuid, 'sudura_e1'),
    ('f1000000-0000-4000-8000-000000000002'::uuid, 'sudura_e2'),
    ('f1000000-0000-4000-8000-000000000003'::uuid, 'piconare'),
    ('f1000000-0000-4000-8000-000000000004'::uuid, 'parapet_demolare'),
    ('f1000000-0000-4000-8000-000000000005'::uuid, 'parapet_refacere')
  ) as r(id, col) on (d.qty ->> r.col) is not null and (d.qty ->> r.col)::numeric > 0
 where d.tracker_id = 'd1000000-0000-4000-8000-000000000001'
on conflict do nothing;
