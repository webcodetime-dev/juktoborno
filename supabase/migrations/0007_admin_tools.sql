-- 0007: admin app support
-- 1. Admins can see and manage every group chat, including groups they are not in.
-- 2. Monthly fund dues are created automatically each month for principal members.

CREATE POLICY "admins read all groups" ON public.conversations
  FOR SELECT TO authenticated
  USING (type = 'group' AND public.is_admin(auth.uid()));

-- Creates one "Monthly fund" due per principal member for the given month,
-- using app_settings.monthly_fund {amount, due_day}. Safe to run twice: skips members who already have it.
CREATE OR REPLACE FUNCTION public.generate_monthly_dues(_year int, _month int)
RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cfg jsonb; amt numeric; dday int; tag text; n int;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_finance_or_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  SELECT value INTO cfg FROM public.app_settings WHERE key = 'monthly_fund';
  amt  := COALESCE((cfg->>'amount')::numeric, 0);
  dday := LEAST(GREATEST(COALESCE((cfg->>'due_day')::int, 10), 1), 28);
  IF amt <= 0 THEN RETURN 0; END IF;
  tag := to_char(make_date(_year, _month, 1), 'YYYY-MM');

  INSERT INTO public.member_dues (member_id, category_name, amount, reason, deadline)
  SELECT DISTINCT ur.user_id, 'Monthly fund', amt, tag, make_date(_year, _month, dday)
  FROM public.user_roles ur
  WHERE ur.role = 'principal_member'
    AND NOT EXISTS (
      SELECT 1 FROM public.member_dues d
      WHERE d.member_id = ur.user_id AND d.category_name = 'Monthly fund' AND d.reason = tag
    );
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

REVOKE EXECUTE ON FUNCTION public.generate_monthly_dues(int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_monthly_dues(int, int) TO authenticated;

-- 1st of each month, 06:10 Bangladesh time (00:10 UTC)
SELECT cron.schedule(
  'monthly-fund-dues',
  '10 0 1 * *',
  $$SELECT public.generate_monthly_dues(
      EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int,
      EXTRACT(MONTH FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int)$$
);
