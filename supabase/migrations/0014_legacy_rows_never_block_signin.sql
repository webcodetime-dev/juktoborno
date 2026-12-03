-- Old-website records are copied to a member when they first sign in. A record that can no
-- longer be copied (for example attendance for a meeting that has since been deleted) used to
-- abort the whole sign-in with "Error updating user". Now such a record is skipped and left
-- pending, and sign-in always continues.
CREATE OR REPLACE FUNCTION public._apply_legacy_rows(_uid uuid, _email text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE lr public.legacy_member_rows; rec jsonb; n int := 0; who text;
BEGIN
  SELECT full_name INTO who FROM public.profiles WHERE id = _uid;
  FOR lr IN SELECT * FROM public.legacy_member_rows WHERE email = lower(trim(_email)) AND applied_at IS NULL ORDER BY id FOR UPDATE LOOP
    rec := lr.row || jsonb_build_object(lr.member_col, _uid);
    BEGIN
      EXECUTE format('INSERT INTO public.%I SELECT * FROM jsonb_populate_record(NULL::public.%I, $1) ON CONFLICT DO NOTHING', lr.tbl, lr.tbl) USING rec;
      IF lr.tbl = 'fund_invoices' AND rec->>'status' = 'approved' THEN
        INSERT INTO public.funding_adjustments (amount, target, note)
        VALUES (-(rec->>'amount')::numeric, 'received', 'Old website payment moved into ' || COALESCE(who, _email) || '''s record');
      END IF;
      UPDATE public.legacy_member_rows SET applied_to = _uid, applied_at = now() WHERE id = lr.id;
      n := n + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE LOG 'legacy row % (%) skipped for %: %', lr.id, lr.tbl, _uid, SQLERRM;
    END;
  END LOOP;
  RETURN n;
END $function$;
