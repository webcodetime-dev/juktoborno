-- 0018: every principal member's mobile number and address show on their public profile
-- (decided by the president, Dec 2026). The show_phone switch no longer hides the number.
DROP FUNCTION IF EXISTS public.get_public_members();
CREATE FUNCTION public.get_public_members()
RETURNS TABLE(slug text, full_name text, "position" text, bio text, bn jsonb, avatar_url text, landscape_image text, member_id text, membership_date date, blood_group text, facebook_url text, instagram_url text, whatsapp_url text, phone text, public_email text, role text, display_order integer, address text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT * FROM (
    SELECT p.slug, p.full_name, p.position, p.bio, p.bn, p.avatar_url, p.landscape_image, p.member_id, p.membership_date,
           p.blood_group, p.facebook_url, p.instagram_url, p.whatsapp_url,
           p.phone, p.public_email,
           (SELECT r.role::text FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member') ORDER BY r.role LIMIT 1),
           p.display_order, p.address
    FROM public.profiles p
    WHERE p.profile_public AND p.slug IS NOT NULL AND p.membership_status = 'active'
      AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role IN ('principal_member','exclusive_member'))
    UNION ALL
    SELECT i.data->>'slug', i.data->>'full_name', i.data->>'position', COALESCE(i.data->>'bio',''), COALESCE(i.data->'bn','{}'::jsonb),
           NULLIF(i.data->>'avatar_url',''), NULLIF(i.data->>'landscape_image',''), i.member_id, NULLIF(i.data->>'membership_date','')::date,
           COALESCE(i.data->>'blood_group',''), COALESCE(i.data->>'facebook_url',''), COALESCE(i.data->>'instagram_url',''), COALESCE(i.data->>'whatsapp_url',''),
           COALESCE(i.data->>'phone',''),
           COALESCE(i.data->>'public_email',''),
           CASE WHEN 'exclusive_member' = ANY(i.roles) AND NOT 'principal_member' = ANY(i.roles) THEN 'exclusive_member' ELSE 'principal_member' END,
           COALESCE((i.data->>'display_order')::int, 0),
           COALESCE(i.data->>'address','')
    FROM public.member_imports i
    WHERE i.claimed_by IS NULL AND COALESCE((i.data->>'profile_public')::boolean, true) AND NULLIF(i.data->>'slug','') IS NOT NULL
  ) m
  ORDER BY m.display_order, m.member_id
$function$;
GRANT EXECUTE ON FUNCTION public.get_public_members() TO anon, authenticated;
