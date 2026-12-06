-- Push notifications to phones and browsers.
--  * push_devices: one row per phone (Android app, Firebase token) or browser (web push endpoint).
--  * push_queue:   one row per person per push. Filled by triggers on notifications (the bell inbox),
--                  chat messages and notices; emptied by the push-send edge function.
--  * push_config:  keys for sending (Firebase service account, VAPID keys). No one but the
--                  service role can read it; admins can only write it through admin_set_push_config.
-- The edge function is woken by pg_net right after a push is queued, and by a cron job every
-- minute for anything left over (retries).

CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE public.push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('fcm','web')),
  token text NOT NULL UNIQUE CHECK (length(token) BETWEEN 20 AND 1000),
  p256dh text, auth text,
  platform text NOT NULL DEFAULT '', label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  last_ok_at timestamptz, last_error text NOT NULL DEFAULT '', fail_count int NOT NULL DEFAULT 0
);
CREATE INDEX push_devices_user_idx ON public.push_devices (user_id);
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own devices" ON public.push_devices FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE TABLE public.push_config (
  key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.push_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_config FROM anon, authenticated;

CREATE TABLE public.push_queue (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL, body text NOT NULL DEFAULT '', url text NOT NULL DEFAULT '/', tag text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','failed','no_device')),
  attempts int NOT NULL DEFAULT 0, result text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz
);
CREATE INDEX push_queue_status_idx ON public.push_queue (status, id);
CREATE INDEX push_queue_user_idx ON public.push_queue (user_id, id DESC);
ALTER TABLE public.push_queue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read push log" ON public.push_queue FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

-- ---------- Queue and wake-up ----------
CREATE OR REPLACE FUNCTION public._push_kick() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://onvvdaoovcprojjhsvgj.supabase.co/functions/v1/push-send',
    body := '{}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 10000);
EXCEPTION WHEN others THEN NULL;  -- a push must never block the action that caused it
END $$;

CREATE OR REPLACE FUNCTION public._push_claim(_n int DEFAULT 100) RETURNS SETOF public.push_queue
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.push_queue q SET status = 'sending', attempts = q.attempts + 1
  WHERE q.id IN (SELECT id FROM public.push_queue WHERE status = 'queued' ORDER BY id LIMIT least(greatest(_n, 1), 500) FOR UPDATE SKIP LOCKED)
  RETURNING q.*
$$;

CREATE OR REPLACE FUNCTION public._push_cron() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.push_queue SET status = CASE WHEN attempts >= 4 THEN 'failed' ELSE 'queued' END,
    result = CASE WHEN attempts >= 4 THEN 'gave up' ELSE result END
  WHERE status = 'sending' AND created_at < now() - interval '3 minutes';
  DELETE FROM public.push_queue WHERE created_at < now() - interval '30 days';
  IF EXISTS (SELECT 1 FROM public.push_queue WHERE status = 'queued' AND created_at < now() - interval '20 seconds') THEN
    PERFORM public._push_kick();
  END IF;
END $$;

-- Which page a bell notification opens
CREATE OR REPLACE FUNCTION public._notif_url(_category text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN _category IN ('task','tasks') THEN '/tasks'
    WHEN _category IN ('due','payment','finance','late_fine','fund') THEN '/fund'
    WHEN _category IN ('late_points','points') THEN '/points'
    ELSE '/notifications' END
$$;

-- Every bell notification also goes to the person's phone
CREATE OR REPLACE FUNCTION public._push_on_notifications() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO public.push_queue (user_id, title, body, url, tag, source)
  SELECT r.user_id, left(r.title, 120), left(coalesce(r.message, ''), 400), public._notif_url(r.category), 'n-' || r.id, 'notification'
  FROM new_rows r;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n > 0 THEN PERFORM public._push_kick(); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER notifications_push AFTER INSERT ON public.notifications
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public._push_on_notifications();

-- New chat messages go to everyone else in the chat who has not muted it
CREATE OR REPLACE FUNCTION public._push_on_messages() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO public.push_queue (user_id, title, body, url, tag, source)
  SELECT cm.user_id,
    left(CASE WHEN c.type = 'group' THEN coalesce(nullif(c.title, ''), 'গ্রুপ') ELSE coalesce(nullif(p.full_name, ''), 'নতুন মেসেজ') END, 120),
    left(CASE WHEN c.type = 'group' THEN coalesce(nullif(p.full_name, ''), 'কেউ') || ': ' ELSE '' END
      || CASE WHEN btrim(m.body) <> '' THEN regexp_replace(m.body, '\s+', ' ', 'g')
              WHEN jsonb_array_length(m.attachments) > 0 THEN '📎 ফাইল পাঠিয়েছেন'
              ELSE 'নতুন মেসেজ' END, 300),
    '/chat/' || c.id, 'chat-' || c.id, 'chat'
  FROM new_rows m
  JOIN public.conversations c ON c.id = m.conversation_id
  JOIN public.conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id IS DISTINCT FROM m.sender_id AND NOT cm.muted
  LEFT JOIN public.profiles p ON p.id = m.sender_id
  WHERE m.sender_id IS NOT NULL AND m.deleted_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n > 0 THEN PERFORM public._push_kick(); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER messages_push AFTER INSERT ON public.messages
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public._push_on_messages();

-- A new notice goes to every principal member and admin
CREATE OR REPLACE FUNCTION public._push_on_notices() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO public.push_queue (user_id, title, body, url, tag, source)
  SELECT u.user_id, left('📢 ' || r.title, 120), left(regexp_replace(coalesce(r.body, ''), '\s+', ' ', 'g'), 300), '/notices', 'notice-' || r.id, 'notice'
  FROM new_rows r
  CROSS JOIN (SELECT DISTINCT user_id FROM public.user_roles WHERE role IN ('principal_member', 'admin')) u
  WHERE r.publish_at <= now() + interval '1 minute' AND u.user_id IS DISTINCT FROM r.created_by;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n > 0 THEN PERFORM public._push_kick(); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER notices_push AFTER INSERT ON public.notices
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public._push_on_notices();

-- ---------- What the apps call ----------
-- Save this phone or browser for the signed-in person (moves it over if someone else used it before)
CREATE OR REPLACE FUNCTION public.register_push_device(_kind text, _token text, _p256dh text DEFAULT NULL, _auth text DEFAULT NULL, _platform text DEFAULT '', _label text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF _kind NOT IN ('fcm', 'web') OR _token IS NULL OR length(_token) NOT BETWEEN 20 AND 1000 THEN RAISE EXCEPTION 'bad device'; END IF;
  IF _kind = 'web' AND (_token !~ '^https://' OR coalesce(_p256dh, '') = '' OR coalesce(_auth, '') = '') THEN RAISE EXCEPTION 'bad device'; END IF;
  INSERT INTO public.push_devices (user_id, kind, token, p256dh, auth, platform, label)
  VALUES (auth.uid(), _kind, _token, _p256dh, _auth, left(coalesce(_platform, ''), 40), left(coalesce(_label, ''), 120))
  ON CONFLICT (token) DO UPDATE SET user_id = auth.uid(), kind = EXCLUDED.kind, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
    platform = EXCLUDED.platform, label = EXCLUDED.label, last_seen_at = now(), fail_count = 0, last_error = '';
  -- one phone keeps one Android-app token: drop older tokens of the same phone label for this person
  IF _kind = 'fcm' AND coalesce(_label, '') <> '' THEN
    DELETE FROM public.push_devices WHERE user_id = auth.uid() AND kind = 'fcm' AND label = _label AND token <> _token;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.unregister_push_device(_token text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.push_devices WHERE token = _token AND user_id = auth.uid()
$$;

-- A phone or browser got a new token by itself. Knowing the old one is the proof.
CREATE OR REPLACE FUNCTION public.swap_push_token(_old text, _new text, _p256dh text DEFAULT NULL, _auth text DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.push_devices;
BEGIN
  IF _new IS NULL OR length(_new) NOT BETWEEN 20 AND 1000 OR _old = _new THEN RETURN false; END IF;
  SELECT * INTO d FROM public.push_devices WHERE token = _old;
  IF NOT FOUND THEN RETURN false; END IF;
  IF d.kind = 'web' AND (_new !~ '^https://' OR coalesce(_p256dh, '') = '' OR coalesce(_auth, '') = '') THEN RETURN false; END IF;
  DELETE FROM public.push_devices WHERE token = _new;
  UPDATE public.push_devices SET token = _new, p256dh = coalesce(_p256dh, p256dh), auth = coalesce(_auth, auth), last_seen_at = now(), fail_count = 0, last_error = ''
  WHERE id = d.id;
  RETURN true;
END $$;

-- Keys the apps need (public parts only)
CREATE OR REPLACE FUNCTION public.push_public_config() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'vapid', (SELECT value->>'publicKey' FROM public.push_config WHERE key = 'vapid'),
    'android', (SELECT value FROM public.push_config WHERE key = 'android'))
$$;

-- "Send me a test" button
CREATE OR REPLACE FUNCTION public.send_test_push() RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF EXISTS (SELECT 1 FROM public.push_queue WHERE user_id = auth.uid() AND source = 'test' AND created_at > now() - interval '10 seconds') THEN
    RAISE EXCEPTION 'wait';
  END IF;
  SELECT count(*) INTO n FROM public.push_devices WHERE user_id = auth.uid();
  INSERT INTO public.push_queue (user_id, title, body, url, tag, source)
  VALUES (auth.uid(), 'টেস্ট নোটিফিকেশন ✅', 'এটা দেখতে পেলে আপনার ফোনে নোটিফিকেশন ঠিকমতো আসছে।', '/more', 'test', 'test');
  PERFORM public._push_kick();
  RETURN n;
END $$;

-- What happened to my last test (for the settings card)
CREATE OR REPLACE FUNCTION public.my_last_test_push() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT to_jsonb(x) FROM (SELECT status, result, created_at, sent_at FROM public.push_queue
    WHERE user_id = auth.uid() AND source = 'test' ORDER BY id DESC LIMIT 1) x
$$;

-- ---------- Admin ----------
CREATE OR REPLACE FUNCTION public.admin_set_push_config(_key text, _value jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c jsonb; v jsonb;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'admins only'; END IF;
  IF _key = 'fcm_service_account' THEN
    IF _value->>'type' <> 'service_account' OR coalesce(_value->>'project_id', '') = '' OR coalesce(_value->>'client_email', '') = ''
       OR coalesce(_value->>'private_key', '') NOT LIKE '-----BEGIN PRIVATE KEY-----%' THEN
      RAISE EXCEPTION 'not_service_account';
    END IF;
    v := jsonb_build_object('project_id', _value->>'project_id', 'client_email', _value->>'client_email', 'private_key', _value->>'private_key');
  ELSIF _key = 'android' THEN
    -- google-services.json from Firebase: keep only what the app needs to start Firebase
    SELECT cl INTO c FROM jsonb_array_elements(coalesce(_value->'client', '[]'::jsonb)) cl
      WHERE cl #>> '{client_info,android_client_info,package_name}' = 'org.juktoborno.app' LIMIT 1;
    IF c IS NULL THEN RAISE EXCEPTION 'no_android_app'; END IF;
    v := jsonb_build_object(
      'projectId', _value #>> '{project_info,project_id}',
      'senderId', _value #>> '{project_info,project_number}',
      'appId', c #>> '{client_info,mobilesdk_app_id}',
      'apiKey', c #>> '{api_key,0,current_key}');
    IF v->>'projectId' IS NULL OR v->>'senderId' IS NULL OR v->>'appId' IS NULL OR v->>'apiKey' IS NULL THEN RAISE EXCEPTION 'bad_google_services'; END IF;
  ELSE
    RAISE EXCEPTION 'bad key';
  END IF;
  INSERT INTO public.push_config (key, value, updated_at) VALUES (_key, v, now())
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  RETURN public.admin_push_status();
END $$;

CREATE OR REPLACE FUNCTION public.admin_push_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE sa jsonb; an jsonb;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'admins only'; END IF;
  SELECT value INTO sa FROM public.push_config WHERE key = 'fcm_service_account';
  SELECT value INTO an FROM public.push_config WHERE key = 'android';
  RETURN jsonb_build_object(
    'service_account', sa IS NOT NULL, 'service_project', sa->>'project_id',
    'android', an IS NOT NULL, 'android_project', an->>'projectId',
    'vapid', EXISTS (SELECT 1 FROM public.push_config WHERE key = 'vapid'),
    'queued', (SELECT count(*) FROM public.push_queue WHERE status IN ('queued', 'sending')),
    'sent_24h', (SELECT count(*) FROM public.push_queue WHERE status = 'sent' AND created_at > now() - interval '24 hours'),
    'failed_24h', (SELECT count(*) FROM public.push_queue WHERE status IN ('failed', 'no_device') AND created_at > now() - interval '24 hours'));
END $$;

-- One row per member: which phones and browsers get pushes, and when one last arrived
CREATE OR REPLACE FUNCTION public.admin_push_devices() RETURNS TABLE(user_id uuid, full_name text, avatar_url text, member_id text, "position" text,
  android int, web int, last_ok_at timestamptz, last_seen_at timestamptz, last_error text, devices jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'admins only'; END IF;
  RETURN QUERY
  SELECT p.id, p.full_name, p.avatar_url, p.member_id, p.position,
    count(d.id) FILTER (WHERE d.kind = 'fcm')::int, count(d.id) FILTER (WHERE d.kind = 'web')::int,
    max(d.last_ok_at), max(d.last_seen_at),
    coalesce((SELECT d2.last_error FROM public.push_devices d2 WHERE d2.user_id = p.id AND d2.last_error <> '' ORDER BY d2.last_seen_at DESC LIMIT 1), ''),
    coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'platform', d.platform, 'label', d.label, 'last_ok_at', d.last_ok_at,
      'last_seen_at', d.last_seen_at, 'last_error', d.last_error) ORDER BY d.last_seen_at DESC) FILTER (WHERE d.id IS NOT NULL), '[]'::jsonb)
  FROM public.profiles p
  LEFT JOIN public.push_devices d ON d.user_id = p.id
  WHERE EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role <> 'pending')
  GROUP BY p.id
  ORDER BY count(d.id) = 0 DESC, p.display_order, p.full_name;
END $$;

-- ---------- Who may call what ----------
REVOKE ALL ON FUNCTION public._push_kick() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._push_claim(int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._push_cron() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._push_on_notifications() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._push_on_messages() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._push_on_notices() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._push_claim(int) TO service_role;
REVOKE ALL ON FUNCTION public.register_push_device(text, text, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unregister_push_device(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.send_test_push() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_last_test_push() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_push_config(text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_push_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_push_devices() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_device(text, text, text, text, text, text), public.unregister_push_device(text),
  public.send_test_push(), public.my_last_test_push(), public.admin_set_push_config(text, jsonb), public.admin_push_status(), public.admin_push_devices() TO authenticated;
GRANT EXECUTE ON FUNCTION public.swap_push_token(text, text, text, text), public.push_public_config() TO anon, authenticated;

SELECT cron.schedule('push-retry', '* * * * *', $cron$SELECT public._push_cron()$cron$);
