-- Notices, meetings, duties, points, notification templates, push, member documents
CREATE TABLE public.notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, body text NOT NULL DEFAULT '', image_url text,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  pinned boolean NOT NULL DEFAULT false, publish_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, description text NOT NULL DEFAULT '', location text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL, image_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.meeting_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present','absent','late','excused')),
  note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, member_id)
);
CREATE TABLE public.meeting_opinions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opinion text NOT NULL, created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER notices_updated_at BEFORE UPDATE ON public.notices FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER meetings_updated_at BEFORE UPDATE ON public.meetings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER meeting_opinions_updated_at BEFORE UPDATE ON public.meeting_opinions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_opinions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Principals read notices" ON public.notices FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "DOS manage notices" ON public.notices FOR ALL TO authenticated USING (public.is_dos_or_admin(auth.uid())) WITH CHECK (public.is_dos_or_admin(auth.uid()));
CREATE POLICY "Principals read meetings" ON public.meetings FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "DOS manage meetings" ON public.meetings FOR ALL TO authenticated USING (public.is_dos_or_admin(auth.uid())) WITH CHECK (public.is_dos_or_admin(auth.uid()));
CREATE POLICY "Principals read attendance" ON public.meeting_attendance FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "DOS manage attendance" ON public.meeting_attendance FOR ALL TO authenticated USING (public.is_dos_or_admin(auth.uid())) WITH CHECK (public.is_dos_or_admin(auth.uid()));
CREATE POLICY "Principals read opinions" ON public.meeting_opinions FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Members add own opinion" ON public.meeting_opinions FOR INSERT TO authenticated WITH CHECK (member_id = auth.uid() AND public.is_principal_or_admin(auth.uid()));
CREATE POLICY "DOS manage opinions" ON public.meeting_opinions FOR ALL TO authenticated USING (public.is_dos_or_admin(auth.uid())) WITH CHECK (public.is_dos_or_admin(auth.uid()));

-- Duties by position (also shown on public member profiles)
CREATE TABLE public.principal_duties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  position text NOT NULL DEFAULT '', category text NOT NULL DEFAULT '',
  title text NOT NULL, bn jsonb NOT NULL DEFAULT '{}',
  penalty_points int NOT NULL DEFAULT 0, group_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER principal_duties_updated_at BEFORE UPDATE ON public.principal_duties FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.principal_duties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads duties" ON public.principal_duties FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage duties" ON public.principal_duties FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Points
CREATE TABLE public.rating_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type text NOT NULL DEFAULT 'manual', points int NOT NULL, reason text NOT NULL DEFAULT '',
  admin_note text NOT NULL DEFAULT '', occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.rating_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Principals read points" ON public.rating_events FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "IT manage points" ON public.rating_events FOR ALL TO authenticated USING (public.is_it_web_or_admin(auth.uid())) WITH CHECK (public.is_it_web_or_admin(auth.uid()));
CREATE OR REPLACE FUNCTION public.get_principal_leaderboard(_since timestamptz DEFAULT NULL)
RETURNS TABLE(member_id uuid, full_name text, avatar_url text, total_points bigint, events_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.full_name, p.avatar_url, COALESCE(SUM(e.points),0)::bigint, COUNT(e.id)::bigint
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'principal_member'
  LEFT JOIN public.rating_events e ON e.member_id = p.id AND (_since IS NULL OR e.occurred_at >= _since)
  WHERE public.is_principal_or_admin(auth.uid())
  GROUP BY p.id, p.full_name, p.avatar_url
  ORDER BY 4 DESC, p.full_name
$$;
REVOKE EXECUTE ON FUNCTION public.get_principal_leaderboard(timestamptz) FROM anon;

-- Notification templates and web push
CREATE TABLE public.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, body text NOT NULL DEFAULT '', category text NOT NULL DEFAULT 'general', priority text NOT NULL DEFAULT 'normal',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE, p256dh text NOT NULL, auth text NOT NULL, user_agent text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER notification_templates_updated_at BEFORE UPDATE ON public.notification_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER push_subscriptions_updated_at BEFORE UPDATE ON public.push_subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage templates" ON public.notification_templates FOR ALL TO authenticated
  USING (public.is_finance_or_admin(auth.uid()) OR public.is_dos_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()) OR public.is_dos_or_admin(auth.uid()));
CREATE POLICY "Users manage own push subscriptions" ON public.push_subscriptions FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Private member documents and admin edit history
CREATE TABLE public.member_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  doc_type text NOT NULL DEFAULT 'other', name text NOT NULL, file_path text NOT NULL,
  mime_type text NOT NULL DEFAULT '', size_bytes bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.member_edit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL, admin_id uuid, admin_email text NOT NULL DEFAULT '',
  action text NOT NULL, changes jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER member_documents_updated_at BEFORE UPDATE ON public.member_documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.member_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_edit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or admin read documents" ON public.member_documents FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Admins manage documents" ON public.member_documents FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins read edit logs" ON public.member_edit_logs FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins write edit logs" ON public.member_edit_logs FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
