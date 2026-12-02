-- 0010: accounts made with "Continue with Google" take the name and photo from Google
-- (raw_user_meta_data.name / .picture) when the sign-up form did not give them.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, address, religion, nationality, date_of_birth, blood_group, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.email,''),
    COALESCE(NULLIF(m->>'full_name',''), NULLIF(m->>'name',''), ''),
    COALESCE(m->>'phone',''),
    COALESCE(m->>'address',''),
    COALESCE(m->>'religion',''),
    COALESCE(m->>'nationality',''),
    NULLIF(m->>'date_of_birth','')::date,
    COALESCE(m->>'blood_group',''),
    NULLIF(COALESCE(m->>'avatar_url', m->>'picture'),''));
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'pending');
  IF NEW.email_confirmed_at IS NOT NULL THEN PERFORM public._claim_member_import(NEW.id, NEW.email); END IF;
  RETURN NEW;
END $$;
