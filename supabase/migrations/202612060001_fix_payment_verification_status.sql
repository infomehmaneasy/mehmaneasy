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
  v_submission_status text;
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

  v_submission_status := case
    when p_action = 'verify' then 'verified'
    else 'action_required'
  end;

  update public.booking_payment_submissions
  set status = v_submission_status,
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
