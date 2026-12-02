-- Editable website content, programs, posts, public forms, storage

-- Every text/image on the website, editable from the admin app. One row per element, both languages.
CREATE TABLE public.site_content (
  key text PRIMARY KEY,              -- e.g. 'home.hero.title'
  page text NOT NULL,                -- 'home', 'about', 'donate', 'global', ...
  kind text NOT NULL DEFAULT 'text', -- text | longtext | image | link | number | list
  label text NOT NULL DEFAULT '',    -- shown to admins
  en text NOT NULL DEFAULT '',
  bn text NOT NULL DEFAULT '',
  sort int NOT NULL DEFAULT 0,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER site_content_updated_at BEFORE UPDATE ON public.site_content FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads site content" ON public.site_content FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins and IT edit site content" ON public.site_content FOR ALL TO authenticated
  USING (public.is_it_web_or_admin(auth.uid())) WITH CHECK (public.is_it_web_or_admin(auth.uid()));

-- Home page story sections (grouped)
CREATE TABLE public.section_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '', subtitle text NOT NULL DEFAULT '', bn jsonb NOT NULL DEFAULT '{}',
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid REFERENCES public.section_groups(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '', subtitle text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '',
  image_url text, bn jsonb NOT NULL DEFAULT '{}', position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER section_groups_updated_at BEFORE UPDATE ON public.section_groups FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER sections_updated_at BEFORE UPDATE ON public.sections FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.section_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads section groups" ON public.section_groups FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage section groups" ON public.section_groups FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Anyone reads sections" ON public.sections FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins and DOS manage sections" ON public.sections FOR ALL TO authenticated USING (public.is_dos_or_admin(auth.uid())) WITH CHECK (public.is_dos_or_admin(auth.uid()));

-- Programs (completed and upcoming)
CREATE TABLE public.programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  type text NOT NULL DEFAULT 'completed' CHECK (type IN ('completed','upcoming')),
  kind text NOT NULL DEFAULT 'other' CHECK (kind IN ('flood','winter','ramadan','other')),
  title text NOT NULL, subtitle text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '', program_date date,
  cover_image text, gallery jsonb NOT NULL DEFAULT '[]',
  timeline jsonb NOT NULL DEFAULT '[]', achievements jsonb NOT NULL DEFAULT '[]',
  volunteers_info text NOT NULL DEFAULT '', volunteers_count int NOT NULL DEFAULT 0, volunteers_needed int NOT NULL DEFAULT 0,
  people_reached int NOT NULL DEFAULT 0,
  budget_goal numeric NOT NULL DEFAULT 0, fund_raised numeric NOT NULL DEFAULT 0, donation_collected numeric NOT NULL DEFAULT 0,
  facebook_url text NOT NULL DEFAULT '', instagram_url text NOT NULL DEFAULT '', extra_notes text NOT NULL DEFAULT '',
  bn jsonb NOT NULL DEFAULT '{}', position int NOT NULL DEFAULT 0, published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER programs_updated_at BEFORE UPDATE ON public.programs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads published programs" ON public.programs FOR SELECT TO anon, authenticated USING (published OR public.is_writer_or_admin(auth.uid()));
CREATE POLICY "Writers manage programs" ON public.programs FOR ALL TO authenticated USING (public.is_writer_or_admin(auth.uid())) WITH CHECK (public.is_writer_or_admin(auth.uid()));

CREATE TABLE public.program_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  title text NOT NULL, category text NOT NULL DEFAULT 'other', description text NOT NULL DEFAULT '',
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0), expense_date date, photo_url text,
  bn jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER program_expenses_updated_at BEFORE UPDATE ON public.program_expenses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.program_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads program expenses" ON public.program_expenses FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Writers and finance manage program expenses" ON public.program_expenses FOR ALL TO authenticated
  USING (public.is_writer_or_admin(auth.uid()) OR public.is_finance_or_admin(auth.uid()))
  WITH CHECK (public.is_writer_or_admin(auth.uid()) OR public.is_finance_or_admin(auth.uid()));

-- Posts / updates
CREATE TABLE public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, description text NOT NULL DEFAULT '', image_url text,
  facebook_url text NOT NULL DEFAULT '', instagram_url text NOT NULL DEFAULT '',
  popup_enabled boolean NOT NULL DEFAULT false, popup_expires_at timestamptz,
  posted_at timestamptz NOT NULL DEFAULT now(), bn jsonb NOT NULL DEFAULT '{}',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER posts_updated_at BEFORE UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads posts" ON public.posts FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Writers manage posts" ON public.posts FOR ALL TO authenticated USING (public.is_writer_or_admin(auth.uid())) WITH CHECK (public.is_writer_or_admin(auth.uid()));

-- Public forms
CREATE TABLE public.volunteer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  phone text NOT NULL CHECK (length(phone) BETWEEN 6 AND 20),
  work_hours text NOT NULL DEFAULT '' CHECK (length(work_hours) <= 60),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER volunteer_requests_updated_at BEFORE UPDATE ON public.volunteer_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.volunteer_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone submits volunteer request" ON public.volunteer_requests FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' AND admin_message = '' AND (user_id IS NULL OR user_id = auth.uid()));
CREATE POLICY "Own or staff read volunteer requests" ON public.volunteer_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Admins and DOS manage volunteer requests" ON public.volunteer_requests FOR UPDATE TO authenticated
  USING (public.is_dos_or_admin(auth.uid())) WITH CHECK (public.is_dos_or_admin(auth.uid()));
CREATE POLICY "Admins delete volunteer requests" ON public.volunteer_requests FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  phone text NOT NULL DEFAULT '' CHECK (length(phone) <= 20),
  email text NOT NULL DEFAULT '' CHECK (length(email) <= 200),
  subject text NOT NULL DEFAULT '' CHECK (length(subject) <= 200),
  message text NOT NULL CHECK (length(message) BETWEEN 1 AND 5000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','read','replied','archived')),
  admin_reply text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER contact_messages_updated_at BEFORE UPDATE ON public.contact_messages FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone sends contact message" ON public.contact_messages FOR INSERT TO anon, authenticated WITH CHECK (status = 'new' AND admin_reply = '');
CREATE POLICY "Admins manage contact messages" ON public.contact_messages FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.join_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  phone text NOT NULL CHECK (length(phone) BETWEEN 6 AND 20),
  email text NOT NULL DEFAULT '' CHECK (length(email) <= 200),
  area text NOT NULL DEFAULT '' CHECK (length(area) <= 200),
  interests text[] NOT NULL DEFAULT '{}',
  hours_per_week text NOT NULL DEFAULT '' CHECK (length(hours_per_week) <= 20),
  why text NOT NULL DEFAULT '' CHECK (length(why) <= 3000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  admin_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER join_applications_updated_at BEFORE UPDATE ON public.join_applications FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.join_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone applies to join" ON public.join_applications FOR INSERT TO anon, authenticated WITH CHECK (status = 'pending' AND admin_note = '');
CREATE POLICY "Admins manage join applications" ON public.join_applications FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Storage buckets
INSERT INTO storage.buckets (id, name, public) VALUES
  ('site','site',true), ('programs','programs',true), ('posts','posts',true), ('sections','sections',true),
  ('avatars','avatars',true), ('fund-usage','fund-usage',true), ('member-documents','member-documents',false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public reads public buckets" ON storage.objects FOR SELECT
  USING (bucket_id IN ('site','programs','posts','sections','avatars','fund-usage'));
CREATE POLICY "IT and admins write site bucket" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'site' AND public.is_it_web_or_admin(auth.uid())) WITH CHECK (bucket_id = 'site' AND public.is_it_web_or_admin(auth.uid()));
CREATE POLICY "Writers write programs and posts buckets" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id IN ('programs','posts') AND public.is_writer_or_admin(auth.uid())) WITH CHECK (bucket_id IN ('programs','posts') AND public.is_writer_or_admin(auth.uid()));
CREATE POLICY "DOS and admins write sections bucket" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'sections' AND public.is_dos_or_admin(auth.uid())) WITH CHECK (bucket_id = 'sections' AND public.is_dos_or_admin(auth.uid()));
CREATE POLICY "Finance writes fund-usage bucket" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'fund-usage' AND public.is_finance_or_admin(auth.uid())) WITH CHECK (bucket_id = 'fund-usage' AND public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Users manage own avatar folder" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin(auth.uid())))
  WITH CHECK (bucket_id = 'avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin(auth.uid())));
CREATE POLICY "Own or admin member documents" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'member-documents' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin(auth.uid())))
  WITH CHECK (bucket_id = 'member-documents' AND public.is_admin(auth.uid()));
