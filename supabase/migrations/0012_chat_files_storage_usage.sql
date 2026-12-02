-- 0012: chat files move to Cloudflare R2 (served by the juktoborno-files worker at files.juktoborno.org).
-- The worker asks these functions, with the member's own login token, whether they may upload or open a file.

CREATE OR REPLACE FUNCTION public.chat_can_upload(_conv uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND public.can_post(_conv, auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.chat_is_member(_conv uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (public.is_conversation_member(_conv, auth.uid()) OR public.is_admin(auth.uid()))
$$;

REVOKE EXECUTE ON FUNCTION public.chat_can_upload(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.chat_is_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_can_upload(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_is_member(uuid) TO authenticated;

-- Storage used, for the admin dashboard meter. Free plan limits: 500 MB database, 1 GB files.
CREATE OR REPLACE FUNCTION public.get_storage_usage()
RETURNS TABLE(db_bytes bigint, files_bytes bigint, messages bigint, chat_files bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY SELECT
    pg_database_size(current_database())::bigint,
    COALESCE((SELECT SUM((o.metadata->>'size')::bigint) FROM storage.objects o), 0)::bigint,
    (SELECT COUNT(*) FROM public.messages)::bigint,
    (SELECT COALESCE(SUM(jsonb_array_length(m.attachments)), 0) FROM public.messages m WHERE m.deleted_at IS NULL)::bigint;
END $$;
REVOKE EXECUTE ON FUNCTION public.get_storage_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_storage_usage() TO authenticated;

-- Daily: if the database or Supabase files pass 80% of the free limit, tell the admins (at most once a week).
CREATE OR REPLACE FUNCTION public._check_storage_usage()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u record; msg text := '';
BEGIN
  SELECT * INTO u FROM public.get_storage_usage();
  IF u.db_bytes > 0.8 * 500 * 1024 * 1024 THEN msg := msg || 'Database ' || pg_size_pretty(u.db_bytes) || ' of 500 MB. '; END IF;
  IF u.files_bytes > 0.8 * 1024 * 1024 * 1024 THEN msg := msg || 'Files ' || pg_size_pretty(u.files_bytes) || ' of 1 GB. '; END IF;
  IF msg = '' THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.notifications WHERE category = 'storage' AND created_at > now() - interval '7 days') THEN RETURN; END IF;
  INSERT INTO public.notifications (user_id, title, message, type, category, priority)
  SELECT DISTINCT ur.user_id, 'Storage is almost full', msg || 'Open the admin app to see details.', 'warning', 'storage', 'high'
  FROM public.user_roles ur WHERE ur.role = 'admin';
END $$;
REVOKE EXECUTE ON FUNCTION public._check_storage_usage() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('storage-usage-check', '20 3 * * *', $$SELECT public._check_storage_usage()$$);
