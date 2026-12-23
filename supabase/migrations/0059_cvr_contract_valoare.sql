-- 0059: contractul din Comercial primește valoarea și garanția.
-- Doar coloane noi pe tabela noastră cvr_contracts; nimic șters, nimic schimbat.
-- Accesul rămâne cel de până acum: politica „comercial_contracts" (cvr_comercial_access()),
-- deci nivelul Execuție și conturile fără acces la Comercial nu văd coloanele noi.
-- Joburile acoperite de contract se țin în coloana job_ids, care exista deja.

alter table public.cvr_contracts
  add column if not exists valoare numeric(14, 2) check (valoare is null or valoare >= 0),
  add column if not exists garantie_pct numeric(5, 2) check (garantie_pct is null or (garantie_pct >= 0 and garantie_pct <= 100));

comment on column public.cvr_contracts.valoare is 'Valoarea contractului, lei fără TVA';
comment on column public.cvr_contracts.garantie_pct is 'Garanția de bună execuție, în procente (0-100). Gol la un act adițional = cea din contract.';
