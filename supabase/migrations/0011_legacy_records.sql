-- 0011: records from the old website that belong to a member who has not signed up yet
-- (dues, monthly fund history, points, meeting attendance, fund payments).
-- They are kept here and copied into the real tables when that member's account is linked.

-- Duties can belong to one person (by member ID such as JBOPM12) instead of a whole position.
ALTER TABLE public.principal_duties ADD COLUMN IF NOT EXISTS member_code text;
ALTER TABLE public.principal_duties ADD COLUMN IF NOT EXISTS holder_name text;
COMMENT ON COLUMN public.principal_duties.member_code IS 'Member ID (JBOPMxx) this duty belongs to. Empty = everyone in the position.';
COMMENT ON COLUMN public.principal_duties.holder_name IS 'Name of the person the duty was written for, when they have no member ID yet. Such duties are hidden until a member ID is set.';

CREATE TABLE public.legacy_member_rows (
  id          bigserial PRIMARY KEY,
  email       text NOT NULL CHECK (email = lower(email)),
  tbl         text NOT NULL CHECK (tbl IN ('member_dues','monthly_funds','rating_events','meeting_attendance','fund_invoices')),
  member_col  text NOT NULL,
  row         jsonb NOT NULL,
  applied_to  uuid,
  applied_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.legacy_member_rows (email) WHERE applied_at IS NULL;
ALTER TABLE public.legacy_member_rows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read legacy rows" ON public.legacy_member_rows FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public._apply_legacy_rows(_uid uuid, _email text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE lr public.legacy_member_rows; rec jsonb; n int := 0; who text;
BEGIN
  SELECT full_name INTO who FROM public.profiles WHERE id = _uid;
  FOR lr IN SELECT * FROM public.legacy_member_rows WHERE email = lower(trim(_email)) AND applied_at IS NULL ORDER BY id FOR UPDATE LOOP
    rec := lr.row || jsonb_build_object(lr.member_col, _uid);
    EXECUTE format('INSERT INTO public.%I SELECT * FROM jsonb_populate_record(NULL::public.%I, $1) ON CONFLICT DO NOTHING', lr.tbl, lr.tbl) USING rec;
    -- Approved old payments were counted in the fund total as one adjustment; move each into the member's own record.
    IF lr.tbl = 'fund_invoices' AND rec->>'status' = 'approved' THEN
      INSERT INTO public.funding_adjustments (amount, target, note)
      VALUES (-(rec->>'amount')::numeric, 'received', 'Old website payment moved into ' || COALESCE(who, _email) || '''s record');
    END IF;
    UPDATE public.legacy_member_rows SET applied_to = _uid, applied_at = now() WHERE id = lr.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public._apply_legacy_rows(uuid, text) FROM PUBLIC, anon, authenticated;

-- Linking an imported member now also brings their old records.
CREATE OR REPLACE FUNCTION public._claim_member_import(_uid uuid, _email text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE imp public.member_imports; d jsonb; r public.app_role;
BEGIN
  SELECT * INTO imp FROM public.member_imports WHERE email = lower(trim(_email)) AND claimed_by IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  d := imp.data;
  UPDATE public.profiles p SET
    full_name       = COALESCE(NULLIF(d->>'full_name',''), p.full_name),
    position        = COALESCE(NULLIF(d->>'position',''), p.position),
    bio             = COALESCE(NULLIF(d->>'bio',''), p.bio),
    phone           = COALESCE(NULLIF(d->>'phone',''), p.phone),
    public_email    = COALESCE(NULLIF(d->>'public_email',''), p.public_email),
    address         = COALESCE(NULLIF(d->>'address',''), p.address),
    religion        = COALESCE(NULLIF(d->>'religion',''), p.religion),
    nationality     = COALESCE(NULLIF(d->>'nationality',''), p.nationality),
    blood_group     = COALESCE(NULLIF(d->>'blood_group',''), p.blood_group),
    date_of_birth   = COALESCE(NULLIF(d->>'date_of_birth','')::date, p.date_of_birth),
    avatar_url      = COALESCE(NULLIF(d->>'avatar_url',''), p.avatar_url),
    landscape_image = COALESCE(NULLIF(d->>'landscape_image',''), p.landscape_image),
    facebook_url    = COALESCE(NULLIF(d->>'facebook_url',''), p.facebook_url),
    instagram_url   = COALESCE(NULLIF(d->>'instagram_url',''), p.instagram_url),
    whatsapp_url    = COALESCE(NULLIF(d->>'whatsapp_url',''), p.whatsapp_url),
    display_order   = COALESCE((d->>'display_order')::int, p.display_order),
    profile_public  = COALESCE((d->>'profile_public')::boolean, p.profile_public),
    show_phone      = COALESCE((d->>'show_phone')::boolean, p.show_phone),
    membership_date = COALESCE(NULLIF(d->>'membership_date','')::date, p.membership_date),
    bn              = p.bn || COALESCE(d->'bn', '{}'::jsonb),
    slug            = CASE WHEN p.slug IS NULL AND NOT EXISTS (SELECT 1 FROM public.profiles x WHERE x.slug = d->>'slug' AND x.id <> _uid)
                           THEN NULLIF(d->>'slug','') ELSE p.slug END,
    member_id       = CASE WHEN imp.member_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles x WHERE x.member_id = imp.member_id AND x.id <> _uid)
                           THEN imp.member_id ELSE p.member_id END,
    membership_status = 'active'
  WHERE p.id = _uid;
  FOREACH r IN ARRAY imp.roles LOOP
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, r) ON CONFLICT (user_id, role) DO NOTHING;
  END LOOP;
  UPDATE public.member_imports SET claimed_by = _uid, claimed_at = now() WHERE email = imp.email;
  PERFORM public._apply_legacy_rows(_uid, imp.email);
  INSERT INTO public.notifications (user_id, title, message, type, category)
  VALUES (_uid, 'Welcome back', 'Your profile, member ID and records from the old website are now linked to this account.', 'success', 'member');
END $$;
REVOKE EXECUTE ON FUNCTION public._claim_member_import(uuid, text) FROM PUBLIC, anon, authenticated;
