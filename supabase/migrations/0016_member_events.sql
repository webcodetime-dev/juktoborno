-- Events a principal member took part in, with their photos there. Added by admins; shown on
-- the member's public profile. Keyed by member ID (JBOPM..) so it also works for members who
-- have not signed up yet.
CREATE TABLE IF NOT EXISTS public.member_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_code text NOT NULL,
  program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '',
  event_date date,
  note text NOT NULL DEFAULT '',
  photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  bn jsonb NOT NULL DEFAULT '{}'::jsonb,
  position integer NOT NULL DEFAULT 0,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS member_events_code_idx ON public.member_events (member_code);
ALTER TABLE public.member_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads member events" ON public.member_events FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage member events" ON public.member_events FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_it_web_or_admin(auth.uid()) OR public.is_dos_or_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_it_web_or_admin(auth.uid()) OR public.is_dos_or_admin(auth.uid()));
