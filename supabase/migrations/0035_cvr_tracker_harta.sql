-- Migration 0035: cvr_tracker_harta (1 dec. 2026)
-- Al doilea fel de tracker: pe hartă (kind = 'harta'). Lucrarea e o schiță cu
-- zone; fiecare zonă are lista ei de lucrări (neînceput, în lucru, gata).
-- Desenul stă în cvr_trackers.config.scene. Tabele noi, aditiv.
--  · cvr_tracker_items: lucrările zonelor. Câmpurile de program și de preț
--    (oameni, ore, start, după, suplimentar, preț) se păstrează din artefact
--    pentru filele care urmează (Grafic de execuție, Suplimentare).
--  · cvr_tracker_kv: valori pe cheie (cota unui tronson, resursele externe ale unei zone).

create table if not exists cvr_tracker_items (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  area text not null,
  code text not null,
  label text not null check (length(trim(label)) > 0),
  sort_order int not null default 0,
  status text not null default 'ns' check (status in ('ns','ip','done')),
  done_on date,
  people numeric,
  hours numeric,
  start_date date,
  after_code text,
  team text,
  extra boolean not null default false,
  price numeric,
  price_ok boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (tracker_id, code)
);
create index if not exists idx_cvr_tracker_items on cvr_tracker_items(tracker_id, area);

create table if not exists cvr_tracker_kv (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  kind text not null,
  key text not null,
  num numeric,
  txt text,
  updated_at timestamptz not null default now(),
  unique (tracker_id, kind, key)
);
drop trigger if exists trg_touch_tracker_kv on cvr_tracker_kv;
create trigger trg_touch_tracker_kv
  before update on cvr_tracker_kv
  for each row execute function public.cvr_touch_updated_at();

alter table cvr_tracker_items enable row level security;
alter table cvr_tracker_kv enable row level security;
do $$
declare t text;
begin
  foreach t in array array['cvr_tracker_items','cvr_tracker_kv']
  loop
    execute format('drop policy if exists "read_%1$s" on %1$I', t);
    execute format($p$create policy "read_%1$s" on %1$I for select to authenticated
                      using (public.cvr_role() in ('admin','finance','site'))$p$, t);
    execute format('drop policy if exists "office_write_%1$s" on %1$I', t);
    execute format($p$create policy "office_write_%1$s" on %1$I for all to authenticated
                      using (public.cvr_role() in ('admin','finance'))
                      with check (public.cvr_role() in ('admin','finance'))$p$, t);
  end loop;
end $$;
