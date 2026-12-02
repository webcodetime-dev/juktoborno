-- Member app: community chat (direct + private groups), tasks with points, automatic fines and penalties
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Settings the admin app can change (points per task, fine amounts, monthly fund day ...)
CREATE TABLE public.app_settings (
  key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Principals read app settings" ON public.app_settings FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Admins manage app settings" ON public.app_settings FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
INSERT INTO public.app_settings (key, value) VALUES
  ('monthly_fund', '{"amount": 0, "due_day": 10, "late_fine": 0, "late_points": -5}'),
  ('task_defaults', '{"points": 10, "late_points": -5}');

-- ---------- Community ----------
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('direct','group')),
  title text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '', avatar_url text,
  only_admins_post boolean NOT NULL DEFAULT false,
  direct_key text UNIQUE,  -- sorted pair of user ids for direct chats
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.conversation_members (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin','member')),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  muted boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX conversation_members_user_idx ON public.conversation_members (user_id);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 8000),
  attachments jsonb NOT NULL DEFAULT '[]',
  reply_to uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  task_id uuid,
  edited_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conv_idx ON public.messages (conversation_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.is_conversation_member(_cid uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversation_members WHERE conversation_id = _cid AND user_id = _uid)
$$;
CREATE OR REPLACE FUNCTION public.can_post(_cid uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members m JOIN public.conversations c ON c.id = m.conversation_id
    WHERE m.conversation_id = _cid AND m.user_id = _uid AND (NOT c.only_admins_post OR m.role = 'admin' OR public.is_admin(_uid))
  )
$$;

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
-- Only members see a conversation, its member list and its messages. Admins create and manage groups.
CREATE POLICY "Members read conversation" ON public.conversations FOR SELECT TO authenticated USING (public.is_conversation_member(id, auth.uid()));
CREATE POLICY "Admins create groups" ON public.conversations FOR INSERT TO authenticated WITH CHECK (type = 'group' AND public.is_admin(auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Admins edit groups" ON public.conversations FOR UPDATE TO authenticated USING (type = 'group' AND public.is_admin(auth.uid())) WITH CHECK (type = 'group' AND public.is_admin(auth.uid()));
CREATE POLICY "Admins delete groups" ON public.conversations FOR DELETE TO authenticated USING (type = 'group' AND public.is_admin(auth.uid()));
CREATE POLICY "Members see co-members" ON public.conversation_members FOR SELECT TO authenticated USING (public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "Admins manage group members" ON public.conversation_members FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Members update own read state" ON public.conversation_members FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Members read messages" ON public.messages FOR SELECT TO authenticated USING (public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "Members send messages" ON public.messages FOR INSERT TO authenticated WITH CHECK (sender_id = auth.uid() AND public.can_post(conversation_id, auth.uid()));
CREATE POLICY "Senders edit own messages" ON public.messages FOR UPDATE TO authenticated USING (sender_id = auth.uid()) WITH CHECK (sender_id = auth.uid());
CREATE POLICY "Admins moderate messages" ON public.messages FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public._on_message_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
  UPDATE public.conversation_members SET last_read_at = NEW.created_at WHERE conversation_id = NEW.conversation_id AND user_id = NEW.sender_id;
  RETURN NEW;
END $$;
CREATE TRIGGER message_insert_touch AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public._on_message_insert();

-- Start (or reopen) a direct chat between two approved members
CREATE OR REPLACE FUNCTION public.start_direct_chat(_other uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); k text; cid uuid;
BEGIN
  IF me IS NULL OR _other = me THEN RAISE EXCEPTION 'invalid'; END IF;
  IF NOT public.is_principal_or_admin(me) AND NOT public.has_role(me, 'exclusive_member') AND NOT public.has_role(me, 'general_member') THEN RAISE EXCEPTION 'not approved'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _other AND role <> 'pending') THEN RAISE EXCEPTION 'not approved'; END IF;
  k := least(me::text, _other::text) || ':' || greatest(me::text, _other::text);
  SELECT id INTO cid FROM public.conversations WHERE direct_key = k;
  IF cid IS NULL THEN
    INSERT INTO public.conversations (type, direct_key, created_by) VALUES ('direct', k, me) RETURNING id INTO cid;
    INSERT INTO public.conversation_members (conversation_id, user_id) VALUES (cid, me), (cid, _other);
  END IF;
  RETURN cid;
END $$;

-- Directory of approved members for starting chats and assigning tasks
CREATE OR REPLACE FUNCTION public.get_member_directory() RETURNS TABLE(id uuid, full_name text, avatar_url text, "position" text, member_id text, roles text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.full_name, p.avatar_url, p.position, p.member_id, array_agg(r.role::text ORDER BY r.role)
  FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
  WHERE r.role <> 'pending' AND EXISTS (SELECT 1 FROM public.user_roles me WHERE me.user_id = auth.uid() AND me.role <> 'pending')
  GROUP BY p.id ORDER BY p.display_order, p.full_name
$$;

-- Unread counts for the inbox
CREATE OR REPLACE FUNCTION public.get_inbox() RETURNS TABLE(conversation_id uuid, type text, title text, avatar_url text, last_message_at timestamptz, last_body text, unread bigint, other_user uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.type, c.title, c.avatar_url, c.last_message_at,
    (SELECT CASE WHEN m.deleted_at IS NULL THEN m.body ELSE '' END FROM public.messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1),
    (SELECT COUNT(*) FROM public.messages m WHERE m.conversation_id = c.id AND m.created_at > me.last_read_at AND m.sender_id IS DISTINCT FROM auth.uid()),
    (SELECT o.user_id FROM public.conversation_members o WHERE c.type = 'direct' AND o.conversation_id = c.id AND o.user_id <> auth.uid() LIMIT 1)
  FROM public.conversations c JOIN public.conversation_members me ON me.conversation_id = c.id AND me.user_id = auth.uid()
  ORDER BY c.last_message_at DESC
$$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages, public.conversation_members, public.notifications;

-- Chat attachments: private bucket, folder per conversation
INSERT INTO storage.buckets (id, name, public) VALUES ('chat','chat',false) ON CONFLICT (id) DO NOTHING;
CREATE POLICY "Members read chat files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat' AND public.is_conversation_member(((storage.foldername(name))[1])::uuid, auth.uid()));
CREATE POLICY "Posters upload chat files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat' AND public.can_post(((storage.foldername(name))[1])::uuid, auth.uid()));

-- ---------- Tasks ----------
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, description text NOT NULL DEFAULT '',
  assigned_to uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL,
  due_at timestamptz,
  points int NOT NULL DEFAULT 10, late_points int NOT NULL DEFAULT -5,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','submitted','approved','rejected','overdue')),
  review_note text NOT NULL DEFAULT '', penalized boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.task_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '', attachments jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Assignee and staff read tasks" ON public.tasks FOR SELECT TO authenticated USING (assigned_to = auth.uid() OR public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Admins and IT manage tasks" ON public.tasks FOR ALL TO authenticated USING (public.is_admin(auth.uid()) OR public.is_it_web_or_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()) OR public.is_it_web_or_admin(auth.uid()));
CREATE POLICY "Assignee reads submissions" ON public.task_submissions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Assignee submits work" ON public.task_submissions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id AND t.assigned_to = auth.uid()));

-- Assignee can only move their own task to in_progress or submitted
CREATE OR REPLACE FUNCTION public.set_task_progress(_task uuid, _status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _status NOT IN ('in_progress','submitted') THEN RAISE EXCEPTION 'invalid status'; END IF;
  UPDATE public.tasks SET status = _status WHERE id = _task AND assigned_to = auth.uid() AND status IN ('todo','in_progress','rejected','overdue');
END $$;

CREATE OR REPLACE FUNCTION public._on_task_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications (user_id, title, message, type, category, priority, due_date)
    VALUES (NEW.assigned_to, 'New task: ' || NEW.title, NEW.description, 'info', 'task', 'high', NEW.due_at::date);
  ELSIF NEW.status <> OLD.status THEN
    IF NEW.status = 'approved' THEN
      INSERT INTO public.rating_events (member_id, action_type, points, reason, created_by)
      VALUES (NEW.assigned_to, 'task_done', NEW.points, 'Task completed: ' || NEW.title, auth.uid());
      INSERT INTO public.notifications (user_id, title, message, type, category)
      VALUES (NEW.assigned_to, 'Task approved', NEW.title || ' (+' || NEW.points || ' points)', 'success', 'task');
    ELSIF NEW.status = 'rejected' THEN
      INSERT INTO public.notifications (user_id, title, message, type, category, priority)
      VALUES (NEW.assigned_to, 'Task needs changes', NEW.title || CASE WHEN NEW.review_note <> '' THEN ': ' || NEW.review_note ELSE '' END, 'warning', 'task', 'high');
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_change AFTER INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public._on_task_change();

-- ---------- Daily automation: overdue tasks and late dues lose points; late dues get a fine ----------
CREATE OR REPLACE FUNCTION public.run_daily_penalties() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t record; d record; cfg jsonb;
BEGIN
  FOR t IN SELECT * FROM public.tasks WHERE due_at < now() AND status IN ('todo','in_progress','rejected') AND NOT penalized LOOP
    UPDATE public.tasks SET status = 'overdue', penalized = true WHERE id = t.id;
    IF t.late_points <> 0 THEN
      INSERT INTO public.rating_events (member_id, action_type, points, reason) VALUES (t.assigned_to, 'task_late', t.late_points, 'Task missed deadline: ' || t.title);
    END IF;
    INSERT INTO public.notifications (user_id, title, message, type, category, priority)
    VALUES (t.assigned_to, 'Task overdue', t.title || ' passed its deadline.', 'warning', 'task', 'high');
  END LOOP;

  SELECT value INTO cfg FROM public.app_settings WHERE key = 'monthly_fund';
  FOR d IN SELECT * FROM public.member_dues WHERE deadline < CURRENT_DATE AND status = 'pending' LOOP
    UPDATE public.member_dues SET status = 'overdue' WHERE id = d.id;
    IF COALESCE((cfg->>'late_points')::int, 0) <> 0 THEN
      INSERT INTO public.rating_events (member_id, action_type, points, reason)
      VALUES (d.member_id, 'due_late', (cfg->>'late_points')::int, 'Late payment: ' || COALESCE(NULLIF(d.category_name,''),'due'));
    END IF;
    IF COALESCE((cfg->>'late_fine')::numeric, 0) > 0 THEN
      INSERT INTO public.member_dues (member_id, category_name, amount, reason, deadline)
      VALUES (d.member_id, 'Fine', (cfg->>'late_fine')::numeric, 'Late: ' || COALESCE(NULLIF(d.category_name,''),'due'), CURRENT_DATE + 7);
    END IF;
  END LOOP;
END $$;
SELECT cron.schedule('daily-penalties', '5 18 * * *', 'SELECT public.run_daily_penalties()');  -- 00:05 Bangladesh time

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public._on_message_insert()','public._on_task_change()','public.run_daily_penalties()'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.start_direct_chat(uuid), public.get_member_directory(), public.get_inbox(), public.set_task_progress(uuid, text) FROM anon;
