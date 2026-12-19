-- 0054 · Subcontractorul jobului (sugestia lui Alex, 18.12): un nume pe job;
-- gol = jobul nu are subcontractor. Se pornește din trackerele care îl au deja.
-- Aditiv. Pentru a scoate (manual): alter table jobs drop column subcontractor;
alter table jobs add column if not exists subcontractor text;

update jobs j set subcontractor = t.config->>'sub'
from cvr_trackers t
where t.job_id = j.id and coalesce(t.config->>'sub', '') <> '' and j.subcontractor is null;
