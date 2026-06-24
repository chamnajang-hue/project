create extension if not exists "pgcrypto";

create table if not exists public.records (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  meeting_date text,
  participants text,
  input_text text not null,
  result_text text not null,
  tone text,
  result_format text,
  category text,
  status text default 'draft',
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists records_created_at_idx on public.records (created_at desc);
create index if not exists records_status_idx on public.records (status);

alter table public.records enable row level security;

drop policy if exists "Allow public read records" on public.records;
create policy "Allow public read records"
on public.records
for select
to anon
using (true);

drop policy if exists "Allow public insert records" on public.records;
create policy "Allow public insert records"
on public.records
for insert
to anon
with check (true);

drop policy if exists "Allow public update records" on public.records;
create policy "Allow public update records"
on public.records
for update
to anon
using (true)
with check (true);

drop policy if exists "Allow public delete records" on public.records;
create policy "Allow public delete records"
on public.records
for delete
to anon
using (true);
