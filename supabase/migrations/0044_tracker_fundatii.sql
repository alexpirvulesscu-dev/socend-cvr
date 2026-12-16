-- 0044: Trackerul „Fundații" (Tracker Tip 3), primul: BESS Potlogi.
-- Tabele noi: măsurătorile (situații de lucrări / de plată), plățile și reținerile
-- către subcontractor și starea fundațiilor de pe hartă. cvr_tracker_rows (făcut de
-- 0043) primește prețul unitar, pentru lucrările adiționale.
-- Grila folosește cvr_tracker_cells (0043), cu cheia rândului:
--   f|<tip>|<fază>   ex. f|F1|talpa  (câte fundații au terminat faza în ziua aceea)
--   x|<id rând>      lucrare adițională
-- Pe lângă tabelele cvr_: jobul „TBC" de la Potlogi primește numele real și
-- valoarea contractului (128.000 lei), iar proiectul la fel (cerut de Alex).
--
-- Înapoi:
--   delete from cvr_trackers where id = 'd1000000-0000-4000-8000-000000000002';
--   drop table cvr_measurements, cvr_sub_payments, cvr_tracker_map;
--   alter table cvr_tracker_rows drop column pu;
--   update jobs set name = 'TBC', value = 1 where id = '3939b8ca-24a7-4d04-8638-8314401f7077';
--   update projects set contract_value = 1 where id = 'ec5798a6-dbed-4db9-9b2a-0fdd79abdb6b';

alter table cvr_tracker_rows add column if not exists pu numeric check (pu is null or pu >= 0);

create table if not exists cvr_measurements (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  party text not null check (party in ('client', 'sub')),
  nr integer not null check (nr > 0),
  date_from date not null,
  date_to date not null check (date_to >= date_from),
  lines jsonb not null default '{}'::jsonb, -- {tip: bucăți}
  adit jsonb not null default '{}'::jsonb,  -- {id lucrare adițională: cantitate}
  manual boolean not null default false,    -- cantități schimbate de mână
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (tracker_id, party, nr)
);

create table if not exists cvr_sub_payments (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  furnizor_id uuid, -- furnizori.id, când subcontractorul există acolo (fără legătură forțată)
  kind text not null check (kind in ('plata', 'retinere')),
  reason text, -- la rețineri: Cazare, Materiale, Alte costuri
  pay_date date not null,
  amount numeric not null check (amount > 0),
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists cvr_tracker_map (
  tracker_id uuid not null references cvr_trackers(id) on delete cascade,
  item_id text not null,
  name text,
  done text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (tracker_id, item_id)
);

do $$
declare t text;
begin
  foreach t in array array['cvr_measurements', 'cvr_sub_payments', 'cvr_tracker_map'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "read_%1$s" on %1$I', t);
    execute format($p$create policy "read_%1$s" on %1$I for select to authenticated
      using (cvr_role() in ('admin', 'finance'))$p$, t);
    execute format('drop policy if exists "office_write_%1$s" on %1$I', t);
    execute format($p$create policy "office_write_%1$s" on %1$I for all to authenticated
      using (cvr_role() in ('admin', 'finance')) with check (cvr_role() in ('admin', 'finance'))$p$, t);
  end loop;
end $$;

-- ── Potlogi ─────────────────────────────────────────────────────────────

update jobs set name = 'Fundații echipamente 110 kV, paratrăsnet și CCTV', value = 128000
 where id = '3939b8ca-24a7-4d04-8638-8314401f7077';
update projects set contract_value = 128000 where id = 'ec5798a6-dbed-4db9-9b2a-0fdd79abdb6b';

insert into cvr_trackers (id, project_id, job_id, kind, name, subtitle, config)
values ('d1000000-0000-4000-8000-000000000002', 'ec5798a6-dbed-4db9-9b2a-0fdd79abdb6b', '3939b8ca-24a7-4d04-8638-8314401f7077', 'fundatii',
  'Fundații echipamente 110 kV, paratrăsnet și CCTV', 'Stație BESS Potlogi', '{"proiect":"Stație BESS Potlogi","job":"Fundații echipamente 110 kV, paratrăsnet și CCTV","client":"ADC","sub":"ROFCONS S.R.L.","contracteSub":{"c269":"269 din data 28.08.2026","c252":"252 din data 25.08.2026"},"start":"2026-10-06","regulaSub":{"talpa":0.5,"cuzinet":0.5},"oferte":[{"fisier":"BESS_Potlogi_Fundatii_Echipamente_110kV.xlsx","ce":"Fundații echipamente 110 kV (F1-F7)"},{"fisier":"BESS_Potlogi_Fundatii_CCTV_si_Paratrasnet_-_Master_1.xlsx","ce":"Fundații paratrăsnet și CCTV"}],"semnaturi":{"sub":"Florin Raducanu","socend":["Pirvulescu Alexandru","Mihai Gorgota"],"adc":"Alexandru Papuc"},"faze":["armare","cofrare","piese","talpa","cuzinet"],"tipuri":[{"id":"F1","cap":"II","nume":"Descărcătoare 110 kV","buc":6,"dims":"talpă 1,30 x 1,30 x 1,00 m + stâlp 0,90 x 0,90 x 1,25 m","ctr":"c269","pretADC":4000,"pretSub":1800,"pondTalpa":0.6253,"piese":"carcasă cu 4 buloane de ancoraj M24","mc":[1.69,1.01],"turn":["Turnare talpă","Turnare cuzineți"],"linii":[["armare","kg",110.13,4.62,4],["cofrare","mp",9.7,308.8,269.4],["piese","set",1,387.49,341.5],["beton","mc",2.7,256.7,224]]},{"id":"F2","cap":"III","nume":"Transformatoare de tensiune 110 kV (F2 / F2'')","buc":5,"dims":"talpă 1,30 x 1,30 x 1,00 m + stâlp 0,90 x 0,90 x 1,25 m","ctr":"c269","pretADC":4000,"pretSub":1800,"pondTalpa":0.6253,"piese":"carcasă cu 4 buloane de ancoraj M24","mc":[1.69,1.01],"turn":["Turnare talpă","Turnare cuzineți"],"linii":[["armare","kg",110.13,4.62,4],["cofrare","mp",9.7,308.8,269.4],["piese","set",1,387.49,341.5],["beton","mc",2.7,256.7,224]]},{"id":"F3","cap":"IV","nume":"Separatoare 110 kV montaj paralel","buc":4,"dims":"talpă 1,30 x 1,30 x 1,00 m + stâlp 0,90 x 0,90 x 1,25 m","ctr":"c269","pretADC":4000,"pretSub":1800,"pondTalpa":0.6253,"piese":"carcasă cu 4 buloane de ancoraj M24","mc":[1.69,1.01],"turn":["Turnare talpă","Turnare cuzineți"],"linii":[["armare","kg",110.13,4.62,4],["cofrare","mp",9.7,308.8,269.4],["piese","set",1,387.49,341.5],["beton","mc",2.7,256.7,224]]},{"id":"F4","cap":"V","nume":"Întrerupător 110 kV","buc":1,"ctr":"c269","dims":"talpă 3,73 x 1,20 x 0,75 m + 2 stâlpi 0,80 x 0,80 x 1,50 m","pretADC":8000,"pretSub":3600,"pondTalpa":0.6362,"piese":"2 carcase cu câte 4 buloane de ancoraj M27","mc":[3.36,1.92],"turn":["Turnare talpă","Turnare cuzineți"],"linii":[["armare","kg",363.94,4.62,4.26],["cofrare","mp",17,308.8,284.81],["piese","set",1,387.49,357.76],["beton","mc",5.28,256.7,236.76]]},{"id":"F5","cap":"VI","nume":"Transformatoare de curent 110 kV","buc":3,"dims":"talpă 1,30 x 1,30 x 1,00 m + stâlp 0,90 x 0,90 x 1,25 m","ctr":"c269","pretADC":4000,"pretSub":1800,"pondTalpa":0.6253,"piese":"carcasă cu 4 buloane de ancoraj M24","mc":[1.69,1.01],"turn":["Turnare talpă","Turnare cuzineți"],"linii":[["armare","kg",110.13,4.62,4],["cofrare","mp",9.7,308.8,269.4],["piese","set",1,387.49,341.5],["beton","mc",2.7,256.7,224]]},{"id":"F6","cap":"VII","nume":"Separator borne, descărcătoare și coborâre în cablu","buc":2,"dims":"talpă 1,30 x 1,30 x 1,00 m + stâlp 0,90 x 0,90 x 1,25 m","ctr":"c269","pretADC":4000,"pretSub":1800,"pondTalpa":0.6253,"piese":"carcasă cu 4 buloane de ancoraj M24","mc":[1.69,1.01],"turn":["Turnare talpă","Turnare cuzineți"],"linii":[["armare","kg",110.13,4.62,4],["cofrare","mp",9.7,308.8,269.4],["piese","set",1,387.49,341.5],["beton","mc",2.7,256.7,224]]},{"id":"F7","cap":"VIII","nume":"Cutii de cleme","buc":2,"ctr":"c269","dims":"radier 1,30 x 0,95 x 0,40 m + 2 pereți 0,40 x 0,95 x 1,90 m","pretADC":4000,"pretSub":1800,"pondTalpa":0.2549,"piese":"2 platbande oțel lat 80x5, L = 0,90 m","mc":[0.49,1.44],"turn":["Turnare radier","Turnare pereți"],"linii":[["armare","kg",106.4,4.62,3.62],["cofrare","mp",12.06,308.8,242.14],["piese","set",1,387.49,304.1],["beton","mc",1.94,256.7,201.3]]},{"id":"PT","eticheta":"Paratrăsnet","nume":"Fundații paratrăsnet","buc":5,"dims":"bloc 1,70 x 1,70 x 1,60 m","ctr":"c252","pretADC":4000,"pretSub":1800,"pondTalpa":0,"piese":"bază stâlp paratrăsnet","mc":[0,4.62],"turn":["","Turnare beton"],"faze":["armare","cofrare","piese","cuzinet"],"linii":[["armare","kg",666,4.27,2.41],["cofrare","mp",10.88,283.75,160.5],["piese","set",1,51.83,32.3],["beton","mc",4.62,235.87,133.42]]},{"id":"CCTV","eticheta":"CCTV","nume":"Fundații CCTV","buc":3,"dims":"bloc 0,80 x 0,80 x 1,20 m","ctr":"c252","pretADC":4000,"pretSub":1800,"pondTalpa":0,"piese":"dispozitiv de rezemare stâlp CCTV și țeavă de trecere cabluri","mc":[0,0.77],"turn":["","Turnare beton"],"faze":["armare","cofrare","piese","cuzinet"],"linii":[["armare","kg",25.22,4.27,11.95],["cofrare","mp",3.84,283.75,793.31],["piese","set",1,51.83,144.58],["beton","mc",0.77,235.87,659.39]]}],"situatii":true,"harta":{"w":810,"h":500,"grupuri":[[25,160,70,185],[125,80,70,345],[225,120,70,265],[315,120,70,265],[415,120,70,265],[525,30,70,460],[635,120,160,265]],"etichete":[[260,112,"Q1"],[350,112,"Q0"],[450,112,"T1"],[670,112,"T5"]],"fundatii":[{"id":"F2-4","tip":"F2","x":60,"y":220},{"id":"F2-5","tip":"F2","x":60,"y":300},{"id":"F1-1","tip":"F1","x":160,"y":140},{"id":"F1-2","tip":"F1","x":160,"y":220},{"id":"F1-3","tip":"F1","x":160,"y":300},{"id":"F1-7","tip":"F1","x":160,"y":380},{"id":"F3-1","tip":"F3","x":260,"y":180},{"id":"F3-2","tip":"F3","x":260,"y":340},{"id":"F4","tip":"F4","x":350,"y":260,"forma":"lung"},{"id":"F2-1","tip":"F2","x":450,"y":180},{"id":"F2-2","tip":"F2","x":450,"y":260},{"id":"F2-3","tip":"F2","x":450,"y":340},{"id":"F7-1","tip":"F7","x":560,"y":80},{"id":"F6-1","tip":"F6","x":560,"y":200},{"id":"F6-2","tip":"F6","x":560,"y":320},{"id":"F7-2","tip":"F7","x":560,"y":440},{"id":"F5-1","tip":"F5","x":670,"y":180},{"id":"F5-2","tip":"F5","x":670,"y":260},{"id":"F5-3","tip":"F5","x":670,"y":340},{"id":"F1-4","tip":"F1","x":760,"y":180},{"id":"F1-5","tip":"F1","x":760,"y":260},{"id":"F1-6","tip":"F1","x":760,"y":340}]}}'::jsonb)
on conflict (id) do nothing;

insert into cvr_tracker_cells (tracker_id, row_key, work_date, qty) values
  ('d1000000-0000-4000-8000-000000000002', 'f|F1|armare', null, 6),
  ('d1000000-0000-4000-8000-000000000002', 'f|F1|cofrare', null, 6),
  ('d1000000-0000-4000-8000-000000000002', 'f|F2|armare', null, 5),
  ('d1000000-0000-4000-8000-000000000002', 'f|F2|cofrare', null, 5),
  ('d1000000-0000-4000-8000-000000000002', 'f|F3|armare', null, 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F3|cofrare', null, 4),
  ('d1000000-0000-4000-8000-000000000002', 'f|F4|armare', null, 1),
  ('d1000000-0000-4000-8000-000000000002', 'f|F4|cofrare', null, 1),
  ('d1000000-0000-4000-8000-000000000002', 'f|F5|armare', null, 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|F5|cofrare', null, 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|F6|armare', null, 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F6|cofrare', null, 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F7|armare', null, 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F7|cofrare', null, 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F1|talpa', '2026-10-22', 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|F5|talpa', '2026-10-22', 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|F6|talpa', '2026-10-22', 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F2|talpa', '2026-10-27', 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|F4|talpa', '2026-10-27', 1),
  ('d1000000-0000-4000-8000-000000000002', 'f|F7|talpa', '2026-10-27', 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F3|armare', '2026-11-16', 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F3|piese', '2026-11-16', 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|F3|talpa', '2026-11-16', 2),
  ('d1000000-0000-4000-8000-000000000002', 'f|PT|armare', null, 5),
  ('d1000000-0000-4000-8000-000000000002', 'f|PT|cofrare', null, 5),
  ('d1000000-0000-4000-8000-000000000002', 'f|PT|piese', null, 5),
  ('d1000000-0000-4000-8000-000000000002', 'f|PT|cuzinet', null, 5),
  ('d1000000-0000-4000-8000-000000000002', 'f|CCTV|armare', '2026-11-16', 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|CCTV|cofrare', '2026-11-16', 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|CCTV|piese', '2026-11-16', 3),
  ('d1000000-0000-4000-8000-000000000002', 'f|CCTV|cuzinet', '2026-11-16', 3)
on conflict do nothing;

insert into cvr_measurements (tracker_id, party, nr, date_from, date_to, lines, manual) values
  ('d1000000-0000-4000-8000-000000000002', 'client', 1, '2026-10-01', '2026-10-30', '{"PT":5}'::jsonb, false),
  ('d1000000-0000-4000-8000-000000000002', 'client', 2, '2026-11-01', '2026-11-30', '{"CCTV":3}'::jsonb, false),
  ('d1000000-0000-4000-8000-000000000002', 'sub', 1, '2026-10-01', '2026-10-30', '{"F1":3,"F2":3,"F4":1,"PT":5}'::jsonb, true),
  ('d1000000-0000-4000-8000-000000000002', 'sub', 2, '2026-11-01', '2026-11-30', '{"CCTV":3}'::jsonb, false)
on conflict do nothing;

-- harta: starea de pornire din prototip (armare și cofrare peste tot, tălpile marcate pe plan)
insert into cvr_tracker_map (tracker_id, item_id, done) values
  ('d1000000-0000-4000-8000-000000000002', 'F2-4', '{armare,cofrare}'),
  ('d1000000-0000-4000-8000-000000000002', 'F2-5', '{armare,cofrare}'),
  ('d1000000-0000-4000-8000-000000000002', 'F1-1', '{armare,cofrare}'),
  ('d1000000-0000-4000-8000-000000000002', 'F1-2', '{armare,cofrare}'),
  ('d1000000-0000-4000-8000-000000000002', 'F1-3', '{armare,cofrare}'),
  ('d1000000-0000-4000-8000-000000000002', 'F1-7', '{armare,cofrare}'),
  ('d1000000-0000-4000-8000-000000000002', 'F3-1', '{armare,cofrare,piese,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F3-2', '{armare,cofrare,piese,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F4', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F2-1', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F2-2', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F2-3', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F7-1', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F6-1', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F6-2', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F7-2', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F5-1', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F5-2', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F5-3', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F1-4', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F1-5', '{armare,cofrare,talpa}'),
  ('d1000000-0000-4000-8000-000000000002', 'F1-6', '{armare,cofrare,talpa}')
on conflict do nothing;
