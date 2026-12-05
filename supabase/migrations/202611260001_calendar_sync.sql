create table if not exists public.property_calendar_connections (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  name text not null,
  platform text not null default 'Other',
  import_url text not null,
  last_synced_at timestamptz,
  last_error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.property_calendar_blocks (
  property_id uuid not null references public.properties(id) on delete cascade,
  source_connection_id uuid references public.property_calendar_connections(id) on delete cascade,
  source_uid text not null,
  check_in date not null,
  check_out date not null,
  summary text not null default '',
  updated_at timestamptz not null default now(),
  primary key (property_id, source_connection_id, source_uid)
);

alter table public.property_calendar_connections enable row level security;
alter table public.property_calendar_blocks enable row level security;

drop policy if exists "Hosts manage their calendar connections" on public.property_calendar_connections;
create policy "Hosts manage their calendar connections"
  on public.property_calendar_connections
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.property_private private
      where private."propertyId" = property_calendar_connections.property_id
        and private."ownerUid" = (select auth.uid())
    )
    or public.is_admin()
  )
  with check (
    exists (
      select 1
      from public.property_private private
      where private."propertyId" = property_calendar_connections.property_id
        and private."ownerUid" = (select auth.uid())
    )
    or public.is_admin()
  );

drop policy if exists "Hosts read their calendar blocks" on public.property_calendar_blocks;
create policy "Hosts read their calendar blocks"
  on public.property_calendar_blocks
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.property_private private
      where private."propertyId" = property_calendar_blocks.property_id
        and private."ownerUid" = (select auth.uid())
    )
    or public.is_admin()
  );

create or replace function public.check_external_calendar_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('requested', 'confirmed') and exists (
    select 1
    from public.property_calendar_blocks block
    where block.property_id = new.property_id
      and block.check_in < new.check_out
      and block.check_out > new.check_in
  ) then
    raise exception 'These dates are already booked on an external calendar.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_external_calendar_overlap_insert on public.bookings;
create trigger check_external_calendar_overlap_insert
  before insert or update on public.bookings
  for each row
  execute function public.check_external_calendar_overlap();
