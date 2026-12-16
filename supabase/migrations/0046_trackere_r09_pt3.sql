-- 0046: încă două trackere.
--  1. R09-R18 BESS Potlogi (kind 'pozitii'): job nou în proiectul Potlogi, 213.797,92 lei;
--     contractul proiectului crește de la 128.000 la 341.797,92 lei. Pornește gol.
--  2. PT2 + PT3 Termoficare București (kind 'zone'): 91 de lucrări pe 18 zone,
--     copiate din trackerul vechi, cu ziua în care s-au terminat și cele 2 note.
-- Singura schimbare de structură: cvr_tracker_points primește coloana extra (aditivă).
-- Rânduri în grilă: z|<cod> = 1 în ziua în care lucrarea s-a terminat; m|M3 = lungimea tronsonului.
--
-- Înapoi:
--   delete from cvr_trackers where id in ('d1000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000004');
--   delete from jobs where id = 'e1000000-0000-4000-8000-000000000003';
--   update projects set contract_value = 128000 where id = 'ec5798a6-dbed-4db9-9b2a-0fdd79abdb6b';
--   alter table cvr_tracker_points drop column extra;

alter table cvr_tracker_points add column if not exists extra boolean not null default false;

insert into jobs (id, project_id, name, start_date, end_date, sort_order, value, done_pct)
values ('e1000000-0000-4000-8000-000000000003', 'ec5798a6-dbed-4db9-9b2a-0fdd79abdb6b', 'Fundații clădire de comandă, clădire DEER, grup electrogen și trotuar (R09–R18)', '2026-12-01', '2027-01-31', 2, 213797.92, 0)
on conflict (id) do nothing;
update projects set contract_value = 341797.92 where id = 'ec5798a6-dbed-4db9-9b2a-0fdd79abdb6b';

insert into cvr_trackers (id, project_id, job_id, kind, name, subtitle, config) values
('d1000000-0000-4000-8000-000000000003', 'ec5798a6-dbed-4db9-9b2a-0fdd79abdb6b', 'e1000000-0000-4000-8000-000000000003', 'pozitii', 'Fundații clădire de comandă, clădire DEER, grup electrogen și trotuar (R09–R18)', 'Planșe R09–R18', '{"proiect": "Stație BESS Potlogi", "job": "Fundații clădire de comandă, clădire DEER, grup electrogen și trotuar (R09–R18)", "client": "ADC", "sub": "ROFCONS S.R.L.", "contractSub": "", "start": "2026-12-01", "oferte": [{"fisier": "ADC - Oferta BESS Potlogi Fundatii R09-R18 Ferma + Regie.xlsx", "ce": "Execuție fundații, planșe R09–R18"}], "semnaturi": {"sub": "Florin Raducanu", "socend": ["Pirvulescu Alexandru", "Mihai Gorgota"], "adc": "Alexandru Papuc"}, "feluri": [["egal", "Egalizare"], ["cofraj", "Cofraj"], ["arm", "Armătură"], ["beton", "Beton"]], "situatii": true, "capitole": [{"id": "C2", "nr": 2, "nume": "Fundații clădire de comandă", "plan": "R09–R14", "linii": [{"id": "C2L1", "fel": "egal", "scurt": "Beton de egalizare C12/15", "um": "mc", "cant": 14, "pu": 221.38, "puSub": 70, "den": "Punere în operă beton de egalizare C12/15, grosime 10 cm, sub fundații și radier, inclusiv nivelare"}, {"id": "C2L2", "fel": "cofraj", "scurt": "Cofraje", "um": "mp", "cant": 306.422, "pu": 327, "puSub": 140, "den": "Cofraje din panouri refolosibile pentru fundații izolate, stâlpi, radier, pereți cuve, grinzi de fundare și margine placă, inclusiv montare, sprijiniri, decofrare și curățire"}, {"id": "C2L3", "fel": "arm", "scurt": "Armătură", "um": "kg", "cant": 6638.35, "pu": 4.7, "puSub": 2.5, "den": "Montaj armătură din oțel beton fasonat și plase sudate în fundații, radier, pereți cuve, grinzi de fundare și placa pe sol, inclusiv distanțieri și legături"}, {"id": "C2L4", "fel": "beton", "scurt": "Beton C30/37 XC2", "um": "mc", "cant": 69.087, "pu": 258.19, "puSub": 70, "den": "Punere în operă beton C30/37 XC2 în fundații, stâlpi, radier, pereți cuve, grinzi de fundare și placa pe sol, turnat cu pompa, inclusiv vibrare, finisare și protecție"}]}, {"id": "C3", "nr": 3, "nume": "Fundații clădire de comandă DEER", "plan": "R15–R17", "linii": [{"id": "C3L1", "fel": "egal", "scurt": "Beton de egalizare C12/15", "um": "mc", "cant": 1.431, "pu": 221.38, "puSub": 70, "den": "Punere în operă beton de egalizare C12/15, grosime 10 cm, sub fundații și radier, inclusiv nivelare"}, {"id": "C3L2", "fel": "cofraj", "scurt": "Cofraje", "um": "mp", "cant": 114.73, "pu": 311.7, "puSub": 140, "den": "Cofraje din panouri refolosibile pentru fundații izolate, stâlpi, grinzi de fundare, cămin de racordare și margine placă, inclusiv montare, sprijiniri, decofrare și curățire"}, {"id": "C3L3", "fel": "arm", "scurt": "Armătură", "um": "kg", "cant": 2583.638, "pu": 4.7, "puSub": 2.5, "den": "Montaj armătură din oțel beton fasonat și plase sudate în fundații izolate, grinzi de fundare, cămin de racordare și placa pe sol, inclusiv distanțieri și legături"}, {"id": "C3L4", "fel": "beton", "scurt": "Beton C30/37 XC2", "um": "mc", "cant": 28.344, "pu": 258.19, "puSub": 70, "den": "Punere în operă beton C30/37 XC2 în fundații izolate, stâlpi, grinzi de fundare, cămin de racordare și placa pe sol, turnat cu pompa, inclusiv vibrare, finisare și protecție"}]}, {"id": "C4", "nr": 4, "nume": "Placă grup electrogen", "plan": "R18", "linii": [{"id": "C4L1", "fel": "cofraj", "scurt": "Cofraj de margine", "um": "mp", "cant": 2.2, "pu": 311.7, "puSub": 140, "den": "Cofraj de margine pentru placa grupului electrogen, h = 20 cm"}, {"id": "C4L2", "fel": "arm", "scurt": "Armătură BST500S", "um": "kg", "cant": 32.63, "pu": 4.7, "puSub": 2.5, "den": "Montaj armătură din oțel beton fasonat BST500S în placa grupului electrogen"}, {"id": "C4L3", "fel": "beton", "scurt": "Beton C25/30", "um": "mc", "cant": 1.2, "pu": 258.19, "puSub": 70, "den": "Punere în operă beton C25/30 în placa grupului electrogen, inclusiv vibrare și finisare de suprafață"}]}, {"id": "C5", "nr": 5, "nume": "Trotuar de gardă", "plan": "", "linii": [{"id": "C5L1", "fel": "cofraj", "scurt": "Cofraj de margine", "um": "mp", "cant": 9.464, "pu": 311.7, "puSub": 140, "den": "Cofraj de margine pentru trotuarul de gardă, h = 10 cm, inclusiv montare, decofrare și curățire"}, {"id": "C5L2", "fel": "beton", "scurt": "Beton trotuar", "um": "mc", "cant": 7.059, "pu": 258.19, "puSub": 70, "den": "Punere în operă beton în trotuar de gardă, lățime 80 cm, grosime 10 cm, pantă 2% spre exterior, inclusiv rosturi transversale la 2 m, rost de dilatare față de soclu și finisare de suprafață"}]}]}'::jsonb),
('d1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000001', 'c0dcbb0e-2021-4063-b50e-9def118fb296', 'zone', 'PT2 + PT3', 'Magistrală → PT3 → PT2', '{"titlu": "Magistrală → PT3 → PT2", "start": "2026-11-12", "harta": "pt3", "zone": [{"id": "rac-mag", "name": "Racord Magistrală"}, {"id": "p1-c1", "name": "Copca 1"}, {"id": "p1-s1", "name": "Săpătură liră 1"}, {"id": "p1-cv", "name": "Cămin vane PT3"}, {"id": "rac-pt3", "name": "Racord PT3"}, {"id": "p2-c2", "name": "Copca 2"}, {"id": "p2-c3", "name": "Copca 3"}, {"id": "p2-s1", "name": "Săpătura 1"}, {"id": "p2-s2", "name": "Săpătura 2 (liră)"}, {"id": "p2-c4", "name": "Copca 4"}, {"id": "p2-c5", "name": "Copca 5"}, {"id": "p2-c6", "name": "Copca 6"}, {"id": "p2-c7", "name": "Copca 7"}, {"id": "p2-cap8", "name": "Capac lângă C8"}, {"id": "p2-c8", "name": "Copca 8"}, {"id": "p2-c9", "name": "Copca 9"}, {"id": "rac-pt2", "name": "PT2 racord + capace"}, {"id": "gen", "name": "Provizorat"}]}'::jsonb)
on conflict (id) do nothing;

insert into cvr_tracker_points (tracker_id, code, name, location, status, extra, sort_order) values
('d1000000-0000-4000-8000-000000000004', 'p1-c1-1', 'Umplutură nisip', 'p1-c1', 'ns', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p1-c1-2', 'Umplutură pământ', 'p1-c1', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p1-c1-3', 'Cămin de executat (1 buc)', 'p1-c1', 'ns', true, 3),
('d1000000-0000-4000-8000-000000000004', 'p1-c1-xmwepxlkr', 'Taiere provizorat', 'p1-c1', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p1-c1-xmweu1wtg', 'Zidarie Arcada (1 buc)', 'p1-c1', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p1-cv-1', 'Vane', 'p1-cv', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p1-cv-2', 'Teuri', 'p1-cv', 'done', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p1-cv-3', 'Coturi', 'p1-cv', 'done', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p1-cv-xmweqhsvb', 'Reparatie Camin cu adeziv', 'p1-cv', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p1-cv-xmweqhx44', 'Curatenie', 'p1-cv', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p1-cv-xmweqise3', 'Inlocuire Capac Carosabil (2 capace)', 'p1-cv', 'ns', false, 6),
('d1000000-0000-4000-8000-000000000004', 'p1-cv-xmweqm4si', 'Montaj Scara', 'p1-cv', 'ns', false, 7),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-1', 'Punct fix DN150', 'p1-s1', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-2', 'Umplutură nisip', 'p1-s1', 'done', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-3', 'Umplutură balast', 'p1-s1', 'done', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-4', 'Beton', 'p1-s1', 'ns', false, 6),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-5', 'Borduri', 'p1-s1', 'done', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-6', 'Asfalt', 'p1-s1', 'ns', false, 7),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-xmweu106p', 'Zidarie Arcada (2 buc)', 'p1-s1', 'done', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p1-s1-xmxa25f91', 'Montare Gard', 'p1-s1', 'ns', false, 8),
('d1000000-0000-4000-8000-000000000004', 'p2-c2-1', 'Umplutură nisip', 'p2-c2', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c2-2', 'Umplutură balast', 'p2-c2', 'done', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c2-3', 'Beton', 'p2-c2', 'done', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c2-4', 'Asfalt', 'p2-c2', 'done', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p2-c2-5', 'Montare borduri', 'p2-c2', 'done', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p2-c2-xmwer5ijj', 'Refacere gard metalic (8m)', 'p2-c2', 'ns', false, 6),
('d1000000-0000-4000-8000-000000000004', 'p2-c3-1', 'Umplutură nisip', 'p2-c3', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c3-2', 'Umplutură pământ', 'p2-c3', 'done', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c3-3', 'Cămine de executat (2 buc)', 'p2-c3', 'done', true, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c4-1', 'Umplutură nisip', 'p2-c4', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c4-2', 'Umplutură pământ', 'p2-c4', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c4-3', 'Cămine de executat (2 buc)', 'p2-c4', 'done', true, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c5-1', 'Umplutură nisip', 'p2-c5', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c5-2', 'Umplutură balast', 'p2-c5', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c5-3', 'Beton', 'p2-c5', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c5-4', 'Asfalt', 'p2-c5', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p2-c5-xmweu0cm9', 'Zidarie Arcada (2 buc)', 'p2-c5', 'done', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p2-c6-1', 'Punct fix DN125', 'p2-c6', 'ns', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c6-2', 'Umplutură nisip', 'p2-c6', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c6-3', 'Umplutură balast', 'p2-c6', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c6-4', 'Beton', 'p2-c6', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p2-c6-5', 'Asfalt', 'p2-c6', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p2-c6-xmwetzxpy', 'Zidarie arcada(2 buc)', 'p2-c6', 'done', false, 6),
('d1000000-0000-4000-8000-000000000004', 'p2-c7-1', 'Umplutură nisip', 'p2-c7', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c7-2', 'Umplutură pământ', 'p2-c7', 'done', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c7-3', 'Cămin de executat (1 buc)', 'p2-c7', 'done', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c7-4', 'Borduri', 'p2-c7', 'done', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p2-c7-5', 'Beton', 'p2-c7', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p2-c7-xmwetz98u', 'Camin (1buc)', 'p2-c7', 'done', false, 6),
('d1000000-0000-4000-8000-000000000004', 'p2-c7-xmwetzi7a', 'Zidarie Arcada (1 buc)', 'p2-c7', 'done', false, 7),
('d1000000-0000-4000-8000-000000000004', 'p2-c8-1', 'Umplutură nisip', 'p2-c8', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c8-2', 'Umplutură pământ', 'p2-c8', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c8-xmwerofn4', 'Refacere gard metalic (6m)', 'p2-c8', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c9-1', 'Umplutură nisip', 'p2-c9', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-c9-2', 'Umplutură balast', 'p2-c9', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-c9-3', 'Beton', 'p2-c9', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-c9-4', 'Asfalt', 'p2-c9', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p2-c9-5', 'Borduri', 'p2-c9', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p2-cap8-1', 'Capac de înlocuit (1 buc)', 'p2-cap8', 'ns', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-s1-1', 'Umplutură nisip', 'p2-s1', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-s1-2', 'Umplutură pământ', 'p2-s1', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-s1-3', 'Beton', 'p2-s1', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-s1-xmwer511t', 'Remontare Gard metalic (30m)', 'p2-s1', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p2-s2-1', 'Manșoane (8 buc)', 'p2-s2', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'p2-s2-2', 'Umplutură nisip', 'p2-s2', 'done', false, 2),
('d1000000-0000-4000-8000-000000000004', 'p2-s2-3', 'Umplutură balast', 'p2-s2', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'p2-s2-4', 'Beton', 'p2-s2', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'p2-s2-5', 'Borduri', 'p2-s2', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'p2-s2-xmwerkqbj', 'Dezafectare conducta Principala DN150', 'p2-s2', 'ns', false, 6),
('d1000000-0000-4000-8000-000000000004', 'prov-M1', 'Provizorat M1', 'gen', 'ns', false, 1),
('d1000000-0000-4000-8000-000000000004', 'prov-M10', 'Provizorat M10', 'gen', 'ns', false, 10),
('d1000000-0000-4000-8000-000000000004', 'prov-M11', 'Provizorat M11', 'gen', 'ns', false, 11),
('d1000000-0000-4000-8000-000000000004', 'prov-M12', 'Provizorat M12', 'gen', 'ns', false, 12),
('d1000000-0000-4000-8000-000000000004', 'prov-M13', 'Provizorat M13', 'gen', 'ns', false, 13),
('d1000000-0000-4000-8000-000000000004', 'prov-M14', 'Provizorat M14', 'gen', 'ns', false, 14),
('d1000000-0000-4000-8000-000000000004', 'prov-M2', 'Provizorat M2', 'gen', 'ns', false, 2),
('d1000000-0000-4000-8000-000000000004', 'prov-M3', 'Provizorat M3', 'gen', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'prov-M4', 'Provizorat M4', 'gen', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'prov-M5', 'Provizorat M5', 'gen', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'prov-M6', 'Provizorat M6', 'gen', 'ns', false, 6),
('d1000000-0000-4000-8000-000000000004', 'prov-M7', 'Provizorat M7', 'gen', 'ns', false, 7),
('d1000000-0000-4000-8000-000000000004', 'prov-M8', 'Provizorat M8', 'gen', 'ns', false, 8),
('d1000000-0000-4000-8000-000000000004', 'prov-M9', 'Provizorat M9', 'gen', 'ns', false, 9),
('d1000000-0000-4000-8000-000000000004', 'rac-mag-1', 'Racordare tur + retur', 'rac-mag', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'rac-pt2-1', 'Racordare tur + retur', 'rac-pt2', 'done', false, 1),
('d1000000-0000-4000-8000-000000000004', 'rac-pt2-xmwerpgy0', 'Mansoane x 4 buc', 'rac-pt2', 'ns', false, 3),
('d1000000-0000-4000-8000-000000000004', 'rac-pt2-xmwerqdtv', 'Reparatie zidari PT(1mx1m)', 'rac-pt2', 'ns', false, 4),
('d1000000-0000-4000-8000-000000000004', 'rac-pt2-xmwerqqal', 'Reparatie adeziv in camin', 'rac-pt2', 'ns', false, 5),
('d1000000-0000-4000-8000-000000000004', 'rac-pt2-xmwerqtru', 'Montat Scara', 'rac-pt2', 'ns', false, 6),
('d1000000-0000-4000-8000-000000000004', 'rac-pt2-xmwersti1', 'Inlocuire Capac Carosabil (1 capac)', 'rac-pt2', 'ns', false, 7),
('d1000000-0000-4000-8000-000000000004', 'rac-pt3-1', 'Racordare tur + retur', 'rac-pt3', 'done', false, 1)
on conflict do nothing;

insert into cvr_tracker_cells (tracker_id, row_key, work_date, qty) values
('d1000000-0000-4000-8000-000000000004', 'z|p1-cv-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p1-cv-2', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p1-cv-3', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p1-s1-1', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p1-s1-2', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p1-s1-3', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p1-s1-5', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p1-s1-xmweu106p', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c2-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c2-2', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c2-3', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c2-4', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c2-5', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c3-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c3-2', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c3-3', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c4-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c4-3', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c5-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c5-xmweu0cm9', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c6-xmwetzxpy', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c7-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c7-2', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c7-3', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c7-4', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c7-xmwetz98u', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c7-xmwetzi7a', '2026-12-05', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c8-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-c9-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-s1-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-s2-1', '2026-11-12', 1),
('d1000000-0000-4000-8000-000000000004', 'z|p2-s2-2', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|rac-mag-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|rac-pt2-1', '2026-11-13', 1),
('d1000000-0000-4000-8000-000000000004', 'z|rac-pt3-1', '2026-11-13', 1)
on conflict do nothing;

insert into cvr_tracker_segment_notes (tracker_id, segment_code, note_date, body) values
('d1000000-0000-4000-8000-000000000004', 'p1-cv', '2026-11-13', 'Scara si capacele posibil sa fie lucrari aditionale. Trebuie sa discute Mihai cu Nea Nicu'),
('d1000000-0000-4000-8000-000000000004', 'p1-s1', '2026-11-13', 'Update 13 Noi - Se lucreaza la punctul fix');
