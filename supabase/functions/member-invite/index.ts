// Invite form for new principal members (juktoborno.org/invite/<token>).
// Makes the member-app login with the password the person chose (Supabase Auth stores it hashed;
// our tables never see it), then saves the form. The database checks every field
// (see begin_member_invite / finish_member_invite in migration 0017).
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGINS = ["https://juktoborno.org", "https://www.juktoborno.org", "http://localhost:4180", "http://localhost:5173"];

function cors(req: Request) {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

Deno.serve(async (req) => {
  const h = { ...cors(req), "Content-Type": "application/json" };
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return out(405, { error: "method" });

  let body: { token?: string; data?: Record<string, unknown>; password?: string };
  try { body = await req.json(); } catch { return out(400, { error: "bad_request" }); }
  const token = String(body.token ?? "");
  const password = String(body.password ?? "");
  const data = body.data && typeof body.data === "object" ? body.data : null;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token) || !data) return out(400, { error: "bad_request" });
  if (password.length < 8 || password.length > 72) return out(400, { error: "password" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1. Check the form and hold the link.
  const begin = await db.rpc("begin_member_invite", { _token: token, _data: data });
  if (begin.error) return out(400, { error: begin.error.message });
  const clean = begin.data as Record<string, string>;

  // 2. Make the login. If this Gmail already has one, keep it as it is.
  let account: "created" | "existing" = "created";
  let newId: string | null = null;
  const made = await db.auth.admin.createUser({
    email: clean.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: clean.full_name, phone: clean.phone, address: clean.address, date_of_birth: clean.date_of_birth, blood_group: clean.blood_group, avatar_url: clean.avatar_url },
  });
  if (made.error) {
    const code = (made.error as { code?: string }).code ?? "";
    if (code === "email_exists" || /already (been )?registered/i.test(made.error.message)) {
      account = "existing";
    } else {
      await db.rpc("release_member_invite", { _token: token });
      const weak = code === "weak_password" || /password/i.test(made.error.message);
      return out(400, { error: weak ? "password" : "account" });
    }
  } else {
    newId = made.data.user?.id ?? null;
  }

  // 3. Save the form.
  const fin = await db.rpc("finish_member_invite", { _token: token, _data: data, _account: account });
  if (fin.error) {
    if (newId) await db.auth.admin.deleteUser(newId);
    await db.rpc("release_member_invite", { _token: token });
    return out(400, { error: fin.error.message });
  }
  return out(200, { ok: true, account });
});
