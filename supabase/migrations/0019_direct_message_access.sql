-- 0019: direct messages between members need the admin's permission.
-- app_settings 'direct_messages' = {"mode": "off" | "selected" | "all", "users": [user ids allowed when mode is "selected"]}.
-- Admins can always message anyone. A member with access can start a chat with any approved member,
-- and the other person can reply. If neither person in a direct chat has access any more, it becomes read-only.

INSERT INTO public.app_settings (key, value) VALUES ('direct_messages', '{"mode": "selected", "users": []}')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.can_dm(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _uid IS NOT NULL AND (
    public.is_admin(_uid) OR (
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role <> 'pending')
      AND COALESCE((
        SELECT CASE s.value->>'mode' WHEN 'all' THEN true WHEN 'selected' THEN COALESCE(s.value->'users', '[]'::jsonb) ? _uid::text ELSE false END
        FROM public.app_settings s WHERE s.key = 'direct_messages'), false)))
$$;

CREATE OR REPLACE FUNCTION public.my_dm_access() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.can_dm(auth.uid()) $$;

CREATE OR REPLACE FUNCTION public.can_post(_cid uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members m JOIN public.conversations c ON c.id = m.conversation_id
    WHERE m.conversation_id = _cid AND m.user_id = _uid AND (NOT c.only_admins_post OR m.role = 'admin' OR public.is_admin(_uid))
      AND (c.type <> 'direct' OR public.can_dm(_uid)
           OR EXISTS (SELECT 1 FROM public.conversation_members o WHERE o.conversation_id = _cid AND o.user_id <> _uid AND public.can_dm(o.user_id)))
  )
$$;

CREATE OR REPLACE FUNCTION public.start_direct_chat(_other uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); k text; cid uuid;
BEGIN
  IF me IS NULL OR _other = me THEN RAISE EXCEPTION 'invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _other AND role <> 'pending') THEN RAISE EXCEPTION 'not approved'; END IF;
  k := least(me::text, _other::text) || ':' || greatest(me::text, _other::text);
  SELECT id INTO cid FROM public.conversations WHERE direct_key = k;
  IF cid IS NULL THEN
    IF NOT public.can_dm(me) THEN RAISE EXCEPTION 'no_dm_access'; END IF;
    INSERT INTO public.conversations (type, direct_key, created_by) VALUES ('direct', k, me) RETURNING id INTO cid;
    INSERT INTO public.conversation_members (conversation_id, user_id) VALUES (cid, me), (cid, _other);
  END IF;
  RETURN cid;
END $$;

REVOKE EXECUTE ON FUNCTION public.can_dm(uuid), public.my_dm_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_dm(uuid), public.my_dm_access() TO authenticated;
