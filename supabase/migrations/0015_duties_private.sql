-- Duties are internal: only principal members (in the member app) and admins can read them.
-- They are no longer shown on the public website.
DROP POLICY IF EXISTS "Anyone reads duties" ON public.principal_duties;
CREATE POLICY "Principal members read duties" ON public.principal_duties
  FOR SELECT TO authenticated
  USING (public.is_principal_or_admin(auth.uid()) OR public.is_dos_or_admin(auth.uid()));
