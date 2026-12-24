-- 0060: „Situații de lucrări" citește facturile și plățile din P&L.
--
-- O singură funcție, DOAR DE CITIRE. Nu scrie, nu schimbă și nu șterge nimic în
-- tabelele P&L (incasari, plati, proiecte). E construită ca cvr_project_pnl_costs
-- (0026): security definer, fiindcă tabelele P&L se văd doar cu is_pnl_user(),
-- iar poarta e rolul din aplicația asta: doar nivelul Complet (admin, finance).
-- Nivelul Execuție și conturile fără rol primesc eroare, nu rânduri.
--
-- Întoarce, pentru fiecare proiect legat de P&L (projects.pnl_proiect_id):
--   - facturile noastre către client (incasari)            → party 'client'
--   - facturile subcontractorilor (plati, „Subcontractori") → party 'sub'
-- Rândurile planificate și cele fără număr de factură nu intră.

create or replace function public.cvr_pnl_facturi()
returns table (
  project_id uuid,
  party text,
  partener text,
  nr_factura text,
  suma numeric,
  data date,
  data_plata date,
  status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.cvr_nivel() is distinct from 'complet' then
    raise exception 'Doar nivelul Complet poate vedea facturile din P&L';
  end if;

  return query
  select p.id, 'client'::text, i.client, btrim(i.nr_factura), i.suma_neta, i.data, i.data_incasare, i.status
  from public.incasari i
  join public.proiecte pn on pn.nume = i.proiect and pn.nume <> '' and pn.nume <> 'Toate'
  join public.projects p on p.pnl_proiect_id = pn.id
  where coalesce(btrim(i.nr_factura), '') <> ''
    and coalesce(i.status, '') <> 'Planificat'
  union all
  select p.id, 'sub'::text, pl.furnizor, btrim(pl.nr_factura), pl.suma_neta, pl.data, pl.data_platii, pl.status
  from public.plati pl
  join public.proiecte pn on pn.nume = pl.proiect and pn.nume <> '' and pn.nume <> 'Toate'
  join public.projects p on p.pnl_proiect_id = pn.id
  where pl.categorie = 'Subcontractori'
    and coalesce(btrim(pl.nr_factura), '') <> ''
    and coalesce(pl.status, '') <> 'Planificat';
end
$$;

revoke all on function public.cvr_pnl_facturi() from public, anon;
grant execute on function public.cvr_pnl_facturi() to authenticated, service_role;

comment on function public.cvr_pnl_facturi() is
  'Doar citire: facturile și plățile din P&L pe proiectele legate, pentru „Situații de lucrări". Doar nivelul Complet.';
