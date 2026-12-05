revoke all on function public.create_booking_request(uuid, date, date, integer, text) from anon;
revoke all on function public.submit_booking_payment(uuid, numeric, text) from anon;
revoke all on function public.transition_booking(uuid, text, text) from anon;
