-- Roles, profiles, member IDs, public member directory
CREATE TYPE public.app_role AS ENUM ('admin','principal_member','exclusive_member','general_member','pending','finance_secretary','deputy_finance_secretary','writer','dos','it_web_secretary');

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  full_name text NOT NULL DEFAULT '',
  slug text UNIQUE,
  position text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  public_email text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  religion text NOT NULL DEFAULT '',
  nationality text NOT NULL DEFAULT '',
  blood_group text NOT NULL DEFAULT '',
  date_of_birth date,
  avatar_url text,
  landscape_image text,
  facebook_url text NOT NULL DEFAULT '',
  instagram_url text NOT NULL DEFAULT '',
  whatsapp_url text NOT NULL DEFAULT '',
  custom_fields jsonb NOT NULL DEFAULT '[]',
  bn jsonb NOT NULL DEFAULT '{}',
  member_id text UNIQUE,
  membership_date date,
  membership_status text NOT NULL DEFAULT 'active',
  profile_public boolean NOT NULL DEFAULT true,
  show_phone boolean NOT NULL DEFAULT false,
  display_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.has_role(_uid,'admin') $$;
CREATE OR REPLACE FUNCTION public.is_principal_or_admin(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','principal_member','finance_secretary','deputy_finance_secretary','writer','dos','it_web_secretary'))
$$;
CREATE OR REPLACE FUNCTION public.is_finance_or_admin(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','finance_secretary','deputy_finance_secretary'))
$$;
CREATE OR REPLACE FUNCTION public.is_writer_or_admin(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','writer'))
$$;
CREATE OR REPLACE FUNCTION public.is_dos_or_admin(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','dos'))
$$;
CREATE OR REPLACE FUNCTION public.is_it_web_or_admin(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','it_web_secretary'))
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own profile or staff can read" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "Admins update any profile" ON public.profiles FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins delete profiles" ON public.profiles FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Users view own roles, staff view all" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Non-admins cannot change their member ID, position or status
CREATE OR REPLACE FUNCTION public._guard_profile_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) THEN
    NEW.member_id := OLD.member_id;
    NEW.membership_date := OLD.membership_date;
    NEW.membership_status := OLD.membership_status;
    NEW.display_order := OLD.display_order;
    NEW.position := OLD.position;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_profile_fields BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public._guard_profile_fields();

-- Member IDs: JBOPM01 (principal), JBOEM01 (exclusive)
CREATE SEQUENCE public.member_id_seq_principal;
CREATE SEQUENCE public.member_id_seq_exclusive;
CREATE OR REPLACE FUNCTION public.format_member_id(_prefix text, _n bigint) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT _prefix || lpad(_n::text, 2, '0')
$$;
CREATE OR REPLACE FUNCTION public.assign_member_id(_user_id uuid, _role public.app_role) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing text; prefix text; next_n bigint; new_id text;
BEGIN
  IF _role NOT IN ('principal_member','exclusive_member') THEN RETURN NULL; END IF;
  SELECT member_id INTO existing FROM public.profiles WHERE id = _user_id;
  prefix := CASE WHEN _role = 'principal_member' THEN 'JBOPM' ELSE 'JBOEM' END;
  IF existing IS NOT NULL AND existing LIKE prefix || '%' THEN RETURN existing; END IF;
  LOOP
    next_n := CASE WHEN _role = 'principal_member' THEN nextval('public.member_id_seq_principal') ELSE nextval('public.member_id_seq_exclusive') END;
    new_id := public.format_member_id(prefix, next_n);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE member_id = new_id);
  END LOOP;
  UPDATE public.profiles SET member_id = new_id, membership_date = COALESCE(membership_date, CURRENT_DATE) WHERE id = _user_id;
  RETURN new_id;
END $$;
CREATE OR REPLACE FUNCTION public._on_role_assign_member_id() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.assign_member_id(NEW.user_id, NEW.role);
  IF NEW.role <> 'pending' THEN
    DELETE FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'pending';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER user_roles_assign_member_id AFTER INSERT ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public._on_role_assign_member_id();

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Public member directory: only safe fields of public principal/exclusive members
CREATE OR REPLACE FUNCTION public.get_public_members() RETURNS TABLE(
  slug text, full_name text, "position" text, bio text, bn jsonb, avatar_url text, landscape_image text,
  member_id text, membership_date date, blood_group text, facebook_url text, instagram_url text, whatsapp_url text,
  phone text, public_email text, role text, display_order int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.slug, p.full_name, p.position, p.bio, p.bn, p.avatar_url, p.landscape_image, p.member_id, p.membership_date,
         p.blood_group, p.facebook_url, p.instagram_url, p.whatsapp_url,
         CASE WHEN p.show_phone THEN p.phone ELSE '' END, p.public_email,
         (SELECT r.role::text FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member') ORDER BY r.role LIMIT 1),
         p.display_order
  FROM public.profiles p
  WHERE p.profile_public AND p.slug IS NOT NULL AND p.membership_status = 'active'
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member'))
  ORDER BY p.display_order, p.member_id
$$;
CREATE OR REPLACE FUNCTION public.verify_member(_member_id text) RETURNS TABLE(
  slug text, full_name text, "position" text, bn jsonb, avatar_url text, member_id text, membership_date date, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.slug, p.full_name, p.position, p.bn, p.avatar_url, p.member_id, p.membership_date,
    (SELECT r.role::text FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member') LIMIT 1)
  FROM public.profiles p
  WHERE upper(p.member_id) = upper(trim(_member_id)) AND p.membership_status = 'active'
$$;
GRANT EXECUTE ON FUNCTION public.get_public_members() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_member(text) TO anon, authenticated;
