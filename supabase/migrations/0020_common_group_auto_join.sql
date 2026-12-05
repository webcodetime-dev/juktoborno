-- 0020: groups marked auto_join get every principal member (and admin) automatically, now and later.
-- Creates the common group "যুক্তবর্ণ পরিবার" where everyone can talk.
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS auto_join boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public._auto_join_groups() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.role IN ('principal_member','admin') THEN
    INSERT INTO public.conversation_members (conversation_id, user_id)
    SELECT c.id, NEW.user_id FROM public.conversations c WHERE c.type = 'group' AND c.auto_join
    ON CONFLICT (conversation_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS auto_join_groups ON public.user_roles;
CREATE TRIGGER auto_join_groups AFTER INSERT ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public._auto_join_groups();

CREATE OR REPLACE FUNCTION public._auto_join_fill() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.type = 'group' AND NEW.auto_join AND (TG_OP = 'INSERT' OR NOT OLD.auto_join) THEN
    INSERT INTO public.conversation_members (conversation_id, user_id, role)
    SELECT DISTINCT ON (r.user_id) NEW.id, r.user_id, CASE WHEN public.is_admin(r.user_id) THEN 'admin' ELSE 'member' END
    FROM public.user_roles r WHERE r.role IN ('principal_member','admin')
    ON CONFLICT (conversation_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS auto_join_fill ON public.conversations;
CREATE TRIGGER auto_join_fill AFTER INSERT OR UPDATE OF auto_join ON public.conversations FOR EACH ROW EXECUTE FUNCTION public._auto_join_fill();

REVOKE EXECUTE ON FUNCTION public._auto_join_groups(), public._auto_join_fill() FROM PUBLIC, anon, authenticated;

INSERT INTO public.conversations (type, title, description, only_admins_post, auto_join, created_by)
SELECT 'group', 'যুক্তবর্ণ পরিবার', 'সব প্রিন্সিপাল মেম্বারের গ্রুপ। এখানে সবাই কথা বলতে পারবেন। কিছু না বুঝলে এখানে জিজ্ঞেস করুন।', false, true,
       (SELECT u.id FROM auth.users u JOIN public.user_roles r ON r.user_id = u.id AND r.role = 'admin' ORDER BY (lower(u.email) = '00emran195@gmail.com') DESC, u.created_at LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM public.conversations WHERE type = 'group' AND title = 'যুক্তবর্ণ পরিবার');
