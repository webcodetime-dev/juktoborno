// Sends the pushes waiting in push_queue to every phone and browser of each person.
//  * Android app: Firebase Cloud Messaging (HTTP v1, high priority data message).
//  * Browsers (iPhone home-screen app, computers): Web Push with our own VAPID keys.
// Woken by the database (pg_net) right after something is queued and by a cron job every minute.
// It needs no secret from the caller: all it can do is send what is already queued.
// {"action":"init"} makes the VAPID keys once, inside this function; they are never shown anywhere.
import { createClient } from "npm:@supabase/supabase-js@2";
import { encryptPush, makeVapid, serviceAccountJwt, vapidHeader, type Vapid } from "./crypto.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const SUBJECT = "https://juktoborno.org";
const enc = new TextEncoder();

type Item = { id: number; user_id: string; title: string; body: string; url: string; tag: string; source: string; attempts: number };
type Device = { id: string; user_id: string; kind: "fcm" | "web"; token: string; p256dh: string | null; auth: string | null; fail_count: number };
type SA = { project_id: string; client_email: string; private_key: string };
type Result = { ok: boolean; gone?: boolean; retry?: boolean; error?: string };

async function loadConfig() {
  const { data, error } = await db.from("push_config").select("key,value");
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value])) as { vapid?: Vapid; fcm_service_account?: SA };
}

async function ensureVapid(): Promise<Vapid> {
  const cfg = await loadConfig();
  if (cfg.vapid) return cfg.vapid;
  await db.from("push_config").upsert({ key: "vapid", value: await makeVapid() }, { onConflict: "key", ignoreDuplicates: true });
  return (await loadConfig()).vapid!;
}

let google: { email: string; token: string; until: number } | null = null;
async function googleToken(sa: SA): Promise<string> {
  if (google && google.email === sa.client_email && google.until > Date.now()) return google.token;
  const assertion = await serviceAccountJwt(sa.client_email, sa.private_key, "https://www.googleapis.com/auth/firebase.messaging");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`google token ${r.status} ${j.error ?? ""} ${j.error_description ?? ""}`.trim());
  google = { email: sa.client_email, token: j.access_token, until: Date.now() + (Number(j.expires_in ?? 3600) - 300) * 1000 };
  return google.token;
}

async function sendFcm(sa: SA | undefined, d: Device, it: Item): Promise<Result> {
  if (!sa) return { ok: false, error: "Firebase setup missing" };
  let token: string;
  try { token = await googleToken(sa); } catch (e) { return { ok: false, retry: true, error: String((e as Error).message).slice(0, 200) }; }
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: {
      token: d.token,
      data: { title: it.title, body: it.body, url: it.url, tag: it.tag, id: String(it.id), channel: it.source === "chat" ? "chat" : "general" },
      android: { priority: "HIGH", ttl: "86400s" },
    } }),
  }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: String(e) } }) }) as unknown as Response);
  if (r.ok) return { ok: true };
  const j = await r.json().catch(() => ({}));
  const code: string = j?.error?.details?.find?.((x: { errorCode?: string }) => x.errorCode)?.errorCode ?? j?.error?.status ?? "";
  const msg = `${r.status} ${code} ${j?.error?.message ?? ""}`.trim().slice(0, 200);
  if (r.status === 404 || code === "UNREGISTERED" || code === "SENDER_ID_MISMATCH") return { ok: false, gone: true, error: msg };
  if (r.status === 400 && /registration token/i.test(msg)) return { ok: false, gone: true, error: msg };
  if (r.status === 0 || r.status === 429 || r.status >= 500) return { ok: false, retry: true, error: msg };
  return { ok: false, error: msg };
}

async function sendWeb(v: Vapid, d: Device, it: Item): Promise<Result> {
  if (!d.p256dh || !d.auth) return { ok: false, gone: true, error: "no keys" };
  try {
    const payload = enc.encode(JSON.stringify({ title: it.title, body: it.body, url: it.url, tag: it.tag, id: it.id }));
    const r = await fetch(d.token, {
      method: "POST",
      headers: {
        Authorization: await vapidHeader(d.token, v, SUBJECT),
        "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high",
      },
      body: await encryptPush(payload, d.p256dh, d.auth),
    });
    const text = r.ok ? "" : (await r.text().catch(() => "")).slice(0, 150);
    if (r.ok) return { ok: true };
    if (r.status === 404 || r.status === 410) return { ok: false, gone: true, error: `${r.status}` };
    if (r.status === 429 || r.status >= 500) return { ok: false, retry: true, error: `${r.status} ${text}` };
    return { ok: false, error: `${r.status} ${text}` };
  } catch (e) {
    return { ok: false, retry: true, error: String((e as Error).message).slice(0, 200) };
  }
}

async function drain() {
  const cfg = await loadConfig();
  const vapid = cfg.vapid ?? await ensureVapid();
  let sent = 0, failed = 0, none = 0;
  for (let round = 0; round < 10; round++) {
    const { data: items, error } = await db.rpc("_push_claim", { _n: 100 });
    if (error) throw error;
    if (!items?.length) break;
    const users = [...new Set((items as Item[]).map((i) => i.user_id))];
    const { data: devs } = await db.from("push_devices").select("id,user_id,kind,token,p256dh,auth,fail_count").in("user_id", users);
    const byUser = new Map<string, Device[]>();
    for (const d of (devs ?? []) as Device[]) byUser.set(d.user_id, [...(byUser.get(d.user_id) ?? []), d]);
    const gone = new Set<string>();
    const touched = new Map<string, Result>();

    const one = async (it: Item) => {
      const list = (byUser.get(it.user_id) ?? []).filter((d) => !gone.has(d.id));
      if (!list.length) {
        none++;
        await db.from("push_queue").update({ status: "no_device", result: "no phone or browser", sent_at: new Date().toISOString() }).eq("id", it.id);
        return;
      }
      const res = await Promise.all(list.map((d) => (d.kind === "fcm" ? sendFcm(cfg.fcm_service_account, d, it) : sendWeb(vapid, d, it)).then((r) => [d, r] as const)));
      for (const [d, r] of res) { if (r.gone) gone.add(d.id); if (!touched.get(d.id)?.ok) touched.set(d.id, r); }
      const okN = res.filter(([, r]) => r.ok).length;
      const summary = res.map(([d, r]) => `${d.kind === "fcm" ? "android" : "web"}:${r.ok ? "ok" : r.error ?? "error"}`).join(" | ").slice(0, 500);
      const retry = !okN && res.some(([, r]) => r.retry) && it.attempts < 4;
      if (okN) sent++; else if (!retry) failed++;
      await db.from("push_queue").update({
        status: okN ? "sent" : retry ? "queued" : "failed", result: summary, sent_at: okN ? new Date().toISOString() : null,
      }).eq("id", it.id);
    };
    const list = items as Item[];
    for (let i = 0; i < list.length; i += 10) await Promise.all(list.slice(i, i + 10).map(one));

    // device bookkeeping
    const now = new Date().toISOString();
    const all = new Map(((devs ?? []) as Device[]).map((d) => [d.id, d]));
    await Promise.all([...touched].map(([id, r]) => {
      const d = all.get(id)!;
      if (r.gone || (!r.ok && d.fail_count + 1 >= 8)) return db.from("push_devices").delete().eq("id", id);
      return r.ok
        ? db.from("push_devices").update({ last_ok_at: now, last_error: "", fail_count: 0 }).eq("id", id)
        : db.from("push_devices").update({ last_error: r.error ?? "error", fail_count: d.fail_count + 1 }).eq("id", id);
    }));
  }
  return { sent, failed, no_device: none };
}

Deno.serve(async (req) => {
  const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json(405, { error: "method" });
  const body = await req.json().catch(() => ({}));
  try {
    if (body?.action === "init") { await ensureVapid(); return json(200, { ok: true }); }
    return json(200, await drain());
  } catch (e) {
    console.error(e);
    return json(500, { error: String((e as Error).message ?? e).slice(0, 200) });
  }
});
