-- 0041 — Joburile primesc numele frumoase de pe vechea pagină Clienți.
--
-- Cardul pe care Alex l-a arătat ca model („EM Grup - CHE Vidraru") folosea
-- etichetele din cvr_client_items, nu numele brute ale joburilor. Pagina
-- Clienți a plecat, deci etichetele se mută pe joburi, în aceeași ordine.
-- Numele se văd și în Pontaj: sunt aceleași lucrări, scrise mai curat.

update jobs j set name = v.nume, sort_order = v.ordine
  from (values
    ('CHE Vidraru',           'Canal de Cabluri',      'Canal de cabluri',                      1),
    ('CHE Vidraru',           'Statie 10.5kV',         'Stația de 10,5 kV',                     2),
    ('CHE Vidraru',           'Betonare CS - Etapa 1', 'Betonare CS - Etapa 1',                 3),
    ('CHE Vidraru',           'Casa Vane Priza Apa',   'Fundațiile GF2 și Casa Vane Priza Apă', 4),
    ('Termoficare București', 'PT Tudor Vladimirescu', 'PT Tudor Vladimirescu',                 1),
    ('Termoficare București', 'PT2-PT3',               'PT2 + PT3',                             2),
    ('Termoficare București', 'PT10',                  'PT10',                                  3)
  ) as v(proiect, vechi, nume, ordine)
  join projects p on p.name = v.proiect
 where j.project_id = p.id and j.name = v.vechi;
