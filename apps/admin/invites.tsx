import { useMemo, useState } from "react";
import { must, supabase } from "@shared/supabase";
import { useData, usePrefs, useToast } from "@shared/core";
import { Avatar, Badge, Card, Empty, Failed, Field, Loading, Sheet, Tabs } from "@shared/ui";
import { Icon } from "@shared/icons";
import { day, when, type Row } from "./kit";
import { ALL_POS, posRank } from "./content";

/* Invite links for new principal members.
   Make a link › send it › the person fills in the form at juktoborno.org/invite/<token> › approve here.
   Approving turns the form into a member record (member_imports), which links to their login. */

const SITE = "https://juktoborno.org";
const APP_URL = "https://app.juktoborno.org";
const GUIDE_PDF = "https://juktoborno.org/member-guide.pdf";
const linkOf = (token: string) => `${SITE}/invite/${token}`;
type Tab = "submitted" | "open" | "approved" | "closed";
const isExpired = (r: Row) => (r.status === "open" || r.status === "processing") && new Date(r.expires_at) <= new Date();
const tabOf = (r: Row): Tab =>
  r.status === "submitted" ? "submitted" : r.status === "approved" ? "approved" : (r.status === "open" || r.status === "processing") && !isExpired(r) ? "open" : "closed";

const DEFAULT_POS: [string, string][] = [
  ["President", "সভাপতি"], ["Vice President", "সহ-সভাপতি"], ["General Secretary", "সাধারণ সম্পাদক"], ["Joint General Secretary", "যুগ্ম সাধারণ সম্পাদক"],
  ["Organizing Secretary", "সাংগঠনিক সম্পাদক"], ["Deputy Organizing Secretary", "সহ-সাংগঠনিক সম্পাদক"], ["Finance Secretary", "অর্থ সম্পাদক"], ["Deputy Finance Secretary", "সহ-অর্থ সম্পাদক"],
  ["IT & Web Secretary", "আইটি ও ওয়েব সম্পাদক"], ["Editor", "সম্পাদক (এডিটর)"], ["Assistant Editor", "সহকারী সম্পাদক (এডিটর)"], ["Writer", "লেখক"],
];
const MODE: Record<string, [string, string]> = { online: ["Online", "অনলাইন"], offline: ["Offline", "অফলাইন"], both: ["Both online and offline", "অনলাইন ও অফলাইন দুটোই"] };

// Every position used anywhere: Duties (principal_duties), members and imported members.
// The Bangla name comes from a member who already holds the position.
async function loadPositions(): Promise<[string, string][]> {
  const [d, p, i] = await Promise.all([
    supabase.from("principal_duties").select("position").limit(5000),
    supabase.from("profiles").select("position,bn"),
    supabase.from("member_imports").select("data"),
  ]);
  const m = new Map<string, string>(DEFAULT_POS);
  const add = (en?: string, bn?: string) => {
    const k = (en ?? "").trim();
    if (!k || k === ALL_POS) return;
    if (!m.get(k)) m.set(k, (bn ?? "").trim());
  };
  for (const r of p.data ?? []) add(r.position, r.bn?.position);
  for (const r of i.data ?? []) add(r.data?.position, r.data?.bn?.position);
  for (const r of d.data ?? []) add(r.position, "");
  return [...m.entries()].sort((a, b) => posRank(a[0]) - posRank(b[0]) || a[0].localeCompare(b[0]));
}

function waLink(phone: string, text: string) {
  const d = (phone || "").replace(/\D/g, "");
  const intl = d.startsWith("880") ? d : d.startsWith("0") ? "88" + d : d;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}
function ageOf(iso: string) {
  const d = new Date(iso); if (isNaN(+d)) return null;
  const n = new Date(); let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}

export function Invites() {
  const { L } = usePrefs();
  const [tab, setTab] = useState<Tab>("submitted");
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState<Row | null>(null);
  const [open, setOpen] = useState<Row | null>(null);
  const res = useData(async () => {
    const [rows, logins] = await Promise.all([
      must(supabase.from("member_invites").select("*").order("created_at", { ascending: false })).then((x) => x as Row[]),
      supabase.rpc("member_invite_logins").then((r) => (r.data ?? []) as { invite_id: string; has_login: boolean; member_linked: boolean }[]),
    ]);
    const lg = new Map(logins.map((l) => [l.invite_id, l]));
    return rows.map((r): Row => ({ ...r, login: lg.get(r.id) ?? null }));
  }, []);
  const rows = res.data ?? [];
  const count = (t: Tab) => rows.filter((r) => tabOf(r) === t).length;
  const list = useMemo(() => rows.filter((r) => tabOf(r) === tab), [rows, tab]);

  return (
    <div className="stack">
      <div className="inv-hero">
        <div>
          <h2>{L("Invite a new principal member", "নতুন প্রিন্সিপাল মেম্বার যোগ করুন")}</h2>
          <p className="muted">{L("Make a private link and send it to the person. They add their photos and details and choose a password. You check the form here and approve it.", "একটা প্রাইভেট লিংক বানিয়ে মানুষটাকে পাঠান। সে নিজের ছবি আর তথ্য দেবে, পাসওয়ার্ড ঠিক করবে। আপনি এখানে ফর্মটা দেখে অনুমোদন দেবেন।")}</p>
        </div>
        <button className="btn btn-gold" onClick={() => setMaking(true)}><Icon name="plus" size={18} />{L("Make invite link", "ইনভাইট লিংক বানান")}</button>
      </div>

      <div className="toolbar">
        <Tabs value={tab} onChange={setTab} items={[
          ["submitted", L(`To review (${count("submitted")})`, `দেখতে হবে (${count("submitted")})`)],
          ["open", L(`Waiting for form (${count("open")})`, `ফর্মের অপেক্ষায় (${count("open")})`)],
          ["approved", L("Approved", "অনুমোদিত")],
          ["closed", L("Closed", "বন্ধ")],
        ]} />
      </div>

      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !list.length ? (
          <Empty icon="user" text={{
            submitted: L("No forms waiting for review.", "দেখার মতো কোনো ফর্ম নেই।"),
            open: L("No open links. Make one with the button above.", "খোলা কোনো লিংক নেই। উপরের বাটন দিয়ে বানান।"),
            approved: L("No one approved through a link yet.", "লিংক দিয়ে এখনো কেউ অনুমোদিত হননি।"),
            closed: L("No closed links.", "বন্ধ কোনো লিংক নেই।"),
          }[tab]} />
        ) : (
          <div className="list">
            {list.map((r) => {
              const d = r.data ?? {};
              const name = d.full_name || r.label || L("Unnamed link", "নামহীন লিংক");
              const sub = tab === "open" ? L(`Link valid until ${day(r.expires_at)}`, `লিংক চলবে ${day(r.expires_at)} পর্যন্ত`)
                : tab === "submitted" ? L(`Sent ${when(r.submitted_at)}`, `জমা ${when(r.submitted_at)}`)
                : tab === "approved" ? `${r.member_code ?? ""} · ${day(r.decided_at)}`
                : r.status === "rejected" ? L("Rejected", "বাতিল") : r.status === "revoked" ? L("Link closed", "লিংক বন্ধ") : L("Expired without a form", "ফর্ম ছাড়াই মেয়াদ শেষ");
              return (
                <button key={r.id} className="item" onClick={() => (tab === "open" ? setMade(r) : setOpen(r))}>
                  <Avatar name={name} src={d.avatar_url || null} size={44} />
                  <span className="item-main">
                    <span className="item-title">{name}{r.position && <span className="muted small"> · {L(r.position, r.position_bn || r.position)}</span>}</span>
                    <span className="item-sub">{sub}</span>
                  </span>
                  {tab === "submitted" && <Badge tone="gold">{L("Review", "দেখুন")}</Badge>}
                  {tab === "open" && <Badge tone="warn">{L("Not filled", "পূরণ হয়নি")}</Badge>}
                  {tab === "approved" && (r.login?.member_linked ? <Badge tone="good">{L("Logged in", "লগইন করেছেন")}</Badge> : <Badge>{L("Not logged in yet", "এখনো লগইন করেননি")}</Badge>)}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {making && <MakeLink onClose={() => setMaking(false)} onMade={(r) => { setMaking(false); setMade(r); res.reload(); setTab("open"); }} />}
      {made && <LinkSheet row={made} onClose={() => setMade(null)} onChanged={() => { setMade(null); res.reload(); }} />}
      {open && <Review row={open} onClose={() => setOpen(null)} onChanged={res.reload} />}
    </div>
  );
}

/* ---------- make a link ---------- */
function PositionPicker({ en, bn, onChange }: { en: string; bn: string; onChange: (en: string, bn: string) => void }) {
  const { L } = usePrefs();
  const pos = useData(loadPositions, []);
  const opts = pos.data ?? DEFAULT_POS;
  const known = opts.some(([e]) => e === en);
  const [custom, setCustom] = useState(!!en && !known);
  return (
    <>
      <Field label={L("Position", "পদ")} hint={L("You can change it when you approve.", "অনুমোদনের সময় বদলাতে পারবেন।")}>
        <select value={custom ? "__other" : en} onChange={(e) => {
          const v = e.target.value;
          if (v === "__other") { setCustom(true); onChange("", ""); }
          else { setCustom(false); onChange(v, opts.find(([x]) => x === v)?.[1] ?? ""); }
        }}>
          <option value="">{L("Principal member (no post)", "প্রিন্সিপাল মেম্বার (পদ ছাড়া)")}</option>
          {opts.map(([e, b]) => <option key={e} value={e}>{L(e, b || e)}</option>)}
          <option value="__other">{L("Other position…", "অন্য পদ…")}</option>
        </select>
      </Field>
      {!custom && en && !opts.find(([x]) => x === en)?.[1] && (
        <Field label={L("Position in Bangla", "পদ (বাংলায়)")} hint={L("This position has no Bangla name yet. Write it once; it is used on the Bangla website.", "এই পদের বাংলা নাম এখনো নেই। একবার লিখে দিন, বাংলা ওয়েবসাইটে এটা দেখাবে।")}>
          <input value={bn} onChange={(e) => onChange(en, e.target.value)} placeholder={L("e.g. Photographer in Bangla", "যেমন: ফটোগ্রাফার")} />
        </Field>
      )}
      {custom && (
        <div className="row2">
          <Field label={L("Position in English", "পদ (ইংরেজিতে)")}><input value={en} onChange={(e) => onChange(e.target.value, bn)} placeholder="Media Secretary" /></Field>
          <Field label={L("Position in Bangla", "পদ (বাংলায়)")}><input value={bn} onChange={(e) => onChange(en, e.target.value)} placeholder="মিডিয়া সম্পাদক" /></Field>
        </div>
      )}
    </>
  );
}

function MakeLink({ onClose, onMade }: { onClose: () => void; onMade: (r: Row) => void }) {
  const { L } = usePrefs();
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [pos, setPos] = useState<[string, string]>(["", ""]);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const r = await must(supabase.from("member_invites").insert({
        label: label.trim(), position: pos[0].trim(), position_bn: pos[1].trim(),
        expires_at: new Date(Date.now() + days * 864e5).toISOString(),
      }).select("*").single());
      onMade(r as Row);
    } catch (e) { toast((e as Error).message, "bad"); setBusy(false); }
  };
  return (
    <Sheet title={L("Make invite link", "ইনভাইট লিংক বানান")} onClose={onClose}>
      <div className="form">
        <Field label={L("Who is it for?", "কার জন্য?")} hint={L("Shown on the form as a welcome. Optional.", "ফর্মে স্বাগতম হিসেবে দেখাবে। ঐচ্ছিক।")}>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={L("e.g. Rahim", "যেমন: রহিম")} />
        </Field>
        <PositionPicker en={pos[0]} bn={pos[1]} onChange={(a, b) => setPos([a, b])} />
        <Field label={L("Link works for", "লিংক কতদিন চলবে")}>
          <div className="pill-row">
            {[3, 7, 15, 30].map((d) => <button type="button" key={d} className="chip" aria-pressed={days === d} onClick={() => setDays(d)}>{L(`${d} days`, `${d} দিন`)}</button>)}
          </div>
        </Field>
        <p className="muted small">{L("Each link works once. After the person submits, it closes by itself.", "প্রতিটা লিংক একবারই কাজ করবে। জমা দেওয়ার পর নিজে থেকেই বন্ধ হয়ে যাবে।")}</p>
        <button className="btn btn-gold btn-block" disabled={busy} onClick={save}>{busy ? L("Making…", "বানানো হচ্ছে…") : L("Make link", "লিংক বানান")}</button>
      </div>
    </Sheet>
  );
}

/* ---------- an open link: copy, share, close ---------- */
function LinkSheet({ row, onClose, onChanged }: { row: Row; onClose: () => void; onChanged: () => void }) {
  const { L } = usePrefs();
  const toast = useToast();
  const url = linkOf(row.token);
  const guide = `${SITE}/guide?i=${row.token}`;
  const msg = `${row.label ? `${row.label}, ` : ""}যুক্তবর্ণ সংঘে প্রিন্সিপাল মেম্বার হিসেবে যুক্ত হওয়ার আমন্ত্রণ।\n\n` +
    `১. আগে এই গাইডটা পড়ে নিন (৩ মিনিট লাগবে):\n${guide}\n\n` +
    `২. ভালো লাগলে এই ফর্মটা পূরণ করুন:\n${url}\n\n` +
    `ফর্মের লিংকটা ${day(row.expires_at)} পর্যন্ত চলবে।`;
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast(what); } catch { toast(L("Copy failed. Select the link and copy it.", "কপি হয়নি। লিংকটা সিলেক্ট করে কপি করুন।"), "bad"); }
  };
  const close = async () => {
    if (!confirm(L("Close this link? It will stop working.", "লিংকটা বন্ধ করবেন? এরপর এটা আর কাজ করবে না।"))) return;
    try { await must(supabase.from("member_invites").update({ status: "revoked" }).eq("id", row.id)); toast(L("Link closed", "লিংক বন্ধ হয়েছে")); onChanged(); }
    catch (e) { toast((e as Error).message, "bad"); }
  };
  return (
    <Sheet title={row.label ? L(`Link for ${row.label}`, `${row.label}-এর লিংক`) : L("Invite link", "ইনভাইট লিংক")} onClose={onClose}>
      <div className="form">
        <div className="inv-link">
          <code>{url}</code>
          <button className="btn btn-gold btn-sm" onClick={() => copy(url, L("Link copied", "লিংক কপি হয়েছে"))}>{L("Copy", "কপি")}</button>
        </div>
        <p className="muted small">{L(`Works until ${day(row.expires_at)}${row.position ? ` · Position: ${row.position}` : ""}`, `${day(row.expires_at)} পর্যন্ত চলবে${row.position ? ` · পদ: ${row.position_bn || row.position}` : ""}`)}</p>
        <div className="inv-share">
          <a className="btn btn-block inv-wa" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener"><Icon name="send" size={18} />{L("Send on WhatsApp", "WhatsApp-এ পাঠান")}</a>
          {typeof navigator !== "undefined" && "share" in navigator
            ? <button className="btn btn-ghost btn-block" onClick={() => navigator.share({ text: msg }).catch(() => {})}><Icon name="external" size={18} />{L("Share another way", "অন্যভাবে শেয়ার করুন")}</button>
            : <button className="btn btn-ghost btn-block" onClick={() => copy(msg, L("Message copied", "মেসেজ কপি হয়েছে"))}>{L("Copy message", "মেসেজ কপি করুন")}</button>}
        </div>
        <a className="linkbtn" href={url} target="_blank" rel="noopener">{L("Open the form to see it", "ফর্মটা খুলে দেখুন")}</a>
        <button className="btn btn-danger btn-sm" onClick={close}>{L("Close this link", "লিংকটা বন্ধ করুন")}</button>
      </div>
    </Sheet>
  );
}

/* ---------- review a submitted form ---------- */
function Review({ row, onClose, onChanged }: { row: Row; onClose: () => void; onChanged: () => void }) {
  const { L } = usePrefs();
  const toast = useToast();
  const d = row.data ?? {};
  const [pos, setPos] = useState<[string, string]>([row.position ?? "", row.position_bn ?? ""]);
  const [mid, setMid] = useState<string>(row.member_code ?? "");
  const [join, setJoin] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ member_id: string; slug: string; linked: boolean } | null>(
    row.status === "approved" ? { member_id: row.member_code, slug: "", linked: !!row.login?.member_linked } : null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const age = d.date_of_birth ? ageOf(d.date_of_birth) : null;
  useData(async () => {
    if (row.status !== "submitted" || mid) return null;
    const { data } = await supabase.rpc("next_principal_member_id");
    if (data) setMid(data as string);
    return null;
  }, []);

  const approve = async () => {
    setBusy(true);
    try {
      const out = await must(supabase.rpc("approve_member_invite", { _id: row.id, _position: pos[0], _position_bn: pos[1], _member_id: mid, _join_date: join }));
      setResult(out as { member_id: string; slug: string; linked: boolean });
      toast(L(`${d.full_name} approved`, `${d.full_name} অনুমোদিত`));
      onChanged();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const reject = async () => {
    setBusy(true);
    try {
      await must(supabase.from("member_invites").update({ status: "rejected", reject_reason: reason.trim(), decided_at: new Date().toISOString() }).eq("id", row.id));
      toast(L("Form rejected", "ফর্ম বাতিল হয়েছে"));
      onChanged(); onClose();
    } catch (e) { toast((e as Error).message, "bad"); setBusy(false); }
  };

  const posText = (pos[1] || pos[0]) ? `পদ: ${pos[1] || pos[0]}\n` : "";
  const welcome = result ? `প্রিয় ${d.full_name},\nযুক্তবর্ণ সংঘে আপনাকে স্বাগতম! আপনার তথ্য ভেরিফাই করা হয়েছে।\n\n` +
    `মেম্বার আইডি: ${result.member_id}\n${posText}\n` +
    `এখন যা করবেন:\n` +
    `১. লগইন করুন: ${APP_URL}\n   ${d.email} আর ফর্মে দেওয়া পাসওয়ার্ড দিয়ে (অথবা "Continue with Google" চেপে এই Gmail দিয়ে)।\n` +
    `২. চ্যাটে "যুক্তবর্ণ পরিবার" গ্রুপে আপনাকে যোগ করা হয়েছে। সবাইকে হাই বলুন!\n` +
    `৩. "আরও › আমার দায়িত্ব"-এ আপনার পদের দায়িত্ব আর সবার দায়িত্ব লেখা আছে। দায়িত্ব না করলে পয়েন্ট কাটা যায়।\n` +
    `৪. "পয়েন্ট ও লিডারবোর্ড"-এ সবার রেটিং দেখা যায়। লিডারবোর্ডে প্রথম হলে সংঘের পক্ষ থেকে পুরস্কার।\n` +
    `৫. মাসিক ফান্ড ১০০ টাকা। হিসাব অ্যাপের "ফান্ড"-এ।\n\n` +
    `কোথায় কী আছে, ছবিসহ গাইড:\n${GUIDE_PDF}\n` +
    (result.slug ? `\nআপনার প্রোফাইল: ${SITE}/members/${result.slug}\n` : "") +
    `\nকিছু না বুঝলে "যুক্তবর্ণ পরিবার" গ্রুপে জিজ্ঞেস করুন।` : "";

  return (
    <Sheet title={d.full_name || row.label || L("Form", "ফর্ম")} onClose={onClose} wide>
      <div className="inv-review">
        <div className="inv-pc">
          <div className="inv-pc-cover" style={d.landscape_image ? { backgroundImage: `url(${d.landscape_image})` } : undefined} />
          {d.avatar_url && <a href={d.avatar_url} target="_blank" rel="noopener" className="inv-pc-av"><img src={d.avatar_url} alt="" /></a>}
          <strong>{d.full_name}</strong>
          {d.full_name_bn && <span className="muted">{d.full_name_bn}</span>}
          <span className="inv-pc-links">
            {d.landscape_image && <a href={d.landscape_image} target="_blank" rel="noopener">{L("Cover", "কভার")}</a>}
            {d.avatar_url && <a href={d.avatar_url} target="_blank" rel="noopener">{L("Photo", "ছবি")}</a>}
          </span>
        </div>

        <dl className="kv kv-left inv-kv">
          <dt>{L("Date of birth", "জন্ম তারিখ")}</dt><dd>{day(d.date_of_birth)}{age !== null && L(` (${age} years)`, ` (${age} বছর)`)}</dd>
          <dt>{L("Blood group", "রক্তের গ্রুপ")}</dt><dd>{d.blood_group}</dd>
          <dt>{L("Mobile", "মোবাইল")}</dt><dd><a href={`tel:${d.phone}`}>{d.phone}</a> · <a href={waLink(d.phone, "")} target="_blank" rel="noopener">WhatsApp</a></dd>
          <dt>{L("Address", "ঠিকানা")}</dt><dd>{d.address}</dd>
          <dt>Facebook</dt><dd><a href={d.facebook_url} target="_blank" rel="noopener">{d.facebook_url}</a></dd>
          <dt>Instagram</dt><dd>{d.instagram_url ? <a href={d.instagram_url} target="_blank" rel="noopener">{d.instagram_url}</a> : <span className="muted">{L("None", "নেই")}</span>}</dd>
          <dt>{L("Mainly active", "বেশি সক্রিয়")}</dt><dd>{MODE[d.active_mode] ? L(...MODE[d.active_mode]) : d.active_mode}</dd>
          <dt>Gmail</dt><dd>{d.email}</dd>
          <dt>{L("Login", "লগইন")}</dt><dd>{row.account === "existing" ? L("This Gmail already had an account; it will be used.", "এই Gmail-এ আগে থেকেই অ্যাকাউন্ট ছিল; সেটাই ব্যবহার হবে।") : L("Made with the password they chose.", "তাদের দেওয়া পাসওয়ার্ড দিয়ে বানানো হয়েছে।")}</dd>
          <dt>{L("Pages and rules", "পেইজ ও নিয়ম")}</dt><dd>{L("Followed both pages · agreed to the rules", "দুটো পেইজ ফলো করেছেন · নিয়ম মেনেছেন")} <Icon name="check" size={14} /></dd>
          <dt>{L("Submitted", "জমা")}</dt><dd>{when(row.submitted_at)}</dd>
          {row.status === "rejected" && <><dt>{L("Rejected", "বাতিল")}</dt><dd>{row.reject_reason || "—"}</dd></>}
        </dl>

        {row.status === "submitted" && !result && !rejecting && (
          <div className="inv-approve">
            <h3>{L("Approve as principal member", "প্রিন্সিপাল মেম্বার হিসেবে অনুমোদন")}</h3>
            <div className="form">
              <PositionPicker en={pos[0]} bn={pos[1]} onChange={(a, b) => setPos([a, b])} />
              <div className="row2">
                <Field label={L("Member ID", "মেম্বার আইডি")} hint={L("The next free ID is filled in.", "পরের খালি আইডি বসানো আছে।")}><input value={mid} onChange={(e) => setMid(e.target.value.toUpperCase())} /></Field>
                <Field label={L("With us since", "যোগদানের তারিখ")}><input type="date" value={join} onChange={(e) => setJoin(e.target.value)} /></Field>
              </div>
              <p className="muted small">{L("Approving puts them on the website with this photo and details, and gives their login the principal member role.", "অনুমোদন দিলে এই ছবি আর তথ্য দিয়ে ওয়েবসাইটে দেখা যাবে, আর তাদের লগইনে প্রিন্সিপাল মেম্বার রোল যুক্ত হবে।")}</p>
              <div className="pill-row">
                <button className="btn btn-gold" disabled={busy || !mid} onClick={approve}><Icon name="check" size={18} />{busy ? L("Approving…", "অনুমোদন হচ্ছে…") : L("Approve", "অনুমোদন দিন")}</button>
                <button className="btn btn-ghost" disabled={busy} onClick={() => setRejecting(true)}>{L("Reject", "বাতিল করুন")}</button>
              </div>
            </div>
          </div>
        )}

        {rejecting && (
          <div className="inv-approve">
            <h3>{L("Reject this form", "ফর্মটা বাতিল করুন")}</h3>
            <div className="form">
              <Field label={L("Reason (only admins see it)", "কারণ (শুধু অ্যাডমিন দেখবেন)")}><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              <div className="pill-row">
                <button className="btn btn-danger" disabled={busy} onClick={reject}>{L("Reject", "বাতিল করুন")}</button>
                <button className="btn btn-ghost" onClick={() => setRejecting(false)}>{L("Back", "ফিরে যান")}</button>
              </div>
            </div>
          </div>
        )}

        {result && (
          <div className="inv-approve inv-ok">
            <h3><Icon name="check" size={18} /> {L(`Approved · ${result.member_id}`, `অনুমোদিত · ${result.member_id}`)}</h3>
            <p className="muted small">{result.linked
              ? L("Their login is linked. They can use the member app now.", "লগইন যুক্ত হয়ে গেছে। এখনই মেম্বার অ্যাপ ব্যবহার করতে পারবেন।")
              : L("Their login links the first time they sign in with this Gmail.", "এই Gmail দিয়ে প্রথমবার লগইন করলেই যুক্ত হয়ে যাবে।")}</p>
            {welcome && <a className="btn inv-wa" href={waLink(d.phone, welcome)} target="_blank" rel="noopener"><Icon name="send" size={18} />{L("Send details on WhatsApp", "WhatsApp-এ Details পাঠান")}</a>}
            {result.slug && <a className="linkbtn" href={`${SITE}/members/${result.slug}`} target="_blank" rel="noopener">{L("See their profile", "প্রোফাইল দেখুন")}</a>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
