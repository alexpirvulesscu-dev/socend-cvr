-- 0042: „Alimentare cu apă Tg Jiu" devine un proiect cu 2 joburi: Peștișani și Sușița.
-- Alex, 08.12.2026: „Elsaco - Alimentare cu apa Tg Jiu must be a project. Inside it, the two jobs
-- named simply Peștișani and Sușița." Orele din Pontaj se mută (Alex: „Move them"), nu se șterge
-- niciun rând de pontaj.
--
-- Efecte în afara CVR, știute:
--   * Redenumirea proiectului trece și în P&L (declanșatorul cvr_sync_pnl_proiect): proiectul P&L
--     „Alimentare cu apă Peștișani" și plățile/încasările lui primesc numele nou.
--   * Proiectul Sușița rămâne gol și se șterge. În P&L „Sușița" are o plată, deci devine doar
--     inactiv (cvr_close_pnl_proiect), nu dispare.
--
-- Pentru a reveni (joburile noi au id-uri fixe, deci rândurile mutate se găsesc ușor):
--   insert into projects (id, name, client) values ('ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d', 'Sușița', 'Elsaco');
--   update pontaj_timesheets  set project_id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d', job_id = null where job_id = 'e1000000-0000-4000-8000-000000000002';
--   update pontaj_assignments set project_id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d', job_id = null where job_id = 'e1000000-0000-4000-8000-000000000002';
--   update pontaj_timesheets  set job_id = null where job_id = 'e1000000-0000-4000-8000-000000000001';
--   update pontaj_assignments set job_id = null where job_id = 'e1000000-0000-4000-8000-000000000001';

update projects set name = 'Alimentare cu apă Tg Jiu'
 where id = '2b68da1e-7f39-4252-9ddf-b235a30c09da';

-- datele: prima zi din Pontaj; finalul = estimarea trackerului (Peștișani), sfârșitul anului (Sușița)
insert into jobs (id, project_id, name, sort_order, start_date, end_date) values
  ('e1000000-0000-4000-8000-000000000001', '2b68da1e-7f39-4252-9ddf-b235a30c09da', 'Peștișani', 1, '2026-04-01', '2026-12-16'),
  ('e1000000-0000-4000-8000-000000000002', '2b68da1e-7f39-4252-9ddf-b235a30c09da', 'Sușița',    2, '2026-09-15', '2026-12-31')
on conflict (id) do nothing;

-- orele de la Peștișani primesc jobul Peștișani
update pontaj_timesheets  set job_id = 'e1000000-0000-4000-8000-000000000001'
 where project_id = '2b68da1e-7f39-4252-9ddf-b235a30c09da' and job_id is null;
update pontaj_assignments set job_id = 'e1000000-0000-4000-8000-000000000001'
 where project_id = '2b68da1e-7f39-4252-9ddf-b235a30c09da' and job_id is null;

-- orele de la Sușița trec pe Tg Jiu, jobul Sușița
update pontaj_timesheets  set project_id = '2b68da1e-7f39-4252-9ddf-b235a30c09da', job_id = 'e1000000-0000-4000-8000-000000000002'
 where project_id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d';
update pontaj_assignments set project_id = '2b68da1e-7f39-4252-9ddf-b235a30c09da', job_id = 'e1000000-0000-4000-8000-000000000002'
 where project_id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d';
update pontaj_fleet_assignments set project_id = '2b68da1e-7f39-4252-9ddf-b235a30c09da'
 where project_id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d';

-- trackerul Peștișani aparține jobului Peștișani
update cvr_trackers set job_id = 'e1000000-0000-4000-8000-000000000001'
 where id = 'd1000000-0000-4000-8000-000000000001';

-- proiectul Sușița e gol acum
delete from projects where id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d'
  and not exists (select 1 from pontaj_timesheets  where project_id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d')
  and not exists (select 1 from pontaj_assignments where project_id = 'ec3b21ee-89ac-4cdb-9f31-ba8baad6f95d');
