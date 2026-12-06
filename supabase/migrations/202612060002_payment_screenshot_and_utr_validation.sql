alter table public.booking_payment_submissions
  alter column transaction_reference drop not null;

alter table public.booking_payment_submissions
  add column if not exists proof_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'booking_payment_submissions_one_proof_check'
      and conrelid = 'public.booking_payment_submissions'::regclass
  ) then
    alter table public.booking_payment_submissions
      add constraint booking_payment_submissions_one_proof_check
      check (
        (transaction_reference is not null and proof_path is null)
        or (transaction_reference is null and proof_path is not null)
      );
  end if;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'booking-payment-proofs',
  'booking-payment-proofs',
  false,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop function if exists public.submit_booking_payment(uuid, numeric, text);

create function public.submit_booking_payment(
  p_booking_id uuid,
  p_amount numeric,
  p_transaction_reference text,
  p_proof_path text
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_booking public.bookings;
  v_reference text := nullif(btrim(coalesce(p_transaction_reference, '')), '');
  v_proof_path text := nullif(btrim(coalesce(p_proof_path, '')), '');
  v_expected_prefix text := v_user_id::text || '/' || p_booking_id::text || '/';
begin
  if v_user_id is null then
    raise exception 'Sign in to report a payment.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.guest_id <> v_user_id then
    raise exception 'Booking not found.';
  end if;
  if v_booking.status <> 'requested'
    or v_booking.payment_status not in ('awaiting_payment', 'action_required') then
    raise exception 'This booking is not awaiting a payment report.';
  end if;
  if p_amount is null or p_amount <> v_booking.online_intended then
    raise exception 'Enter the exact 70%% deposit amount shown for this booking.';
  end if;
  if (v_reference is null) = (v_proof_path is null) then
    raise exception 'Submit either a 12-digit UPI UTR or a payment screenshot.';
  end if;
  if v_reference is not null and v_reference !~ '^[0-9]{12}$' then
    raise exception 'A UPI UTR must contain exactly 12 digits.';
  end if;
  if v_proof_path is not null and (
    left(v_proof_path, char_length(v_expected_prefix)) <> v_expected_prefix
    or v_proof_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  ) then
    raise exception 'The payment screenshot reference is invalid.';
  end if;

  insert into public.booking_payment_submissions (
    booking_id,
    guest_id,
    amount,
    transaction_reference,
    proof_path
  )
  values (
    v_booking.id,
    v_booking.guest_id,
    p_amount,
    v_reference,
    v_proof_path
  );

  update public.bookings
  set payment_status = 'submitted', updated_at = now()
  where id = v_booking.id
  returning * into v_booking;

  return v_booking;
end;
$$;

revoke all on function public.submit_booking_payment(uuid, numeric, text, text) from public, anon;
grant execute on function public.submit_booking_payment(uuid, numeric, text, text) to authenticated;

notify pgrst, 'reload schema';
