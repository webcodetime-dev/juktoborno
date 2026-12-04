-- 0017: invite links for new principal members.
-- An admin makes a private link (juktoborno.org/invite/<token>). The person opens it, adds photos and
-- details, picks a password for the member app, and submits. The form is sent to the
-- `member-invite` edge function, which creates the login with Supabase Auth (the password goes
-- straight to Auth and is never stored in our tables) and then calls the functions below.
-- On approval the details become a member_imports row, which links to the login automatically.

CREATE TABLE public.member_invites (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token         text NOT NULL UNIQUE DEFAULT replace(replace(rtrim(encode(extensions.gen_random_bytes(18), 'base64'), '='), '+', '-'), '/', '_'),
  label         text NOT NULL DEFAULT '',            -- who the link is for (admin's note)
  position      text NOT NULL DEFAULT '',            -- planned position (can change on approval)
  position_bn   text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','processing','submitted','approved','rejected','revoked')),
  expires_at    timestamptz NOT NULL DEFAULT now() + interval '7 days',
  data          jsonb NOT NULL DEFAULT '{}'::jsonb,  -- the submitted form
  email         text,
  account       text NOT NULL DEFAULT '' CHECK (account IN ('','created','existing')),
  processing_at timestamptz,
  submitted_at  timestamptz,
  decided_at    timestamptz,
  decided_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reject_reason text NOT NULL DEFAULT '',
  member_code   text,
  created_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX member_invites_status ON public.member_invites (status, created_at DESC);
ALTER TABLE public.member_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage member invites" ON public.member_invites FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Is this link still usable? (used by the storage policy, so photos can only go into an open link's folder)
CREATE OR REPLACE FUNCTION public.member_invite_open(_token text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.member_invites WHERE token = _token AND status IN ('open','processing') AND expires_at > now())
$$;

-- What the form page needs to know about a link. Nothing private.
CREATE OR REPLACE FUNCTION public.get_member_invite(_token text)
RETURNS TABLE(state text, label text, "position" text, position_bn text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN i.status IN ('open','processing') AND i.expires_at <= now() THEN 'expired'
              WHEN i.status = 'processing' THEN 'open'
              WHEN i.status IN ('submitted','approved') THEN 'submitted'
              WHEN i.status IN ('rejected','revoked') THEN 'closed'
              ELSE i.status END,
         i.label, i.position, i.position_bn, i.expires_at
  FROM public.member_invites i WHERE i.token = _token
$$;

-- Checks the form and returns a cleaned copy. Raises a readable error for the first problem.
CREATE OR REPLACE FUNCTION public._clean_invite_form(_token text, d jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  t text := 'https://onvvdaoovcprojjhsvgj.supabase.co/storage/v1/object/public/applications/' || _token || '/';
  name text := btrim(coalesce(d->>'full_name',''));
  name_bn text := btrim(coalesce(d->>'full_name_bn',''));
  dob date; phone text; email text; fb text; ig text; addr text; mode text; blood text;
BEGIN
  IF length(name) < 2 OR length(name) > 80 THEN RAISE EXCEPTION 'name' USING ERRCODE = '22023'; END IF;
  IF length(name_bn) > 80 THEN RAISE EXCEPTION 'name' USING ERRCODE = '22023'; END IF;
  IF coalesce(d->>'avatar_url','') NOT LIKE t || '%' THEN RAISE EXCEPTION 'avatar' USING ERRCODE = '22023'; END IF;
  IF coalesce(d->>'landscape_image','') NOT LIKE t || '%' THEN RAISE EXCEPTION 'cover' USING ERRCODE = '22023'; END IF;
  BEGIN dob := (d->>'date_of_birth')::date; EXCEPTION WHEN others THEN dob := NULL; END;
  IF dob IS NULL OR dob > current_date - interval '8 years' OR dob < date '1940-01-01' THEN RAISE EXCEPTION 'dob' USING ERRCODE = '22023'; END IF;
  blood := coalesce(d->>'blood_group','');
  IF blood NOT IN ('A+','A-','B+','B-','AB+','AB-','O+','O-') THEN RAISE EXCEPTION 'blood' USING ERRCODE = '22023'; END IF;
  phone := regexp_replace(coalesce(d->>'phone',''), '[^0-9]', '', 'g');
  IF phone ~ '^8801[3-9][0-9]{8}$' THEN phone := substr(phone, 3); END IF;
  IF phone !~ '^01[3-9][0-9]{8}$' THEN RAISE EXCEPTION 'phone' USING ERRCODE = '22023'; END IF;
  addr := btrim(coalesce(d->>'address',''));
  IF length(addr) < 5 OR length(addr) > 400 THEN RAISE EXCEPTION 'address' USING ERRCODE = '22023'; END IF;
  fb := btrim(coalesce(d->>'facebook_url',''));
  IF fb !~* '^https://([a-z0-9-]+\.)?(facebook\.com|fb\.com)/\S+$' OR length(fb) > 300 THEN RAISE EXCEPTION 'facebook' USING ERRCODE = '22023'; END IF;
  ig := btrim(coalesce(d->>'instagram_url',''));
  IF ig <> '' AND (ig !~* '^https://(www\.)?instagram\.com/\S+$' OR length(ig) > 300) THEN RAISE EXCEPTION 'instagram' USING ERRCODE = '22023'; END IF;
  mode := coalesce(d->>'active_mode','');
  IF mode NOT IN ('online','offline','both') THEN RAISE EXCEPTION 'active' USING ERRCODE = '22023'; END IF;
  email := lower(btrim(coalesce(d->>'email','')));
  IF email !~ '^[a-z0-9._%+-]+@(gmail|googlemail)\.com$' THEN RAISE EXCEPTION 'email' USING ERRCODE = '22023'; END IF;
  IF coalesce((d->>'followed_facebook')::boolean, false) IS NOT TRUE OR coalesce((d->>'followed_instagram')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'follow' USING ERRCODE = '22023'; END IF;
  IF coalesce((d->>'agreed_rules')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'rules' USING ERRCODE = '22023'; END IF;
  RETURN jsonb_build_object(
    'full_name', name, 'full_name_bn', name_bn, 'avatar_url', d->>'avatar_url', 'landscape_image', d->>'landscape_image',
    'date_of_birth', dob, 'blood_group', blood, 'phone', phone, 'address', addr,
    'facebook_url', fb, 'instagram_url', ig, 'active_mode', mode, 'email', email,
    'followed_facebook', true, 'followed_instagram', true, 'agreed_rules', true);
END $$;

-- Step 1 (edge function): check the form and hold the link so it cannot be used twice at once.
CREATE OR REPLACE FUNCTION public.begin_member_invite(_token text, _data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE clean jsonb; n int;
BEGIN
  clean := public._clean_invite_form(_token, _data);
  IF EXISTS (SELECT 1 FROM public.member_imports WHERE email = clean->>'email')
     OR EXISTS (SELECT 1 FROM public.member_invites WHERE email = clean->>'email' AND status IN ('submitted','approved') AND token <> _token) THEN
    RAISE EXCEPTION 'email_taken' USING ERRCODE = '22023';
  END IF;
  UPDATE public.member_invites SET status = 'processing', processing_at = now()
  WHERE token = _token AND expires_at > now()
    AND (status = 'open' OR (status = 'processing' AND processing_at < now() - interval '2 minutes'));
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'link' USING ERRCODE = '22023'; END IF;
  RETURN clean;
END $$;

-- Step 2: save the form once the login exists (or already existed).
CREATE OR REPLACE FUNCTION public.finish_member_invite(_token text, _data jsonb, _account text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE clean jsonb := public._clean_invite_form(_token, _data);
BEGIN
  UPDATE public.member_invites SET status = 'submitted', data = clean, email = clean->>'email', account = _account, submitted_at = now()
  WHERE token = _token AND status = 'processing';
  IF NOT FOUND THEN RAISE EXCEPTION 'link' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.notifications (user_id, title, message, type, category)
  SELECT r.user_id, 'New member form', (clean->>'full_name') || ' filled in their invite link. Review it in the admin panel › Invite links.', 'info', 'member'
  FROM public.user_roles r WHERE r.role = 'admin';
END $$;

-- If making the login failed, open the link again.
CREATE OR REPLACE FUNCTION public.release_member_invite(_token text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.member_invites SET status = 'open', processing_at = NULL WHERE token = _token AND status = 'processing'
$$;

-- Admin: is there a login for each submitted email, and is it confirmed?
CREATE OR REPLACE FUNCTION public.member_invite_logins()
RETURNS TABLE(invite_id uuid, has_login boolean, member_linked boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT i.id, u.id IS NOT NULL,
         EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'principal_member')
  FROM public.member_invites i
  LEFT JOIN auth.users u ON lower(u.email) = i.email
  WHERE public.is_admin(auth.uid()) AND i.email IS NOT NULL
$$;

-- Next free principal member ID (JBOPM23 …).
CREATE OR REPLACE FUNCTION public.next_principal_member_id() RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT coalesce(max(substring(member_id FROM '^JBOPM([0-9]+)$')::int), 0) + 1 INTO n
  FROM (SELECT member_id FROM public.profiles UNION ALL SELECT member_id FROM public.member_imports) x WHERE member_id ~ '^JBOPM[0-9]+$';
  RETURN public.format_member_id('JBOPM', n);
END $$;

-- Admin approves: the details become a member record. If the login is already confirmed it links now,
-- otherwise it links the moment they sign in for the first time with that Gmail.
CREATE OR REPLACE FUNCTION public.approve_member_invite(_id uuid, _position text, _position_bn text, _member_id text, _join_date date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE inv public.member_invites; d jsonb; base text; s text; k int := 1; uid uuid; confirmed boolean; mid text;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO inv FROM public.member_invites WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR inv.status <> 'submitted' THEN RAISE EXCEPTION 'This form is not waiting for approval.'; END IF;
  d := inv.data;
  mid := upper(btrim(coalesce(_member_id, '')));
  IF mid !~ '^JBO(PM|EM)[0-9]{2,}$' THEN RAISE EXCEPTION 'Member ID should look like JBOPM23.'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE member_id = mid) OR EXISTS (SELECT 1 FROM public.member_imports WHERE member_id = mid) THEN
    RAISE EXCEPTION 'Member ID % is already used.', mid;
  END IF;
  IF EXISTS (SELECT 1 FROM public.member_imports WHERE email = inv.email) THEN RAISE EXCEPTION 'This Gmail already belongs to a member record.'; END IF;
  base := trim(BOTH '-' FROM regexp_replace(lower(d->>'full_name'), '[^a-z0-9]+', '-', 'g'));
  IF base = '' THEN base := lower(mid); END IF;
  s := base;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE slug = s) OR EXISTS (SELECT 1 FROM public.member_imports WHERE data->>'slug' = s) LOOP
    k := k + 1; s := base || '-' || k;
  END LOOP;
  INSERT INTO public.member_imports (email, member_id, roles, data) VALUES (inv.email, mid, '{principal_member}', jsonb_build_object(
    'full_name', d->>'full_name', 'position', btrim(_position), 'slug', s,
    'phone', d->>'phone', 'address', d->>'address', 'blood_group', d->>'blood_group', 'date_of_birth', d->>'date_of_birth',
    'avatar_url', d->>'avatar_url', 'landscape_image', d->>'landscape_image',
    'facebook_url', d->>'facebook_url', 'instagram_url', coalesce(d->>'instagram_url',''),
    'membership_date', coalesce(_join_date, current_date), 'profile_public', true, 'display_order', 100,
    'bn', jsonb_strip_nulls(jsonb_build_object('full_name', NULLIF(d->>'full_name_bn',''), 'position', NULLIF(btrim(_position_bn),'')))));
  UPDATE public.member_invites SET status = 'approved', decided_at = now(), decided_by = auth.uid(), member_code = mid,
    position = btrim(_position), position_bn = btrim(_position_bn) WHERE id = _id;
  SELECT u.id, u.email_confirmed_at IS NOT NULL INTO uid, confirmed FROM auth.users u WHERE lower(u.email) = inv.email LIMIT 1;
  IF uid IS NOT NULL AND confirmed THEN PERFORM public._claim_member_import(uid, inv.email); END IF;
  RETURN jsonb_build_object('member_id', mid, 'slug', s, 'linked', coalesce(uid IS NOT NULL AND confirmed, false));
END $$;

REVOKE EXECUTE ON FUNCTION public._clean_invite_form(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.begin_member_invite(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finish_member_invite(text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_member_invite(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_member_invite(text, jsonb), public.finish_member_invite(text, jsonb, text), public.release_member_invite(text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.member_invite_logins(), public.next_principal_member_id(), public.approve_member_invite(uuid, text, text, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_member_invite(text), public.member_invite_open(text) TO anon, authenticated;

-- Photos from the invite form: public to view (they become profile photos), uploadable only into an open link's folder.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('applications', 'applications', true, 6291456, ARRAY['image/webp','image/jpeg','image/png'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
CREATE POLICY "Invite photos upload into open links" ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'applications' AND public.member_invite_open((storage.foldername(name))[1]));
CREATE POLICY "Admins manage invite photos" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'applications' AND public.is_admin(auth.uid())) WITH CHECK (bucket_id = 'applications' AND public.is_admin(auth.uid()));
