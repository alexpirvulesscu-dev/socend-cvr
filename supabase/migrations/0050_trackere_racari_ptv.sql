-- 0050: încă două trackere, după fișierele lui Alex din 18.12.2026.
--  1. Fundații echipamente 110 kV, BESS Răcari (kind 'fundatii', ca la Potlogi): job nou în
--     proiectul Bess Răcari, 12 x R2 + 1 x R5 = 63.000 lei ADC / 28.000 lei Rofcons.
--     Contractul proiectului crește de la 7.050 la 70.050 lei. Pornește gol, din 17.12.2026.
--  2. PT Tudor Vladimirescu, Termoficare București (kind 'traseu', ca la Peștișani): pe jobul
--     existent, 7 secțiuni + 3 lucrări separate, fără bani. Secțiunile 1 și 2 sunt terminate
--     înainte de tracker și nu sunt măsurate: lungimea rămâne goală până o scrie cineva din Hartă.
-- Singura schimbare de structură: cvr_tracker_segments.length_m poate fi gol (secțiune nemăsurată).
--
-- Înapoi:
--   delete from cvr_trackers where id in ('d1000000-0000-4000-8000-000000000005', 'd1000000-0000-4000-8000-000000000006');
--   delete from jobs where id = 'e1000000-0000-4000-8000-000000000004';
--   update projects set contract_value = 7050 where id = 'a27a2f03-8ce1-4ba6-b73d-39ac7f59f9d9';
--   alter table cvr_tracker_segments drop constraint cvr_tracker_segments_length_m_check;
--   alter table cvr_tracker_segments add constraint cvr_tracker_segments_length_m_check check (length_m > 0);
--   alter table cvr_tracker_segments alter column length_m set not null;

alter table cvr_tracker_segments alter column length_m drop not null;
alter table cvr_tracker_segments drop constraint if exists cvr_tracker_segments_length_m_check;
alter table cvr_tracker_segments add constraint cvr_tracker_segments_length_m_check check (length_m is null or length_m > 0);

-- ── 1. Răcari ──────────────────────────────────────────────────────────────
insert into jobs (id, project_id, name, start_date, end_date, sort_order, value, done_pct)
values ('e1000000-0000-4000-8000-000000000004', 'a27a2f03-8ce1-4ba6-b73d-39ac7f59f9d9', 'Fundații echipamente 110 kV', '2026-12-17', '2027-01-31', 2, 63000, 0)
on conflict (id) do nothing;
update projects set contract_value = 70050 where id = 'a27a2f03-8ce1-4ba6-b73d-39ac7f59f9d9' and contract_value = 7050;

insert into cvr_trackers (id, project_id, job_id, kind, name, subtitle, config) values
('d1000000-0000-4000-8000-000000000005', 'a27a2f03-8ce1-4ba6-b73d-39ac7f59f9d9', 'e1000000-0000-4000-8000-000000000004', 'fundatii',
 'Fundații echipamente 110 kV', 'Stație BESS Răcari', $j${
  "proiect": "Stație BESS Răcari", "job": "Fundații echipamente 110 kV", "client": "ADC", "sub": "ROFCONS S.R.L.",
  "contracteSub": {"c1": ""}, "start": "2026-12-17", "situatii": true,
  "regulaSub": {"talpa": 0.5, "cuzinet": 0.5},
  "oferte": [{"fisier": "ADC - Oferta Fundatii Racari.xlsx", "ce": "Fundații echipamente 110 kV, planșele 2/R și 5/R"}],
  "semnaturi": {"sub": "Florin Raducanu", "socend": ["Pirvulescu Alexandru", "Mihai Gorgota"], "adc": "Alexandru Papuc"},
  "faze": ["armare", "cofrare", "piese", "talpa", "cuzinet"],
  "tipuri": [
    {"id": "R2", "cap": "I", "nume": "Descărcătoare 110 kV", "buc": 12, "ctr": "c1",
     "dims": "talpă 1,30 x 1,30 x 1,00 m + stâlp 0,90 x 0,90 x 1,30 m", "pretADC": 4500, "pretSub": 2000,
     "piese": "carcasă cu 4 buloane de ancoraj M24", "kg": null, "mp": 9.88, "mc": [1.69, 1.05], "turn": ["Turnare talpă", "Turnare cuzineți"]},
    {"id": "R5", "cap": "II", "nume": "Întrerupător 110 kV", "buc": 1, "ctr": "c1",
     "dims": "talpă 3,73 x 1,20 x 0,75 m + 2 stâlpi 0,80 x 0,80 x 1,55 m", "pretADC": 9000, "pretSub": 4000,
     "piese": "2 carcase cu câte 4 buloane de ancoraj M27", "kg": null, "mp": 17.32, "mc": [3.36, 1.98], "turn": ["Turnare talpă", "Turnare cuzineți"]}
  ],
  "harta": {"w": 810, "h": 420,
    "grupuri": [[170, 30, 70, 365], [270, 30, 70, 265], [350, 70, 70, 185], [460, 30, 70, 225], [570, 30, 70, 265]],
    "etichete": [],
    "fundatii": [
      {"id": "R2-1", "tip": "R2", "x": 205, "y": 90}, {"id": "R2-2", "tip": "R2", "x": 205, "y": 170},
      {"id": "R2-3", "tip": "R2", "x": 205, "y": 250}, {"id": "R2-4", "tip": "R2", "x": 205, "y": 350},
      {"id": "R2-5", "tip": "R2", "x": 305, "y": 90}, {"id": "R2-6", "tip": "R2", "x": 305, "y": 170},
      {"id": "R2-7", "tip": "R2", "x": 305, "y": 250},
      {"id": "R5", "tip": "R5", "x": 385, "y": 170, "forma": "lung"},
      {"id": "R2-8", "tip": "R2", "x": 495, "y": 90}, {"id": "R2-9", "tip": "R2", "x": 495, "y": 210},
      {"id": "R2-10", "tip": "R2", "x": 605, "y": 90}, {"id": "R2-11", "tip": "R2", "x": 605, "y": 170},
      {"id": "R2-12", "tip": "R2", "x": 605, "y": 250}
    ]}
 }$j$::jsonb),
-- ── 2. PT Tudor Vladimirescu ───────────────────────────────────────────────
('d1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000001', 'ca9d74a7-d6b9-49a3-8849-c8f3e1a583e9', 'traseu',
 'PT Tudor Vladimirescu, PT până la Magistrală', 'Înlocuire conducte DN100 + provizorat', $j${
  "v": 2, "unit": "m", "start": "2026-10-14", "harta": "ptv", "numbered": true, "ptsLabel": "Lucrări separate",
  "types": [
    {"id": "a", "label": "Racord, fără provizorat", "short": "fără provizorat", "color": "#9AA0A8"},
    {"id": "b", "label": "Cu provizorat", "short": "cu provizorat", "color": "#8B5CF6"},
    {"id": "c", "label": "Cu provizorat și țeavă DN500", "short": "provizorat + DN500", "color": "#2456B8"}
  ],
  "stages": [
    {"id": "prov_m", "label": "Montare provizorat", "unit": "ml"},
    {"id": "dn500", "label": "Demontare țeavă DN500", "unit": "ml"},
    {"id": "racord", "label": "Demontare țeavă veche racord", "unit": "ml"},
    {"id": "teava", "label": "Montaj țeavă nouă (pe traseu)", "unit": "ml"},
    {"id": "prov_d", "label": "Demontare provizorat", "unit": "ml"}
  ],
  "stagesByType": {
    "a": ["racord", "teava"],
    "b": ["prov_m", "racord", "teava", "prov_d"],
    "c": ["prov_m", "dn500", "racord", "teava", "prov_d"]
  }
 }$j$::jsonb)
on conflict (id) do nothing;

insert into cvr_tracker_segments (tracker_id, code, from_pt, to_pt, part, parts, length_m, kind, note, sort_order) values
('d1000000-0000-4000-8000-000000000006', 's1', 'PT', 'cot', 0, 1, null, 'a', null, 1),
('d1000000-0000-4000-8000-000000000006', 's2', 'Cot', 'perete bloc', 0, 1, null, 'a', null, 2),
('d1000000-0000-4000-8000-000000000006', 's3', 'Perete bloc', 'cămin CT1', 0, 1, 16, 'b', 'Arcade', 3),
('d1000000-0000-4000-8000-000000000006', 's4', 'Cămin CT1', 'gură de vizitare', 0, 1, 40, 'c', null, 4),
('d1000000-0000-4000-8000-000000000006', 's5', 'Gură de vizitare', 'cămin CT2', 0, 1, 40, 'c', null, 5),
('d1000000-0000-4000-8000-000000000006', 's6', 'Cămin CT2', 'cămin C3', 0, 1, 22, 'c', null, 6),
('d1000000-0000-4000-8000-000000000006', 's7', 'Cămin C3', 'Magistrală', 0, 1, 18, 'c', null, 7)
on conflict (tracker_id, code) do nothing;

insert into cvr_tracker_points (tracker_id, code, name, status, sort_order) values
('d1000000-0000-4000-8000-000000000006', 'p1', 'Racordare provizorat', 'ns', 1),
('d1000000-0000-4000-8000-000000000006', 'p2', 'Racordare la magistrală', 'ns', 2),
('d1000000-0000-4000-8000-000000000006', 'p3', 'Refaceri unde s-a săpat', 'ns', 3)
on conflict (tracker_id, code) do nothing;

-- secțiunile 1 și 2: terminate înainte de tracker, nemăsurate (1 = gata)
insert into cvr_tracker_cells (tracker_id, row_key, work_date, qty)
select 'd1000000-0000-4000-8000-000000000006', k, null, 1
from unnest(array['w|s1|racord', 'w|s1|teava', 'w|s2|racord', 'w|s2|teava']) as k
where not exists (select 1 from cvr_tracker_cells c where c.tracker_id = 'd1000000-0000-4000-8000-000000000006' and c.row_key = k);
