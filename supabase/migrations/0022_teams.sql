-- Working teams: every principal member belongs to one or more teams, each with leaders.
-- Shown on the website (Principal members page and each profile); admins edit them in the admin app.
CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, purpose text NOT NULL DEFAULT '', bn jsonb NOT NULL DEFAULT '{}',
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER teams_updated_at BEFORE UPDATE ON public.teams FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- A person in a team: a member ID when they have one, otherwise just their name (shown without a profile link).
CREATE TABLE public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  member_code text, name text NOT NULL DEFAULT '',
  is_lead boolean NOT NULL DEFAULT false,
  position int NOT NULL DEFAULT 0,
  CHECK (member_code IS NOT NULL OR name <> '')
);
CREATE INDEX team_members_team_idx ON public.team_members (team_id, is_lead DESC, position);
CREATE INDEX team_members_code_idx ON public.team_members (member_code);

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads teams" ON public.teams FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage teams" ON public.teams FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Anyone reads team members" ON public.team_members FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage team members" ON public.team_members FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- The five teams announced on 8 Dec 2026
DO $$
DECLARE t uuid;
BEGIN
  INSERT INTO public.teams (name, purpose, bn, position) VALUES ('JBO Meeting & Personal Program Management Team',
    'Runs the organization''s meetings and its own programs and events.',
    '{"purpose":"আমাদের সংঘের মিটিং এবং সংঘের নিজস্ব প্রোগ্রাম আর ইভেন্ট পরিচালনা করার জন্য এই দলটি বানানো হয়েছে।"}', 1) RETURNING id INTO t;
  INSERT INTO public.team_members (team_id, member_code, name, is_lead, position) VALUES
    (t, 'JBOPM03', 'Nazmus Sakib', true, 1),
    (t, 'JBOPM10', 'Shahadat Hossen', false, 1), (t, 'JBOPM11', 'Mohammad Raihanul Hoque', false, 2),
    (t, 'JBOPM09', 'Imranul Hoque', false, 3), (t, 'JBOPM12', 'Riyadul Islam', false, 4);

  INSERT INTO public.teams (name, purpose, bn, position) VALUES ('JBO Main Program Organizing Team',
    'Runs the organization''s main programs.',
    '{"purpose":"আমাদের সংঘের মূল প্রোগ্রাম পরিচালনা করার জন্য এই দলটি বানানো হয়েছে।"}', 2) RETURNING id INTO t;
  INSERT INTO public.team_members (team_id, member_code, name, is_lead, position) VALUES
    (t, NULL, 'Mohammad Abrar Jawad', true, 1),
    (t, 'JBOPM05', 'Minhajul Islam', false, 1), (t, 'JBOPM06', 'Md. Salman Shahriar', false, 2),
    (t, 'JBOPM23', 'Abid Ahmed', false, 3), (t, 'JBOPM08', 'Farhan Uddin', false, 4);

  INSERT INTO public.teams (name, purpose, bn, position) VALUES ('Fund Raising & Marketing Team',
    'Raises funds for every event and program, and spreads the word about the organization.',
    '{"purpose":"আমাদের সংঘের সব ইভেন্ট ও প্রোগ্রামের ফান্ড বাড়ানো, একইসাথে সংঘের প্রচার-প্রচারণা করার জন্য এই দলটি বানানো হয়েছে।"}', 3) RETURNING id INTO t;
  INSERT INTO public.team_members (team_id, member_code, name, is_lead, position) VALUES
    (t, 'JBOPM03', 'Nazmus Sakib', true, 1),
    (t, 'JBOPM05', 'Minhajul Islam', false, 1), (t, 'JBOPM06', 'Md. Salman Shahriar', false, 2),
    (t, 'JBOPM08', 'Farhan Uddin', false, 3), (t, 'JBOPM23', 'Abid Ahmed', false, 4),
    (t, 'JBOPM17', 'Mustafa Akaid', false, 5), (t, 'JBOPM25', 'Md Nokibul Islam Fahad', false, 6);

  INSERT INTO public.teams (name, purpose, bn, position) VALUES ('Cultural Program & Event Management Team',
    'Plans programs for national and international days, competitions and similar events.',
    '{"purpose":"বিভিন্ন জাতীয় দিবস, আন্তর্জাতিক দিবস, প্রতিযোগিতা ইত্যাদি প্রোগ্রামের পরিকল্পনা তৈরি করার জন্য এই দলটি বানানো হয়েছে।"}', 4) RETURNING id INTO t;
  INSERT INTO public.team_members (team_id, member_code, name, is_lead, position) VALUES
    (t, 'JBOPM01', 'Mohammad Emran', true, 1), (t, 'JBOPM02', 'Muhammad Arshadul Islam', true, 2),
    (t, NULL, 'Akil Ahsan', false, 1), (t, 'JBOPM15', 'Sumaiya Khanam Erin', false, 2),
    (t, 'JBOPM19', 'Israt Jahan Momita', false, 3), (t, 'JBOPM27', 'Tahiyat Ashraf Mohona', false, 4);

  INSERT INTO public.teams (name, purpose, bn, position) VALUES ('JBO Online Panel',
    'Runs all of Jukto Borno''s online work.',
    '{"purpose":"যুক্তবর্ণ সংঘের অনলাইনের সব কাজ নিয়ন্ত্রণ করার জন্য এই দলটি বানানো হয়েছে।"}', 5) RETURNING id INTO t;
  INSERT INTO public.team_members (team_id, member_code, name, is_lead, position) VALUES
    (t, 'JBOPM01', 'Mohammad Emran', true, 1), (t, 'JBOPM02', 'Muhammad Arshadul Islam', true, 2),
    (t, 'JBOPM13', 'Parvej Biswas', false, 1), (t, 'JBOPM22', 'Faiaz Morshed Abrar', false, 2),
    (t, NULL, 'Sifayak Sihan Ifsan', false, 3), (t, 'JBOPM15', 'Sumaiya Khanam Erin', false, 4),
    (t, 'JBOPM24', 'Mim Akter', false, 5), (t, 'JBOPM19', 'Israt Jahan Momita', false, 6),
    (t, 'JBOPM27', 'Tahiyat Ashraf Mohona', false, 7);
END $$;
