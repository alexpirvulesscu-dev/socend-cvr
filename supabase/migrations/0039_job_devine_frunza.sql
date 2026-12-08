-- 0039 — Proiect → Job, atât. Taskurile și livrabilele dispar.
--
-- Până acum valoarea și progresul unui job se adunau din taskurile lui, iar
-- taskul din livrabilele lui. Alex a cerut structura simplă: proiectul are
-- joburi și se oprește acolo. Ca să nu se piardă banii care stăteau pe taskuri,
-- jobul primește două coloane ale lui, umplute din taskurile de azi.
--
-- Pontajul NU pierde ore: pontaj_timesheets.task_id și pontaj_assignments.task_id
-- sunt ON DELETE SET NULL, iar legătura cu proiectul și cu jobul rămâne.
-- Copia taskurilor șterse: supabase/backups/0039 taskuri si livrabile.sql

alter table jobs add column if not exists value numeric not null default 0;
alter table jobs add column if not exists done_pct numeric not null default 0;

comment on column jobs.value is 'Valoarea contractată a jobului, lei.';
comment on column jobs.done_pct is 'Cât e executat din job, între 0 și 1.';

-- Valoarea = suma taskurilor. Procentul = EV / valoare, cu EV-ul calculat
-- exact ca în domain/kpi.ts (pondere × cantitate făcută / cantitate totală).
with task_pct as (
  select
    t.id,
    t.job_id,
    t.value,
    coalesce(
      (
        select sum(d.weight * coalesce(least(d.qty_done / nullif(d.qty_total, 0), 1), 0))
             / nullif(sum(d.weight), 0)
        from deliverables d
        where d.task_id = t.id
      ),
      0
    ) as pct
  from tasks t
),
roll as (
  select job_id, sum(value) as value, sum(value * pct) as ev
  from task_pct
  group by job_id
)
update jobs j
   set value = roll.value,
       done_pct = case when roll.value > 0 then roll.ev / roll.value else 0 end
  from roll
 where roll.job_id = j.id;

-- Livrabilele cad în cascadă după taskuri.
delete from tasks;

-- Clientul stă în capul cardului de proiect: „EM Grup - CHE Vidraru".
update projects set client = 'Elsaco'
 where name in ('Alimentare cu Apa Pestisani', 'Susita', 'Termoficare București');
update projects set client = 'EM Grup'
 where name = 'CHE Vidraru';
update projects set client = 'ADC'
 where name in ('Statie Bess Racari - ADC', 'Statie BESS Potlogi - ADC', 'Statie BESS Petrachioaia - ADC');

-- Numele proiectelor: cu diacritice, fără clientul lipit în coadă.
update projects set name = 'Alimentare cu apă Peștișani' where name = 'Alimentare cu Apa Pestisani';
update projects set name = 'Sușița'                       where name = 'Susita';
update projects set name = 'Bess Răcari'                  where name = 'Statie Bess Racari - ADC';
update projects set name = 'Bess Potlogi'                 where name = 'Statie BESS Potlogi - ADC';
update projects set name = 'Bess Petrăchioaia'            where name = 'Statie BESS Petrachioaia - ADC';
update projects set name = 'Remedieri Izvârna'            where name = 'Remedieri Izvarna';
update projects set name = 'Copertină metalică'           where name = 'Copertina metalica';
