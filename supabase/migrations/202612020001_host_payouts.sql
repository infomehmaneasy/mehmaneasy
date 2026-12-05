create table if not exists public.host_payout_accounts (
  host_id uuid primary key references public.profiles(id) on delete cascade,
  account_holder_name text not null check (char_length(account_holder_name) between 2 and 120),
  bank_name text not null check (char_length(bank_name) between 2 and 120),
  account_number text not null check (account_number ~ '^[0-9]{9,18}$'),
  ifsc_code text not null check (ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  account_type text not null check (account_type in ('savings', 'current')),
  upi_id text not null default '' check (char_length(upi_id) <= 120),
  review_status text not null default 'pending'
    check (review_status in ('pending', 'verified', 'action_required')),
  review_note text not null default '',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.host_payout_accounts enable row level security;

drop policy if exists "Hosts read their own payout account" on public.host_payout_accounts;
create policy "Hosts read their own payout account" on public.host_payout_accounts
  for select to authenticated using (
    host_id = (select auth.uid()) and public.is_host()
  );

drop policy if exists "Admins read payout accounts" on public.host_payout_accounts;
create policy "Admins read payout accounts" on public.host_payout_accounts
  for select to authenticated using (public.is_admin());

drop policy if exists "Hosts create their own payout account" on public.host_payout_accounts;
create policy "Hosts create their own payout account" on public.host_payout_accounts
  for insert to authenticated with check (
    host_id = (select auth.uid()) and public.is_host()
  );

drop policy if exists "Hosts update their own payout account" on public.host_payout_accounts;
create policy "Hosts update their own payout account" on public.host_payout_accounts
  for update to authenticated
  using (host_id = (select auth.uid()) and public.is_host())
  with check (host_id = (select auth.uid()) and public.is_host());

drop policy if exists "Admins update payout accounts" on public.host_payout_accounts;
create policy "Admins update payout accounts" on public.host_payout_accounts
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke insert, update, delete on public.host_payout_accounts from anon, authenticated;
grant select on public.host_payout_accounts to authenticated;
grant insert (host_id, account_holder_name, bank_name, account_number, ifsc_code, account_type, upi_id)
  on public.host_payout_accounts to authenticated;
grant update (account_holder_name, bank_name, account_number, ifsc_code, account_type, upi_id, updated_at)
  on public.host_payout_accounts to authenticated;

create table if not exists public.host_payouts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  host_id uuid not null references public.profiles(id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  funds_reference text not null check (char_length(funds_reference) between 4 and 120),
  transfer_reference text not null default '',
  status text not null default 'pending' check (status in ('pending', 'paid')),
  notes text not null default '',
  created_by uuid not null references public.profiles(id) on delete restrict,
  paid_by uuid references public.profiles(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(notes) <= 500),
  check (
    (status = 'pending' and transfer_reference = '' and paid_at is null and paid_by is null)
    or (status = 'paid' and char_length(transfer_reference) between 4 and 100 and paid_at is not null and paid_by is not null)
  )
);

create or replace function public.reset_host_payout_account_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.account_holder_name is distinct from old.account_holder_name
    or new.bank_name is distinct from old.bank_name
    or new.account_number is distinct from old.account_number
    or new.ifsc_code is distinct from old.ifsc_code
    or new.account_type is distinct from old.account_type
    or new.upi_id is distinct from old.upi_id then
    if exists (
      select 1 from public.host_payouts
      where host_id = old.host_id and status = 'pending'
    ) then
      raise exception 'Bank details cannot be changed while a payout transfer is pending.';
    end if;
    new.review_status := 'pending';
    new.review_note := '';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists reset_host_payout_account_review on public.host_payout_accounts;
create trigger reset_host_payout_account_review
  before update on public.host_payout_accounts
  for each row execute function public.reset_host_payout_account_review();

create index if not exists host_payouts_host_created_idx
  on public.host_payouts(host_id, created_at desc);
create index if not exists host_payouts_booking_idx
  on public.host_payouts(booking_id, status);

alter table public.host_payouts enable row level security;

drop policy if exists "Hosts read their own payouts" on public.host_payouts;
create policy "Hosts read their own payouts" on public.host_payouts
  for select to authenticated using (
    host_id = (select auth.uid()) and public.is_host()
  );

drop policy if exists "Admins read payouts" on public.host_payouts;
create policy "Admins read payouts" on public.host_payouts
  for select to authenticated using (public.is_admin());

revoke all on public.host_payouts from anon, authenticated;
grant select on public.host_payouts to authenticated;

create or replace function public.admin_create_host_payout(
  p_host_id uuid,
  p_booking_id uuid,
  p_amount numeric,
  p_funds_reference text,
  p_notes text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_review_status text;
  v_reserved numeric(12, 2);
  v_payout_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Enter a valid payout amount.';
  end if;
  if p_funds_reference is null or char_length(btrim(p_funds_reference)) not between 4 and 120 then
    raise exception 'Add a valid reference for funds received.';
  end if;
  if char_length(coalesce(p_notes, '')) > 500 then
    raise exception 'Payout notes must be 500 characters or fewer.';
  end if;

  select * into v_booking
    from public.bookings
    where id = p_booking_id
    for update;
  if not found or v_booking.host_id <> p_host_id then
    raise exception 'Completed booking not found for this host.';
  end if;
  if v_booking.status <> 'completed' then
    raise exception 'Payouts can only be recorded for completed stays.';
  end if;

  select review_status into v_review_status
    from public.host_payout_accounts
    where host_id = p_host_id;
  if v_review_status is distinct from 'verified' then
    raise exception 'The host bank details must be verified before recording a payout.';
  end if;

  select coalesce(sum(amount), 0) into v_reserved
    from public.host_payouts
    where booking_id = p_booking_id and status in ('pending', 'paid');
  if v_reserved + p_amount > v_booking.subtotal then
    raise exception 'Payout amount exceeds the remaining booking balance.';
  end if;

  insert into public.host_payouts (
    booking_id, host_id, amount, funds_reference, notes, created_by
  ) values (
    p_booking_id, p_host_id, p_amount, btrim(p_funds_reference), btrim(coalesce(p_notes, '')), (select auth.uid())
  ) returning id into v_payout_id;

  return v_payout_id;
end;
$$;

create or replace function public.admin_mark_host_payout_paid(
  p_payout_id uuid,
  p_transfer_reference text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if p_transfer_reference is null
    or char_length(btrim(p_transfer_reference)) not between 4 and 100
    or position(chr(10) in btrim(p_transfer_reference)) > 0
    or position(chr(13) in btrim(p_transfer_reference)) > 0 then
    raise exception 'Enter a valid bank transfer reference.';
  end if;

  if not exists (
    select 1 from public.host_payout_accounts
    where host_id = (
      select host_id from public.host_payouts where id = p_payout_id
    ) and review_status = 'verified'
  ) then
    raise exception 'The host bank details must be verified before completing a transfer.';
  end if;

  update public.host_payouts
    set status = 'paid',
        transfer_reference = btrim(p_transfer_reference),
        paid_at = now(),
        paid_by = (select auth.uid()),
        updated_at = now()
    where id = p_payout_id and status = 'pending'
    returning id into v_payout_id;
  if v_payout_id is null then
    raise exception 'Pending payout not found or already processed.';
  end if;
  return v_payout_id;
end;
$$;

revoke execute on function public.admin_create_host_payout(uuid, uuid, numeric, text, text) from public, anon;
revoke execute on function public.admin_mark_host_payout_paid(uuid, text) from public, anon;
grant execute on function public.admin_create_host_payout(uuid, uuid, numeric, text, text) to authenticated;
grant execute on function public.admin_mark_host_payout_paid(uuid, text) to authenticated;
