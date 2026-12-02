import { createClient } from "@supabase/supabase-js";

export const DEMO = import.meta.env.VITE_DEMO === "1";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabase = createClient(url ?? "https://invalid.supabase.co", key ?? "missing", {
  auth: { persistSession: !DEMO, autoRefreshToken: !DEMO },
});
