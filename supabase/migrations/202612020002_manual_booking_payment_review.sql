alter table public.bookings
  drop constraint if exists bookings_payment_status_check;

alter table public.bookings
  alter column payment_status set default 'awaiting_payment',
  add constraint bookings_payment_status_check
    check (payment_status in (
      'not_collected',
      'awaiting_payment',
      'submitted',
      'verified',
      'action_required',
      'refund_pending',
      'refunded'
    ));

update public.bookings
set payment_status = 'awaiting_payment'
where status = 'requested' and payment_status = 'not_collected';

create table if not exists public.booking_payment_submissions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  guest_id uuid not null references public.profiles(id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  transaction_reference text not null
    check (char_length(transaction_reference) between 4 and 120),
  status text not null default 'submitted'
    check (status in ('submitted', 'action_required', 'verified', 'refund_pending', 'refunded')),
  admin_note text not null default '' check (char_length(admin_note) <= 500),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  refund_reference text not null default '',
  refunded_by uuid references public.profiles(id) on delete set null,
  refunded_at timestamptz,
  check (
    (status <> 'refunded' and refund_reference = '' and refunded_by is null and refunded_at is null)
    or (status = 'refunded' and char_length(refund_reference) between 4 and 120
      and refunded_by is not null and refunded_at is not null)
  )
);

create index if not exists booking_payment_submissions_latest_idx
  on public.booking_payment_submissions(booking_id, submitted_at desc);
create unique index if not exists booking_payment_submissions_reference_unique_idx
  on public.booking_payment_submissions(lower(transaction_reference));

alter table public.booking_payment_submissions enable row level security;

drop policy if exists "Guests and admins read booking payment submissions"
  on public.booking_payment_submissions;
create policy "Guests and admins read booking payment submissions"
  on public.booking_payment_submissions
  for select to authenticated using (
    guest_id = (select auth.uid()) or public.is_admin()
  );

revoke all on public.booking_payment_submissions from anon, authenticated;
grant select on public.booking_payment_submissions to authenticated;

drop policy if exists "Booking participants read each others profiles" on public.profiles;
create policy "Guests can read host profiles after confirmation" on public.profiles
  for select to authenticated using (
    exists (
      select 1 from public.bookings b
      where b.status in ('confirmed', 'completed')
        and b.guest_id = (select auth.uid())
        and b.host_id = profiles.id
    )
  );

drop policy if exists "Booking participants and admins read private booking contacts"
  on public.booking_private;
create policy "Guests and admins read private booking contacts"
  on public.booking_private
  for select to authenticated using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = booking_private.booking_id
        and b.guest_id = (select auth.uid())
    )
  );

create or replace function public.submit_booking_payment(
  p_booking_id uuid,
  p_amount numeric,
  p_transaction_reference text
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_reference text := btrim(coalesce(p_transaction_reference, ''));
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to report a payment.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.guest_id <> (select auth.uid()) then
    raise exception 'Booking not found.';
  end if;
  if v_booking.status <> 'requested'
    or v_booking.payment_status not in ('awaiting_payment', 'action_required') then
    raise exception 'This booking is not awaiting a payment report.';
  end if;
  if p_amount is null or p_amount <> v_booking.online_intended then
    raise exception 'Enter the exact 70%% deposit amount shown for this booking.';
  end if;
  if char_length(v_reference) not between 4 and 120
    or v_reference ~ E'[\r\n]' then
    raise exception 'Enter a valid UPI transaction reference.';
  end if;

  insert into public.booking_payment_submissions (booking_id, guest_id, amount, transaction_reference)
  values (v_booking.id, v_booking.guest_id, p_amount, v_reference);

  update public.bookings
  set payment_status = 'submitted', updated_at = now()
  where id = v_booking.id
  returning * into v_booking;

  return v_booking;
end;
$$;

create or replace function public.admin_review_booking_payment(
  p_booking_id uuid,
  p_action text,
  p_admin_note text default ''
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_submission public.booking_payment_submissions;
  v_note text := btrim(coalesce(p_admin_note, ''));
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if p_action is null or p_action not in ('verify', 'action_required') then
    raise exception 'Choose a valid payment review action.';
  end if;
  if char_length(v_note) > 500
    or (p_action = 'action_required' and char_length(v_note) < 5) then
    raise exception 'Add a payment review note between 5 and 500 characters.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.status <> 'requested'
    or v_booking.payment_status <> 'submitted' then
    raise exception 'A submitted payment report was not found for this booking.';
  end if;

  select * into v_submission
  from public.booking_payment_submissions
  where booking_id = p_booking_id and status = 'submitted'
  order by submitted_at desc
  limit 1
  for update;

  if not found then
    raise exception 'A submitted payment report was not found for this booking.';
  end if;

  update public.booking_payment_submissions
  set status = p_action,
      admin_note = case when p_action = 'action_required' then v_note else '' end,
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where id = v_submission.id;

  update public.bookings
  set payment_status = case when p_action = 'verify' then 'verified' else 'action_required' end,
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  return v_booking;
end;
$$;

create or replace function public.admin_mark_booking_payment_refunded(
  p_booking_id uuid,
  p_refund_reference text
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_submission public.booking_payment_submissions;
  v_reference text := btrim(coalesce(p_refund_reference, ''));
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if char_length(v_reference) not between 4 and 120
    or v_reference ~ E'[\r\n]' then
    raise exception 'Enter a valid refund reference.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.status not in ('cancelled', 'declined')
    or v_booking.payment_status <> 'refund_pending' then
    raise exception 'This booking is not awaiting a manual refund.';
  end if;

  select * into v_submission
  from public.booking_payment_submissions
  where booking_id = p_booking_id and status = 'refund_pending'
  order by submitted_at desc
  limit 1
  for update;

  if not found then
    raise exception 'A payment record for this refund was not found.';
  end if;

  update public.booking_payment_submissions
  set status = 'refunded',
      refund_reference = v_reference,
      refunded_by = (select auth.uid()),
      refunded_at = now(),
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where id = v_submission.id;

  update public.bookings
  set payment_status = 'refunded', updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  return v_booking;
end;
$$;

create or replace function public.transition_booking(
  p_booking_id uuid,
  p_action text,
  p_host_note text default ''
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_booking public.bookings;
  v_is_admin boolean;
begin
  if v_user_id is null then
    raise exception 'Sign in to manage this booking.';
  end if;
  if p_action is null or p_action not in ('confirm', 'decline', 'cancel', 'complete') then
    raise exception 'Choose a valid booking action.';
  end if;
  if char_length(coalesce(p_host_note, '')) > 1000 then
    raise exception 'Booking notes must be 1000 characters or fewer.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;
  v_is_admin := public.is_admin();

  if p_action in ('confirm', 'decline') then
    if v_booking.host_id <> v_user_id then
      raise exception 'Only the host can respond to this request.';
    end if;
    if v_booking.status <> 'requested' then
      raise exception 'This request has already been handled.';
    end if;
    if v_booking.payment_status <> 'verified' then
      raise exception 'The admin must verify the guest payment before host approval.';
    end if;

    if p_action = 'confirm' then
      perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_booking.property_id::text, 0)
      );
      if not exists (
        select 1 from public.properties p
        where p.id = v_booking.property_id
          and p.status = 'active'
          and p."verificationStatus" = 'approved'
      ) then
        raise exception 'This stay is no longer active and cannot be confirmed.';
      end if;
      if exists (
        select 1 from public.bookings b
        where b.property_id = v_booking.property_id
          and b.status = 'confirmed'
          and b.id <> v_booking.id
          and b.check_in < v_booking.check_out
          and b.check_out > v_booking.check_in
      ) then
        raise exception 'These dates overlap another confirmed stay. Decline this request and ask the guest to choose different dates.';
      end if;
      update public.bookings
      set status = 'confirmed',
          host_note = trim(coalesce(p_host_note, '')),
          updated_at = now()
      where id = v_booking.id
      returning * into v_booking;
    else
      update public.bookings
      set status = 'declined',
          payment_status = 'refund_pending',
          host_note = trim(coalesce(p_host_note, '')),
          updated_at = now()
      where id = v_booking.id
      returning * into v_booking;

      update public.booking_payment_submissions
      set status = 'refund_pending'
      where id = (
        select s.id from public.booking_payment_submissions s
        where s.booking_id = v_booking.id and s.status = 'verified'
        order by s.submitted_at desc
        limit 1
      );
    end if;
  elsif p_action = 'cancel' then
    if v_booking.guest_id <> v_user_id and v_booking.host_id <> v_user_id and not v_is_admin then
      raise exception 'Only a booking participant or an admin can cancel this booking.';
    end if;
    if v_booking.status not in ('requested', 'confirmed') then
      raise exception 'This booking can no longer be cancelled.';
    end if;
    if v_booking.guest_id = v_user_id and v_booking.check_in <= current_date then
      raise exception 'Guests can cancel only before the check-in date. Contact support for help.';
    end if;
    if v_booking.payment_status in ('submitted', 'verified', 'action_required') then
      update public.booking_payment_submissions
      set status = 'refund_pending'
      where id = (
        select s.id from public.booking_payment_submissions s
        where s.booking_id = v_booking.id
          and s.status in ('submitted', 'verified', 'action_required')
        order by s.submitted_at desc
        limit 1
      );
      update public.bookings
      set status = 'cancelled', payment_status = 'refund_pending', updated_at = now()
      where id = v_booking.id
      returning * into v_booking;
    else
      update public.bookings
      set status = 'cancelled', updated_at = now()
      where id = v_booking.id
      returning * into v_booking;
    end if;
  else
    if v_booking.host_id <> v_user_id and not v_is_admin then
      raise exception 'Only the host or an admin can complete this stay.';
    end if;
    if v_booking.status <> 'confirmed' or v_booking.check_out > current_date then
      raise exception 'A confirmed stay can be completed after its check-out date.';
    end if;
    update public.bookings
    set status = 'completed', updated_at = now()
    where id = v_booking.id
    returning * into v_booking;
  end if;

  return v_booking;
end;
$$;

revoke all on function public.submit_booking_payment(uuid, numeric, text) from public;
revoke all on function public.admin_review_booking_payment(uuid, text, text) from public, anon;
revoke all on function public.admin_mark_booking_payment_refunded(uuid, text) from public, anon;
revoke all on function public.transition_booking(uuid, text, text) from public;
grant execute on function public.submit_booking_payment(uuid, numeric, text) to authenticated;
grant execute on function public.admin_review_booking_payment(uuid, text, text) to authenticated;
grant execute on function public.admin_mark_booking_payment_refunded(uuid, text) to authenticated;
grant execute on function public.transition_booking(uuid, text, text) to authenticated;
