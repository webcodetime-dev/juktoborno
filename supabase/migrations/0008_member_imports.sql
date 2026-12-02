-- 0008: members carried over from the old website.
-- A member here has no login yet. They show on the website and in member verification straight away.
-- When they sign up with the same email and confirm it, their profile, role and old member ID are applied automatically.

CREATE TABLE public.member_imports (
  email       text PRIMARY KEY CHECK (email = lower(email)),
  member_id   text UNIQUE,
  roles       public.app_role[] NOT NULL DEFAULT '{principal_member}',
  data        jsonb NOT NULL DEFAULT '{}'::jsonb,   -- profile fields: full_name, position, slug, phone, avatar_url, ...
  claimed_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  claimed_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.member_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage member imports" ON public.member_imports
  FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Apply an imported record to a confirmed account with the same email.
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
  INSERT INTO public.notifications (user_id, title, message, type, category)
  VALUES (_uid, 'Welcome back', 'Your profile and member ID from the old website are now linked to this account.', 'success', 'member');
END $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, address, religion, nationality, date_of_birth, blood_group)
  VALUES (NEW.id, COALESCE(NEW.email,''),
    COALESCE(NEW.raw_user_meta_data->>'full_name',''),
    COALESCE(NEW.raw_user_meta_data->>'phone',''),
    COALESCE(NEW.raw_user_meta_data->>'address',''),
    COALESCE(NEW.raw_user_meta_data->>'religion',''),
    COALESCE(NEW.raw_user_meta_data->>'nationality',''),
    NULLIF(NEW.raw_user_meta_data->>'date_of_birth','')::date,
    COALESCE(NEW.raw_user_meta_data->>'blood_group',''));
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'pending');
  IF NEW.email_confirmed_at IS NOT NULL THEN PERFORM public._claim_member_import(NEW.id, NEW.email); END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public._on_email_confirmed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    PERFORM public._claim_member_import(NEW.id, NEW.email);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_confirmed AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public._on_email_confirmed();

REVOKE EXECUTE ON FUNCTION public._claim_member_import(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._on_email_confirmed() FROM PUBLIC, anon, authenticated;

-- Website roster and verification include members who have not signed up yet.
CREATE OR REPLACE FUNCTION public.get_public_members()
RETURNS TABLE(slug text, full_name text, "position" text, bio text, bn jsonb, avatar_url text, landscape_image text, member_id text, membership_date date, blood_group text, facebook_url text, instagram_url text, whatsapp_url text, phone text, public_email text, role text, display_order integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM (
    SELECT p.slug, p.full_name, p.position, p.bio, p.bn, p.avatar_url, p.landscape_image, p.member_id, p.membership_date,
           p.blood_group, p.facebook_url, p.instagram_url, p.whatsapp_url,
           CASE WHEN p.show_phone THEN p.phone ELSE '' END, p.public_email,
           (SELECT r.role::text FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member') ORDER BY r.role LIMIT 1),
           p.display_order
    FROM public.profiles p
    WHERE p.profile_public AND p.slug IS NOT NULL AND p.membership_status = 'active'
      AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member'))
    UNION ALL
    SELECT i.data->>'slug', i.data->>'full_name', i.data->>'position', COALESCE(i.data->>'bio',''), COALESCE(i.data->'bn','{}'::jsonb),
           NULLIF(i.data->>'avatar_url',''), NULLIF(i.data->>'landscape_image',''), i.member_id, NULLIF(i.data->>'membership_date','')::date,
           COALESCE(i.data->>'blood_group',''), COALESCE(i.data->>'facebook_url',''), COALESCE(i.data->>'instagram_url',''), COALESCE(i.data->>'whatsapp_url',''),
           '', COALESCE(i.data->>'public_email',''),
           CASE WHEN 'exclusive_member' = ANY(i.roles) AND NOT 'principal_member' = ANY(i.roles) THEN 'exclusive_member' ELSE 'principal_member' END,
           COALESCE((i.data->>'display_order')::int, 0)
    FROM public.member_imports i
    WHERE i.claimed_by IS NULL AND COALESCE((i.data->>'profile_public')::boolean, true) AND NULLIF(i.data->>'slug','') IS NOT NULL
  ) m
  ORDER BY m.display_order, m.member_id
$$;

CREATE OR REPLACE FUNCTION public.verify_member(_member_id text)
RETURNS TABLE(slug text, full_name text, "position" text, bn jsonb, avatar_url text, member_id text, membership_date date, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.slug, p.full_name, p.position, p.bn, p.avatar_url, p.member_id, p.membership_date,
    (SELECT r.role::text FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member') LIMIT 1)
  FROM public.profiles p
  WHERE upper(p.member_id) = upper(trim(_member_id)) AND p.membership_status = 'active'
  UNION ALL
  SELECT i.data->>'slug', i.data->>'full_name', i.data->>'position', COALESCE(i.data->'bn','{}'::jsonb), NULLIF(i.data->>'avatar_url',''), i.member_id,
    NULLIF(i.data->>'membership_date','')::date, 'principal_member'
  FROM public.member_imports i
  WHERE i.claimed_by IS NULL AND upper(i.member_id) = upper(trim(_member_id))
$$;
