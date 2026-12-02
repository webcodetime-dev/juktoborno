// Telegram bot webhook: bKash/Nagad payment SMS forwarded to the bot are parsed and saved.
// The database then matches them to pending donations or fund invoices automatically.
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, optional ALLOWED_TELEGRAM_CHAT_IDS ("-100123,-100456").
import { createClient } from "npm:@supabase/supabase-js@2";

type Parsed = { provider: string; sender_phone: string; amount: number; trx_id: string; parse_status: string };

function parse(text: string): Parsed {
  const t = (text || "").replace(/\s+/g, " ").trim();
  const lower = t.toLowerCase();
  const provider = lower.includes("bkash") ? "bkash" : lower.includes("nagad") ? "nagad" : lower.includes("rocket") ? "rocket" : "unknown";
  const phone = t.match(/from\s+(?:\+?88)?\s*(01\d{9})/i) || t.match(/(?:\+?88)?\s*(01\d{9})/);
  const amt = t.match(/(?:tk\.?|bdt|taka|৳)\s*([\d,]+(?:\.\d+)?)/i) || t.match(/amount[:\s]+([\d,]+(?:\.\d+)?)/i) || t.match(/received\s+(?:tk\.?\s*)?([\d,]+(?:\.\d+)?)/i);
  const trx = t.match(/tr(?:x|n)?\s*id[:\s.]*([A-Z0-9]{6,})/i) || t.match(/transaction\s*id[:\s.]*([A-Z0-9]{6,})/i) || t.match(/txn[:\s.]*([A-Z0-9]{6,})/i) || t.match(/ref(?:erence)?[:\s.]*([A-Z0-9]{6,})/i);
  const sender_phone = phone ? phone[1] : "";
  const amount = amt ? Number(amt[1].replace(/,/g, "")) || 0 : 0;
  const trx_id = trx ? trx[1].toUpperCase() : "";
  const parse_status = sender_phone && amount && trx_id ? "parsed" : sender_phone || amount || trx_id ? "partial" : "failed";
  return { provider, sender_phone, amount, trx_id, parse_status };
}

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function reply(chatId: unknown, replyTo: unknown, text: string) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token || !chatId) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", reply_to_message_id: replyTo, allow_sending_without_reply: true }),
  }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  if (!secret) return new Response("Not configured", { status: 503 });
  if (req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("Unauthorized", { status: 401 });

  // deno-lint-ignore no-explicit-any
  const update: any = await req.json().catch(() => null);
  const msg = update?.message ?? update?.edited_message ?? update?.channel_post;
  const text: string = msg?.text ?? msg?.caption ?? "";
  if (!msg || !text) return Response.json({ ok: true, ignored: "no text" });

  const allowed = (Deno.env.get("ALLOWED_TELEGRAM_CHAT_IDS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allowed.length && !allowed.includes(String(msg.chat?.id))) return Response.json({ ok: true, ignored: "chat not allowed" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const p = parse(text);
  const { data: row, error } = await db.from("telegram_payments").insert({
    ...p, raw_message: text.slice(0, 2000),
    telegram_chat_id: msg.chat?.id != null ? String(msg.chat.id) : null,
    telegram_message_id: msg.message_id != null ? String(msg.message_id) : null,
  }).select("id, matched_donation_id, matched_fund_invoice_id").single();
  if (error) return Response.json({ error: error.message }, { status: 500 });

  if (row.matched_donation_id) {
    const { data: d } = await db.from("donations").select("donor_name, amount, transaction_id").eq("id", row.matched_donation_id).single();
    if (d) await reply(msg.chat?.id, msg.message_id, `✅ <b>Donation approved</b>\nDonor: ${esc(d.donor_name)}\nAmount: ৳ ${Number(d.amount).toLocaleString("en-IN")}\nTRX: <code>${esc(d.transaction_id)}</code>`);
  } else if (row.matched_fund_invoice_id) {
    const { data: f } = await db.from("fund_invoices").select("name, amount, trx_id").eq("id", row.matched_fund_invoice_id).single();
    if (f) await reply(msg.chat?.id, msg.message_id, `✅ <b>Fund payment approved</b>\nMember: ${esc(f.name)}\nAmount: ৳ ${Number(f.amount).toLocaleString("en-IN")}\nTRX: <code>${esc(f.trx_id)}</code>`);
  } else if (p.parse_status === "parsed") {
    await reply(msg.chat?.id, msg.message_id, `🕓 Payment saved (৳ ${p.amount}, TRX <code>${esc(p.trx_id)}</code>). It will be approved when the matching donation form arrives.`);
  } else {
    await reply(msg.chat?.id, msg.message_id, `⚠️ Could not read amount, number or TRX from this message. An admin can match it by hand.`);
  }
  return Response.json({ ok: true, id: row.id });
});
