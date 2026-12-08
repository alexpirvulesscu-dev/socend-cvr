-- Copie de siguranță, 8 decembrie 2026.
-- Cele 19 taskuri și cele 14 livrabile șterse de migrarea 0039, exact cum erau.
-- Rulează acest fișier dacă vrei nivelul de taskuri înapoi. Valorile joburilor
-- (jobs.value, jobs.done_pct) rămân oricum, deci nu se pierde niciun ban.

insert into tasks (id, job_id, name, value, status, sort_order, planned_man_days, start_date, end_date, target_invoice_date) values
('360370ba-0802-469a-ac0c-7246da6f9a98','3939b8ca-24a7-4d04-8638-8314401f7077','TBC',1,'neinceput',1,null,null,null,null),
('528828df-8d11-4f06-8aab-f4b8a2e6f6dd','4c47d0de-5448-46fa-9e45-b3a958dda7b6','Armătură',0,'neinceput',1,null,null,null,null),
('36141c8d-fb9c-46ca-800e-6c9314fb83cf','4c47d0de-5448-46fa-9e45-b3a958dda7b6','Cofraj',0,'neinceput',2,null,null,null,null),
('71530cd7-2780-4dcc-b41d-134cdc8145ae','4c47d0de-5448-46fa-9e45-b3a958dda7b6','Turnare',0,'neinceput',3,null,null,null,null),
('73ba2446-59f3-433e-bbac-4db107decfc3','6117a50b-2983-4a4d-a4ba-b0c1e7a1f0b6','Armătură',0,'neinceput',1,null,null,null,null),
('b020170f-b0c8-432b-99b9-d6fbaec3e134','6117a50b-2983-4a4d-a4ba-b0c1e7a1f0b6','Cofraj',0,'neinceput',2,null,null,null,null),
('d597933c-6fd5-4401-b63a-d6d530a73178','6117a50b-2983-4a4d-a4ba-b0c1e7a1f0b6','Turnare',0,'neinceput',3,null,null,null,null),
('c5915519-a408-46f8-9165-ba17400a4905','67b01381-c9fa-41c1-850e-f7e04c504df6','Conectări',0,'in_lucru',1,null,null,null,null),
('d3528ed7-0e0b-4042-988a-328e80c902fe','67b01381-c9fa-41c1-850e-f7e04c504df6','Refaceri',0,'neinceput',2,null,null,null,null),
('fcfca040-bc91-4e03-9402-3d215abe1280','67b01381-c9fa-41c1-850e-f7e04c504df6','Demontare provizorat',0,'neinceput',3,null,null,null,null),
('a7c87c59-a6b1-4143-addd-404eff57870c','8b9b357b-f920-4018-a169-9c6321a5e49e','Rosturi umede',76000,'neinceput',1,65.22,'2026-08-11','2026-08-31','2026-09-04'),
('e993931d-975b-4ec7-a4c9-b3360f08486f','8b9b357b-f920-4018-a169-9c6321a5e49e','Rosturi uscate — muchii',62193.75,'neinceput',2,53.78,'2026-08-14','2026-08-31','2026-09-04'),
('2e21e7b5-1f97-48a4-9d3f-7f4e1aacbfd5','8b9b357b-f920-4018-a169-9c6321a5e49e','Rosturi uscate — șorț',20011.15,'neinceput',3,18.46,'2026-08-14','2026-08-31','2026-09-04'),
('746cf9a9-a1d8-4e38-83af-7cb785aab872','b353b181-69fc-46d6-9e22-ffc54ef9397c','Radier',7050,'neinceput',1,null,null,null,null),
('d76ff684-5037-4991-bd37-eed31b49d672','c0dcbb0e-2021-4063-b50e-9def118fb296','Provizorat',0,'in_lucru',1,null,null,null,null),
('91c01f9a-a1e3-4acc-bc58-a286edd994fb','c0dcbb0e-2021-4063-b50e-9def118fb296','Fir nou',0,'neinceput',2,null,null,null,null),
('c8e7bf3f-1e82-4eb3-ae00-92f93db5889d','c0dcbb0e-2021-4063-b50e-9def118fb296','Conectări',0,'neinceput',3,null,null,null,null),
('9bcc5ec3-ff13-442e-af6b-073ce5644b82','c0dcbb0e-2021-4063-b50e-9def118fb296','Refaceri',0,'neinceput',4,null,null,null,null),
('eefe1fef-21f6-405d-8442-c74fc45d15c3','c0dcbb0e-2021-4063-b50e-9def118fb296','Demontare provizorat',0,'neinceput',5,null,null,null,null);

insert into deliverables (id, task_id, name, um, qty_total, qty_done, weight, sort_order, planned_man_days) values
('1e98c430-a43d-4ad4-b570-6b2ef762eaa6','360370ba-0802-469a-ac0c-7246da6f9a98','TBC','m',100,0,100,1,12),
('97080e9f-dd1b-4262-99e9-d4e58c82b853','a7c87c59-a6b1-4143-addd-404eff57870c','Pregătirea suprafeței','buc',12,0,30.96,1,23.3),
('8a656f4a-9b06-469c-bb81-a79113eb8359','a7c87c59-a6b1-4143-addd-404eff57870c','Repararea muchiilor','buc',12,0,24.47,2,14.23),
('5759540b-b3c3-484d-8109-fe97ea6478fb','a7c87c59-a6b1-4143-addd-404eff57870c','Confecționarea șorțului','buc',12,0,4.88,3,2.79),
('c9944a51-bcd3-4e64-93e6-a93d15fe0e8a','a7c87c59-a6b1-4143-addd-404eff57870c','Montarea șorțului + verificări','buc',12,0,39.69,4,24.9),
('695f1be4-c975-4917-95af-1362dd41f12d','e993931d-975b-4ec7-a4c9-b3360f08486f','Buciardarea muchiilor','buc',18,0,56.74,1,34.95),
('99a210c2-983d-444f-93b5-872df3519810','e993931d-975b-4ec7-a4c9-b3360f08486f','Repararea muchiilor','buc',18,0,43.26,2,18.83),
('bb51faa9-9a99-46a3-bf74-0b22cfa67472','2e21e7b5-1f97-48a4-9d3f-7f4e1aacbfd5','Confecționarea șorțului','buc',6,0,9.27,1,1.4),
('2a971e64-00db-4e59-af88-653c5f50f597','2e21e7b5-1f97-48a4-9d3f-7f4e1aacbfd5','Montarea șorțului + verificări','buc',6,0,90.73,2,17.06),
('95c27b08-03a4-481e-a988-61dda56f967c','746cf9a9-a1d8-4e38-83af-7cb785aab872','Armatura Radier','kg',2000,0,100,1,null),
('8f99444e-a9b1-41a4-8bda-467ce987f3f8','d76ff684-5037-4991-bd37-eed31b49d672','Sudat țeavă','ml',700,700,40,1,null),
('d7ee42f0-1380-4fef-9618-a927d891dc0b','d76ff684-5037-4991-bd37-eed31b49d672','Traversări pietonale','buc',12,12,30,2,null),
('d0d9743f-6192-4e41-a4f4-133b16c4fbde','d76ff684-5037-4991-bd37-eed31b49d672','Traversări de stradă','buc',6,6,30,3,null),
('46dff398-5b83-49cc-a5bf-3a6b2db8943a','d76ff684-5037-4991-bd37-eed31b49d672','Cuplare','buc',2,0,0,4,30);
