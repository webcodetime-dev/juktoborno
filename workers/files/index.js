// juktoborno-files — chat attachments on Cloudflare R2, served at files.juktoborno.org.
//
// POST /upload?conv=<id>&name=<file name>   body = the file   (Authorization: Bearer <member's Supabase token>)
//      The member must be allowed to post in that chat. Max 10 MB. Returns { key }.
// POST /sign   { conv, keys: [...] }        (Authorization: Bearer ...)
//      The member must be in that chat. Returns { urls: { key: signedUrl } }, valid for 1 hour.
// GET  /f/<key>?exp=<unix>&sig=<hex>          Serves the file if the signature is valid.
// GET  /usage                                (Authorization: Bearer <admin token>) Returns R2 bytes and file count.
//
// Files under chat/ are deleted by an R2 lifecycle rule 180 days after upload.
//
// Bindings: CHAT (R2 bucket), SIGNING_KEY (secret), SUPABASE_URL, SUPABASE_KEY (publishable key).

const MAX_BYTES = 10 * 1024 * 1024;
const ORIGINS = ["https://app.juktoborno.org", "https://admin.juktoborno.org", "https://juktoborno.org"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cors(req) {
  const o = req.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(req) } });

// Ask Supabase, as this member, whether a check passes. Returns true/false, or null if the token is bad.
async function rpc(env, token, fn, args) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args ?? {}),
  });
  if (!r.ok) return null;
  return r.json();
}
const bearer = (req) => (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();

async function hmac(env, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SIGNING_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEq(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const cleanName = (n) => (n || "file").normalize("NFC").replace(/[\\/\u0000-\u001f"<>|?*:]+/g, "_").slice(-120) || "file";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });

    if (req.method === "POST" && url.pathname === "/upload") {
      const conv = url.searchParams.get("conv") || "";
      if (!UUID.test(conv)) return json(req, { error: "Bad chat id" }, 400);
      const len = Number(req.headers.get("Content-Length") || 0);
      if (len > MAX_BYTES) return json(req, { error: "File is larger than 10 MB" }, 413);
      const ok = await rpc(env, bearer(req), "chat_can_upload", { _conv: conv });
      if (ok !== true) return json(req, { error: "Not allowed" }, 403);
      const body = await req.arrayBuffer();
      if (body.byteLength > MAX_BYTES) return json(req, { error: "File is larger than 10 MB" }, 413);
      if (body.byteLength === 0) return json(req, { error: "Empty file" }, 400);
      const name = cleanName(url.searchParams.get("name"));
      const key = `chat/${conv}/${crypto.randomUUID()}/${name}`;
      await env.CHAT.put(key, body, {
        httpMetadata: { contentType: req.headers.get("Content-Type") || "application/octet-stream" },
        customMetadata: { name },
      });
      return json(req, { key, size: body.byteLength });
    }

    if (req.method === "POST" && url.pathname === "/sign") {
      let input;
      try { input = await req.json(); } catch { return json(req, { error: "Bad request" }, 400); }
      const conv = String(input?.conv || "");
      const keys = Array.isArray(input?.keys) ? input.keys.slice(0, 200).map(String) : [];
      if (!UUID.test(conv)) return json(req, { error: "Bad chat id" }, 400);
      const ok = await rpc(env, bearer(req), "chat_is_member", { _conv: conv });
      if (ok !== true) return json(req, { error: "Not allowed" }, 403);
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const urls = {};
      for (const k of keys) {
        if (!k.startsWith(`chat/${conv}/`) || k.includes("..")) continue;
        urls[k] = `${url.origin}/f/${k.split("/").map(encodeURIComponent).join("/")}?exp=${exp}&sig=${await hmac(env, `${k}:${exp}`)}`;
      }
      return json(req, { urls });
    }

    if (req.method === "GET" && url.pathname.startsWith("/f/")) {
      const key = url.pathname.slice(3).split("/").map(decodeURIComponent).join("/");
      const exp = Number(url.searchParams.get("exp") || 0);
      const sig = url.searchParams.get("sig") || "";
      if (!exp || exp < Date.now() / 1000) return new Response("Link expired. Open the chat again.", { status: 403 });
      if (!safeEq(sig, await hmac(env, `${key}:${exp}`))) return new Response("Not allowed", { status: 403 });
      const obj = await env.CHAT.get(key);
      if (!obj) return new Response("This file was removed. Chat files are kept for 6 months.", { status: 404 });
      const h = new Headers();
      obj.writeHttpMetadata(h);
      h.set("Cache-Control", "private, max-age=3600");
      h.set("X-Content-Type-Options", "nosniff");
      const name = obj.customMetadata?.name || "file";
      const inline = /^(image|video|audio)\//.test(h.get("Content-Type") || "") || h.get("Content-Type") === "application/pdf";
      h.set("Content-Disposition", `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`);
      return new Response(obj.body, { headers: h });
    }

    if (req.method === "GET" && url.pathname === "/usage") {
      const ok = await rpc(env, bearer(req), "get_storage_usage");
      if (!ok) return json(req, { error: "Not allowed" }, 403);
      let bytes = 0, files = 0, cursor;
      do {
        const page = await env.CHAT.list({ prefix: "chat/", cursor, limit: 1000 });
        for (const o of page.objects) { bytes += o.size; files++; }
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
      return json(req, { bytes, files, limit: 10 * 1024 * 1024 * 1024 });
    }

    return new Response("Jukto Borno files", { status: 404 });
  },
};
