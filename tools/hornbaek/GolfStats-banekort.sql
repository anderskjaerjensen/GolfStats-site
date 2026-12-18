-- GolfStats Banekort-editor: tabel til rettede zoner og privat lagerplads til det samlede luftfoto.
-- Kør hele filen i Supabase SQL Editor (kan køres igen uden skade).
-- Kræver, at public.is_admin() allerede findes.

-- Rettede zoner pr. bane (hele sættet som ét dokument).
create table if not exists public.banekort (
  course_key text        primary key,
  doc        jsonb       not null,
  rev        int         not null default 1,
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.banekort to authenticated;
alter table public.banekort enable row level security;

drop policy if exists banekort_admin on public.banekort;
create policy banekort_admin on public.banekort for all
  using (public.is_admin()) with check (public.is_admin());

-- Luftfotoet ligger i en PRIVAT bucket: kun administratorer kan hente og uploade.
insert into storage.buckets (id, name, public, file_size_limit)
values ('banekort', 'banekort', false, 52428800)
on conflict (id) do update set public = false;

drop policy if exists banekort_storage_admin on storage.objects;
create policy banekort_storage_admin on storage.objects for all to authenticated
  using (bucket_id = 'banekort' and public.is_admin())
  with check (bucket_id = 'banekort' and public.is_admin());
