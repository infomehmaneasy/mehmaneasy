alter table public.properties
  add column if not exists "weekendPrice" numeric(12, 2),
  add column if not exists "minimumNights" integer not null default 1 check ("minimumNights" between 1 and 90),
  add column if not exists "beds" integer not null default 1 check ("beds" between 0 and 100),
  add column if not exists "sleepingRooms" jsonb not null default '[]'::jsonb,
  add column if not exists "areaLabel" text not null default '',
  add column if not exists "state" text not null default 'Goa',
  add column if not exists "propertyKind" text not null default 'Entire place',
  add column if not exists "checkInTime" text not null default '14:00',
  add column if not exists "checkOutTime" text not null default '11:00',
  add column if not exists "extraGuestPricing" jsonb not null default '{"enabled":false,"baseGuests":1,"extraGuestFee":0}'::jsonb,
  add column if not exists "discounts" jsonb not null default '{"weekly":0,"monthly":0,"lastMinute":0}'::jsonb,
  add column if not exists "houseRules" jsonb not null default '{"checkIn":"14:00","checkOut":"11:00","quietHours":"","smoking":false,"pets":false,"parties":false,"children":true,"outsideGuests":false,"additionalRules":""}'::jsonb,
  add column if not exists "safetyRules" jsonb not null default '{"smokeAlarm":false,"carbonMonoxideAlarm":false,"fireExtinguisher":false,"firstAidKit":false,"securityCamera":false,"poolSafety":false,"notes":""}'::jsonb,
  add column if not exists "cancellationPolicy" text not null default 'flexible';

create table if not exists public.property_calendar_overrides (
  property_id uuid not null references public.properties(id) on delete cascade,
  calendar_date date not null,
  available boolean not null default false,
  nightly_price numeric(12, 2) check (nightly_price is null or nightly_price > 0),
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (property_id, calendar_date)
);

alter table public.property_calendar_overrides enable row level security;

drop policy if exists "Hosts manage their property calendar overrides" on public.property_calendar_overrides;
create policy "Hosts manage their property calendar overrides"
  on public.property_calendar_overrides
  for all
  to authenticated
  using (public.is_admin() or public.is_property_owner(property_id))
  with check (public.is_admin() or public.is_property_owner(property_id));

create or replace function public.check_listing_calendar_constraints()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_minimum_nights integer;
begin
  if new.status in ('requested', 'confirmed', 'completed') then
    select coalesce("minimumNights", 1) into v_minimum_nights
    from public.properties where id = new.property_id;

    if new.nights < coalesce(v_minimum_nights, 1) then
      raise exception 'This listing requires a minimum stay of % nights.', coalesce(v_minimum_nights, 1);
    end if;

    if exists (
      select 1
      from public.property_calendar_overrides override_date
      where override_date.property_id = new.property_id
        and override_date.available = false
        and override_date.calendar_date >= new.check_in
        and override_date.calendar_date < new.check_out
    ) then
      raise exception 'These dates include nights the host has marked unavailable.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists check_listing_calendar_constraints on public.bookings;
create trigger check_listing_calendar_constraints
  before insert or update on public.bookings
  for each row
  execute function public.check_listing_calendar_constraints();

alter table public.bookings
  drop constraint if exists bookings_subtotal_check,
  add column if not exists pricing_details jsonb not null default '{}'::jsonb;

create or replace function public.create_booking_request(
  p_property_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_guest_phone text
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_guest_id uuid := (select auth.uid());
  v_profile public.profiles;
  v_property public.properties;
  v_host_id uuid;
  v_nights integer;
  v_cleaning_fee numeric(12, 2);
  v_accommodation numeric(12, 2) := 0;
  v_extra_guest_total numeric(12, 2) := 0;
  v_discount numeric(12, 2) := 0;
  v_discount_percent numeric(5, 2) := 0;
  v_nightly_rate numeric(12, 2);
  v_nightly_prices jsonb := '[]'::jsonb;
  v_extra_pricing jsonb;
  v_discounts jsonb;
  v_day date;
  v_rate numeric(12, 2);
  v_extra_per_night numeric(12, 2);
  v_subtotal numeric(12, 2);
  v_result public.bookings;
begin
  if v_guest_id is null then
    raise exception 'Sign in to request a booking.';
  end if;
  select * into v_profile from public.profiles where id = v_guest_id;
  if v_profile.id is null or not v_profile.verified then
    raise exception 'Verify your email before requesting a booking.';
  end if;
  if p_check_in is null or p_check_out is null or p_check_in < current_date
    or p_check_out <= p_check_in then
    raise exception 'Choose valid future check-in and check-out dates.';
  end if;
  if p_check_out - p_check_in > 90 then
    raise exception 'Online booking requests can be up to 90 nights.';
  end if;
  if p_guests is null or p_guests < 1 then
    raise exception 'Choose at least one guest.';
  end if;
  if p_guest_phone is null or p_guest_phone !~ '^[+0-9() .-]{7,25}$' then
    raise exception 'Enter a valid contact phone number.';
  end if;

  select * into v_property from public.properties
    where id = p_property_id and status = 'active' and "verificationStatus" = 'approved';
  if v_property.id is null then
    raise exception 'This stay is no longer available for booking requests.';
  end if;
  if v_property."priceBasis" <> 'night' then
    raise exception 'This stay does not have a nightly rate for booking requests yet.';
  end if;
  if p_guests > v_property.capacity then
    raise exception 'The guest count exceeds this stay''s capacity.';
  end if;
  select "ownerUid" into v_host_id from public.property_private where "propertyId" = p_property_id;
  if v_host_id is null or v_host_id = v_guest_id then
    raise exception 'You cannot request your own stay.';
  end if;

  v_nights := p_check_out - p_check_in;
  v_cleaning_fee := coalesce(v_property."cleaningFee", 0);
  v_extra_pricing := coalesce(v_property."extraGuestPricing", '{"enabled":false,"baseGuests":1,"extraGuestFee":0}'::jsonb);
  v_discounts := coalesce(v_property.discounts, '{"weekly":0,"monthly":0,"lastMinute":0}'::jsonb);

  for v_day in
    select generate_series(p_check_in, p_check_out - 1, interval '1 day')::date
  loop
    select override_date.nightly_price into v_rate
    from public.property_calendar_overrides override_date
    where override_date.property_id = p_property_id
      and override_date.calendar_date = v_day;

    if v_rate is null then
      v_rate := case
        when extract(dow from v_day) in (0, 6) and coalesce(v_property."weekendPrice", 0) > 0
          then v_property."weekendPrice"
        else v_property.price
      end;
    end if;

    v_extra_per_night := case
      when coalesce((v_extra_pricing ->> 'enabled')::boolean, false)
        then greatest(p_guests - coalesce((v_extra_pricing ->> 'baseGuests')::integer, 1), 0)
          * coalesce((v_extra_pricing ->> 'extraGuestFee')::numeric, 0)
      else 0
    end;
    v_accommodation := v_accommodation + v_rate;
    v_extra_guest_total := v_extra_guest_total + v_extra_per_night;
    v_nightly_prices := v_nightly_prices || jsonb_build_array(jsonb_build_object(
      'date', v_day,
      'rate', v_rate,
      'extra_guest_fee', v_extra_per_night
    ));
  end loop;

  if v_nights >= 28 then
    v_discount_percent := coalesce((v_discounts ->> 'monthly')::numeric, 0);
  elsif v_nights >= 7 then
    v_discount_percent := coalesce((v_discounts ->> 'weekly')::numeric, 0);
  end if;
  if p_check_in <= current_date + 7 then
    v_discount_percent := greatest(
      v_discount_percent,
      coalesce((v_discounts ->> 'lastMinute')::numeric, 0)
    );
  end if;
  v_discount := round((v_accommodation + v_extra_guest_total) * v_discount_percent / 100, 2);
  v_subtotal := round(v_accommodation + v_extra_guest_total - v_discount + v_cleaning_fee, 2);
  v_nightly_rate := round(v_accommodation / v_nights, 2);

  insert into public.bookings (
    property_id, host_id, guest_id, check_in, check_out, guests, nights,
    nightly_rate, cleaning_fee, subtotal, online_intended, offline_due, pricing_details
  ) values (
    p_property_id, v_host_id, v_guest_id, p_check_in, p_check_out, p_guests,
    v_nights, v_nightly_rate, v_cleaning_fee, v_subtotal,
    round(v_subtotal * 0.70, 2), v_subtotal - round(v_subtotal * 0.70, 2),
    jsonb_build_object(
      'nightly_prices', v_nightly_prices,
      'accommodation', v_accommodation,
      'extra_guest_total', v_extra_guest_total,
      'discount_percent', v_discount_percent,
      'discount', v_discount,
      'cleaning_fee', v_cleaning_fee,
      'total', v_subtotal
    )
  ) returning * into v_result;

  insert into public.booking_private (booking_id, guest_name, guest_email, guest_phone)
  values (v_result.id, v_profile.name, v_profile.email, trim(p_guest_phone));
  return v_result;
end;
$$;

revoke all on function public.create_booking_request(uuid, date, date, integer, text) from public;
grant execute on function public.create_booking_request(uuid, date, date, integer, text) to authenticated;
