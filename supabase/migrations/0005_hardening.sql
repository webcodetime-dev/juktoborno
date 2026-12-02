-- Internal functions are not callable through the API
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public._guard_profile_fields()', 'public._handle_due_payment_status()', 'public._notify_member_due_added()',
    'public._on_role_assign_member_id()', 'public._tg_after_donation_insert()', 'public._tg_after_fund_invoice_insert()',
    'public._tg_after_telegram_payment()', 'public.handle_new_user()', 'public.notify_donation_status()',
    'public.notify_fund_invoice_status()', 'public.assign_member_id(uuid, public.app_role)',
    'public.try_match_donation(uuid)', 'public.try_match_fund_invoice(uuid)', 'public.try_match_telegram_payment(uuid)'
  ] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
ALTER FUNCTION public.format_member_id(text, bigint) SET search_path = public;
ALTER FUNCTION public.normalize_phone(text) SET search_path = public;
