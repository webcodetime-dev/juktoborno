-- Teams are internal: only principal members (in the member app) and admins can read them.
DROP POLICY IF EXISTS "Anyone reads teams" ON public.teams;
DROP POLICY IF EXISTS "Anyone reads team members" ON public.team_members;
CREATE POLICY "Principal members read teams" ON public.teams FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Principal members read team members" ON public.team_members FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
