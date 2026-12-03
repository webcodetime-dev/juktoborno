/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { en as defEn, bn as defBn, defaultSettings } from "@site/text";
import { must, supabase } from "@shared/supabase";
import { useAuth, useData, usePrefs, useToast } from "@shared/core";
import { Badge, Card, Empty, Failed, Field, Loading, Tabs } from "@shared/ui";
import { Icon } from "@shared/icons";
import { Crud, GalleryInput, ImageInput, day, loadPrograms, taka, type FieldDef, type Row } from "./kit";

const SITE = "https://juktoborno.org";

/* ---------- Website text: every built-in sentence, in English and Bangla ---------- */

interface Entry { key: string; page: string; en: string; bn: string; list: boolean }
function flatten(e: any, b: any, prefix: string[] = []): Entry[] {
  const out: Entry[] = [];
  for (const k of Object.keys(e)) {
    const path = [...prefix, k];
    const ev = e[k], bv = b?.[k];
    if (typeof ev === "string") out.push({ key: path.join("."), page: path.length > 1 ? path[0] : "general", en: ev, bn: typeof bv === "string" ? bv : "", list: false });
    else if (Array.isArray(ev)) out.push({ key: path.join("."), page: path.length > 1 ? path[0] : "general", en: ev.join("\n"), bn: Array.isArray(bv) ? bv.join("\n") : "", list: true });
    else if (ev && typeof ev === "object") out.push(...flatten(ev, bv, path));
  }
  return out;
}
const PAGE_NAMES: Record<string, [string, string]> = {
  general: ["General", "সাধারণ"], common: ["Shared messages", "সাধারণ বার্তা"], nav: ["Menu", "মেনু"], home: ["Home", "হোম"], fund: ["Fund box", "ফান্ড বক্স"],
  about: ["About", "আমাদের কথা"], programs: ["Programs", "প্রোগ্রাম"], program: ["Program page", "প্রোগ্রাম পেজ"], members: ["Members", "সদস্য"], member: ["Member profile", "সদস্য প্রোফাইল"],
  upcoming: ["Upcoming", "আসন্ন"], posts: ["Updates", "আপডেট"], donate: ["Donate", "দান"], contact: ["Contact", "যোগাযোগ"], verify: ["Verify", "যাচাই"],
  join: ["Join", "যোগদান"], login: ["Login", "লগইন"], footer: ["Footer", "ফুটার"],
};

export function SiteText() {
  const { L } = usePrefs();
  const { session } = useAuth();
  const toast = useToast();
  const entries = useMemo(() => flatten(defEn, defBn), []);
  const pages = useMemo(() => Array.from(new Set(entries.map((e) => e.page))), [entries]);
  const [page, setPage] = useState(pages.includes("home") ? "home" : pages[0]);
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<Record<string, { en: string; bn: string }>>({});
  const [busy, setBusy] = useState(false);
  const res = useData(async () => (await must(supabase.from("site_content").select("key,en,bn").not("key", "like", "settings.%"))) as Row[], []);
  const saved = useMemo(() => Object.fromEntries((res.data ?? []).map((r) => [r.key, { en: r.en ?? "", bn: r.bn ?? "" }])), [res.data]);
  useEffect(() => { setDraft(saved); }, [saved]);

  const shown = entries.filter((e) => (q ? `${e.key} ${e.en} ${e.bn}`.toLowerCase().includes(q.toLowerCase()) : e.page === page));
  const changed = Object.keys(draft).filter((k) => JSON.stringify(draft[k]) !== JSON.stringify(saved[k] ?? { en: "", bn: "" }));
  const setVal = (k: string, lang: "en" | "bn", v: string) => setDraft((d) => ({ ...d, [k]: { en: d[k]?.en ?? "", bn: d[k]?.bn ?? "", [lang]: v } }));

  const save = async () => {
    setBusy(true);
    try {
      const up: Row[] = [], del: string[] = [];
      for (const k of changed) {
        const e = entries.find((x) => x.key === k)!;
        const d = draft[k];
        const conv = (s: string) => (e.list ? JSON.stringify(s.split("\n").map((x) => x.trim()).filter(Boolean)) : s);
        if (!d.en.trim() && !d.bn.trim()) del.push(k);
        else up.push({ key: k, page: e.page, kind: e.list ? "list" : e.en.length > 90 ? "longtext" : "text", label: k, en: d.en.trim() ? conv(d.en) : "", bn: d.bn.trim() ? conv(d.bn) : "", updated_by: session?.user.id, updated_at: new Date().toISOString() });
      }
      if (up.length) await must(supabase.from("site_content").upsert(up));
      if (del.length) await must(supabase.from("site_content").delete().in("key", del));
      toast(L(`Saved ${changed.length} change(s). The website shows them on next load.`, `${changed.length}টি পরিবর্তন সেভ হয়েছে। ওয়েবসাইটে পরের বার লোডে দেখা যাবে।`));
      res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  // Lists are stored as JSON arrays; show them one item per line.
  const show = (k: string, lang: "en" | "bn") => {
    const v = draft[k]?.[lang] ?? "";
    if (v.startsWith("[")) { try { const a = JSON.parse(v); if (Array.isArray(a)) return a.join("\n"); } catch { /* plain */ } }
    return v;
  };

  return (
    <div className="stack">
      <p className="lead">{L("Every sentence on juktoborno.org. Leave a box empty to keep the built-in text (shown faintly). Your text replaces it.", "juktoborno.org-এর প্রতিটি লেখা। বক্স খালি রাখলে আগের লেখা থাকবে (হালকা করে দেখানো)। আপনার লেখা দিলে সেটা বসবে।")}</p>
      <div className="toolbar">
        <div className="search"><Icon name="search" /><input placeholder={L("Search all text", "সব লেখায় খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <a className="btn btn-ghost" href={SITE} target="_blank" rel="noopener"><Icon name="external" size={16} />{L("Open website", "ওয়েবসাইট খুলুন")}</a>
        <button className="btn btn-gold" disabled={!changed.length || busy} onClick={save}>{busy ? L("Saving…", "সেভ হচ্ছে…") : L(`Save ${changed.length || ""} change(s)`, `${changed.length || ""} পরিবর্তন সেভ`)}</button>
      </div>
      {!q && <div className="pill-row">{pages.map((p) => <button key={p} className="chip" aria-pressed={page === p} onClick={() => setPage(p)}>{PAGE_NAMES[p] ? L(...PAGE_NAMES[p]) : p}</button>)}</div>}
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : (
          <div className="text-list">
            {shown.map((e) => {
              const long = e.list || e.en.length > 70;
              const Tag = long ? "textarea" : "input";
              return (
                <div key={e.key} className={`text-row ${changed.includes(e.key) ? "is-changed" : ""}`}>
                  <span className="text-key">{e.key.split(".").slice(e.page === "general" ? 0 : 1).join(" › ")}{e.list && <Badge>{L("one per line", "প্রতি লাইনে একটি")}</Badge>}{saved[e.key] && <Badge tone="gold">{L("edited", "এডিট করা")}</Badge>}</span>
                  <div className="bi-cols">
                    <label><span className="bi-tag">EN</span><Tag rows={long ? Math.min(8, Math.ceil(e.en.length / 70) + 1) : undefined} placeholder={e.en} value={show(e.key, "en")} onChange={(x: any) => setVal(e.key, "en", x.target.value)} /></label>
                    <label lang="bn"><span className="bi-tag">বাং</span><Tag rows={long ? Math.min(8, Math.ceil(e.bn.length / 60) + 1) : undefined} placeholder={e.bn} value={show(e.key, "bn")} onChange={(x: any) => setVal(e.key, "bn", x.target.value)} /></label>
                  </div>
                </div>
              );
            })}
            {!shown.length && <Empty text={L("No text matches.", "কোনো লেখা মেলেনি।")} />}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------- Website settings: payment numbers, contact, social links, fund display ---------- */

const SETTING_LABELS: Record<string, [string, string, string?]> = {
  bkash: ["bKash number", "বিকাশ নাম্বার"], nagad: ["Nagad number", "নগদ নাম্বার"], rocket: ["Rocket number", "রকেট নাম্বার"], qr_image: ["Payment QR code", "পেমেন্ট QR কোড"],
  team_photo: ["Team photo on the Principal members page", "Principal members পেজের দলের ছবি", "Leave empty to use the current group photo"],
  phone: ["Phone", "ফোন"], email: ["Email", "ইমেইল"], address: ["Address", "ঠিকানা"], map_embed: ["Google Maps embed link", "গুগল ম্যাপ এমবেড লিংক", "Google Maps › Share › Embed a map › copy the src link"],
  facebook: ["Facebook page", "ফেসবুক পেজ"], instagram: ["Instagram", "ইনস্টাগ্রাম"], youtube: ["YouTube", "ইউটিউব"], whatsapp: ["WhatsApp link", "হোয়াটসঅ্যাপ লিংক"], linkedin: ["LinkedIn", "লিংকডইন"],
  fund_manual: ["Show fund numbers typed below instead of the automatic ones", "স্বয়ংক্রিয় হিসাবের বদলে নিচের সংখ্যা দেখান", "Type yes to turn on, leave empty for automatic"],
  fund_manual_balance: ["Fund balance (manual)", "ফান্ড ব্যালান্স (হাতে লেখা)"], fund_manual_received: ["Total received (manual)", "মোট প্রাপ্তি (হাতে লেখা)"], fund_manual_spent: ["Total spent (manual)", "মোট খরচ (হাতে লেখা)"],
};

export function SiteSettings() {
  const { L } = usePrefs();
  const { session } = useAuth();
  const toast = useToast();
  const keys = Object.keys(defaultSettings);
  const [v, setV] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const res = useData(async () => (await must(supabase.from("site_content").select("key,en").like("key", "settings.%"))) as Row[], []);
  useEffect(() => { if (res.data) setV(Object.fromEntries(res.data.map((r) => [r.key.slice(9), r.en ?? ""]))); }, [res.data]);
  const save = async () => {
    setBusy(true);
    try {
      await must(supabase.from("site_content").upsert(keys.map((k) => ({ key: `settings.${k}`, page: "settings", kind: k === "qr_image" || k === "team_photo" ? "image" : "text", label: k, en: v[k] ?? "", bn: "", updated_by: session?.user.id, updated_at: new Date().toISOString() }))));
      toast(L("Settings saved", "সেটিংস সেভ হয়েছে"));
      res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const groups: [string, string, string[]][] = [
    ["Payments", "পেমেন্ট", ["bkash", "nagad", "rocket", "qr_image"]],
    ["Contact", "যোগাযোগ", ["phone", "email", "address", "map_embed"]],
    ["Social links", "সোশ্যাল লিংক", ["facebook", "instagram", "youtube", "whatsapp", "linkedin"]],
    ["Fund box on the home page", "হোম পেজের ফান্ড বক্স", ["fund_manual", "fund_manual_balance", "fund_manual_received", "fund_manual_spent"]],
    ["Photos", "ছবি", ["team_photo"]],
  ];
  if (res.loading) return <Loading />;
  if (res.error) return <Failed onRetry={res.reload} />;
  return (
    <div className="stack">
      {groups.map(([en, bn, ks]) => (
        <Card key={en} title={L(en, bn)}>
          <div className="fgrid">
            {ks.map((k) => {
              const [le, lb, hint] = SETTING_LABELS[k] ?? [k, k];
              return (
                <div key={k} className={k === "qr_image" || k === "team_photo" || k === "map_embed" || k === "fund_manual" ? "full" : ""}>
                  <Field label={L(le, lb)} hint={hint}>
                    {k === "qr_image" || k === "team_photo" ? <ImageInput bucket="site" value={v[k] || null} onChange={(u) => setV((x) => ({ ...x, [k]: u ?? "" }))} />
                      : <input value={v[k] ?? ""} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} inputMode={["bkash", "nagad", "rocket", "phone"].includes(k) ? "tel" : undefined} />}
                  </Field>
                </div>
              );
            })}
          </div>
        </Card>
      ))}
      <div className="sticky-save"><button className="btn btn-gold" onClick={save} disabled={busy}>{busy ? L("Saving…", "সেভ হচ্ছে…") : L("Save settings", "সেটিংস সেভ করুন")}</button></div>
    </div>
  );
}

/* ---------- Programs ---------- */

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60);

const PROGRAM_FIELDS: FieldDef[] = [
  { key: "title", label: ["Title", "শিরোনাম"], bn: true, required: true },
  { key: "subtitle", label: ["Short line", "ছোট বর্ণনা"], bn: true },
  { key: "type", label: ["Status", "অবস্থা"], type: "select", options: [["completed", "Completed"], ["upcoming", "Upcoming"]], half: true },
  { key: "kind", label: ["Kind", "ধরন"], type: "select", options: [["flood", "Flood relief"], ["winter", "Winter"], ["ramadan", "Ramadan"], ["other", "Other"]], half: true },
  { key: "program_date", label: ["Date", "তারিখ"], type: "date", half: true },
  { key: "slug", label: ["Link name", "লিংকের নাম"], hint: "juktoborno.org/programs/this-name. Filled from the title if empty.", half: true },
  { key: "location", label: ["Location", "স্থান"], bn: true },
  { key: "cover_image", label: ["Cover photo", "কভার ছবি"], type: "image", bucket: "programs" },
  { key: "description", label: ["Full story", "পুরো বিবরণ"], type: "textarea", bn: true },
  { key: "gallery", label: ["Photo gallery", "ছবির গ্যালারি"], type: "gallery", bucket: "programs" },
  { key: "timeline", label: ["Timeline (what happened, step by step)", "টাইমলাইন (ধাপে ধাপে কী হয়েছে)"], type: "bilist" },
  { key: "people_reached", label: ["People reached", "উপকারভোগী"], type: "number", half: true },
  { key: "volunteers_count", label: ["Volunteers who joined", "অংশ নেওয়া স্বেচ্ছাসেবক"], type: "number", half: true },
  { key: "volunteers_needed", label: ["Volunteers needed (upcoming)", "প্রয়োজনীয় স্বেচ্ছাসেবক (আসন্ন)"], type: "number", half: true },
  { key: "budget_goal", label: ["Budget goal ৳", "বাজেট লক্ষ্য ৳"], type: "number", half: true },
  { key: "fund_raised", label: ["Fund raised ৳", "সংগৃহীত ফান্ড ৳"], type: "number", half: true },
  { key: "position", label: ["Order", "ক্রম"], type: "number", half: true },
  { key: "facebook_url", label: ["Facebook post", "ফেসবুক পোস্ট"], type: "url", half: true },
  { key: "instagram_url", label: ["Instagram post", "ইনস্টাগ্রাম পোস্ট"], type: "url", half: true },
  { key: "published", label: ["Published on the website", "ওয়েবসাইটে প্রকাশিত"], type: "bool" },
];

export function Programs() {
  const { L } = usePrefs();
  return (
    <Crud table="programs" order={["program_date", false]} fields={PROGRAM_FIELDS} noun="program" nounBn="প্রোগ্রাম"
      defaults={{ type: "completed", kind: "other", published: true, gallery: [], timeline: [], position: 0 }}
      itemImage={(r) => r.cover_image} itemTitle={(r) => r.title}
      itemSub={(r) => `${day(r.program_date)} · ${r.location || ""}`}
      itemSide={(r) => <span className="pill-row">{!r.published && <Badge tone="warn">{L("Hidden", "লুকানো")}</Badge>}<Badge tone={r.type === "upcoming" ? "gold" : "plain"}>{r.type === "upcoming" ? L("Upcoming", "আসন্ন") : L("Done", "সম্পন্ন")}</Badge></span>}
      transform={(p) => { p.slug = slugify(p.slug || p.title) || `program-${Date.now().toString(36)}`; void loadPrograms(true); return p; }}
      extra={(r) => <ProgramExpenses programId={r.id} />} />
  );
}

function ProgramExpenses({ programId }: { programId: string }) {
  const { L } = usePrefs();
  const toast = useToast();
  const [t, setT] = useState(""); const [a, setA] = useState(""); const [tb, setTb] = useState("");
  const res = useData(async () => (await must(supabase.from("program_expenses").select("*").eq("program_id", programId).order("created_at"))) as Row[], [programId]);
  const total = (res.data ?? []).reduce((s, x) => s + Number(x.amount || 0), 0);
  const add = async () => {
    if (!t.trim() || !a) return;
    try { await must(supabase.from("program_expenses").insert({ program_id: programId, title: t.trim(), amount: Number(a), bn: tb.trim() ? { title: tb.trim() } : {} })); setT(""); setA(""); setTb(""); res.reload(); }
    catch (e) { toast((e as Error).message, "bad"); }
  };
  return (
    <fieldset className="box">
      <legend>{L("Spending breakdown", "খরচের হিসাব")} · {taka(total)}</legend>
      <div className="list">
        {(res.data ?? []).map((x) => (
          <div key={x.id} className="item"><span className="item-main"><span className="item-title">{x.title}</span>{x.bn?.title && <span className="item-sub" lang="bn">{x.bn.title}</span>}</span><span className="money">{taka(x.amount)}</span>
            <button className="icon-btn" onClick={async () => { await supabase.from("program_expenses").delete().eq("id", x.id); res.reload(); }} aria-label={L("Delete", "মুছুন")}><Icon name="trash" size={16} /></button></div>
        ))}
      </div>
      <div className="inline-add">
        <input placeholder={L("Item (e.g. Rice 200 kg)", "খাত (যেমন চাল ২০০ কেজি)")} value={t} onChange={(e) => setT(e.target.value)} />
        <input placeholder="বাংলায়" lang="bn" value={tb} onChange={(e) => setTb(e.target.value)} />
        <input placeholder="৳" type="number" inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} />
        <button type="button" className="btn btn-ghost" onClick={add}><Icon name="plus" size={16} />{L("Add", "যোগ")}</button>
      </div>
    </fieldset>
  );
}

/* ---------- Posts (updates + home popup) ---------- */

export function Posts() {
  const { L } = usePrefs();
  return (
    <Crud table="posts" order={["posted_at", false]} noun="update" nounBn="আপডেট" defaults={{ posted_at: new Date().toISOString(), popup_enabled: false }}
      fields={[
        { key: "title", label: ["Title", "শিরোনাম"], bn: true, required: true },
        { key: "description", label: ["Text", "লেখা"], type: "textarea", bn: true },
        { key: "image_url", label: ["Photo", "ছবি"], type: "image", bucket: "posts" },
        { key: "posted_at", label: ["Date", "তারিখ"], type: "datetime", half: true },
        { key: "facebook_url", label: ["Facebook link", "ফেসবুক লিংক"], type: "url", half: true },
        { key: "instagram_url", label: ["Instagram link", "ইনস্টাগ্রাম লিংক"], type: "url", half: true },
        { key: "popup_enabled", label: ["Show as a popup on the home page", "হোম পেজে পপআপ হিসেবে দেখান"], type: "bool", half: true },
        { key: "popup_expires_at", label: ["Stop the popup on", "পপআপ বন্ধ হবে"], type: "datetime", half: true },
      ]}
      itemImage={(r) => r.image_url} itemTitle={(r) => r.title} itemSub={(r) => day(r.posted_at)}
      itemSide={(r) => r.popup_enabled && (!r.popup_expires_at || new Date(r.popup_expires_at) > new Date()) ? <Badge tone="gold">{L("Popup on", "পপআপ চালু")}</Badge> : null} />
  );
}

/* ---------- Home page stories (grouped sections) ---------- */

export function Stories() {
  const { L } = usePrefs();
  const [tab, setTab] = useState<"stories" | "groups">("stories");
  const groups = useData(async () => (await must(supabase.from("section_groups").select("id,title").order("position"))) as Row[], [tab]);
  return (
    <div className="stack">
      <Tabs value={tab} onChange={setTab} items={[["stories", L("Stories", "গল্প")], ["groups", L("Story groups", "গল্পের গ্রুপ")]]} />
      {tab === "groups" ? (
        <Crud key="g" table="section_groups" order={["position", true]} noun="group" nounBn="গ্রুপ" defaults={{ position: 0, placement: "home" }}
          fields={[
            { key: "title", label: ["Group title", "গ্রুপের নাম"], bn: true, required: true },
            { key: "subtitle", label: ["Subtitle", "সাবটাইটেল"], bn: true },
            { key: "placement", label: ["Where it shows", "কোথায় দেখাবে"], type: "select", options: [["home", L("Home page, moving 'Our story' row", "হোম পেজ, চলমান 'Our story' সারি")], ["about", L("About page, as cards above 'What we do'", "About পেজ, 'What we do'-এর উপরে কার্ড হিসেবে")]], half: true },
            { key: "position", label: ["Order", "ক্রম"], type: "number", half: true },
          ]}
          itemTitle={(r) => r.title} itemSub={(r) => `${r.placement === "about" ? L("About page", "About পেজ") : L("Home page", "হোম পেজ")}${r.subtitle ? " · " + r.subtitle : ""}`} />
      ) : groups.loading ? <Loading /> : (
        <Crud key="s" table="sections" order={["position", true]} noun="story" nounBn="গল্প" defaults={{ position: 0, group_id: groups.data?.[0]?.id ?? null }}
          fields={[
            { key: "group_id", label: ["Group", "গ্রুপ"], type: "select", options: [["", "—"], ...(groups.data ?? []).map((g) => [g.id, g.title] as [string, string])], half: true },
            { key: "position", label: ["Order", "ক্রম"], type: "number", half: true },
            { key: "title", label: ["Title", "শিরোনাম"], bn: true, required: true },
            { key: "subtitle", label: ["Subtitle", "সাবটাইটেল"], bn: true },
            { key: "description", label: ["Story", "গল্প"], type: "textarea", bn: true },
            { key: "image_url", label: ["Photo", "ছবি"], type: "image", bucket: "sections" },
          ]}
          transform={(p) => ({ ...p, group_id: p.group_id || null })}
          itemImage={(r) => r.image_url} itemTitle={(r) => r.title} itemSub={(r) => (groups.data ?? []).find((g) => g.id === r.group_id)?.title ?? ""} />
      )}
    </div>
  );
}

/* ---------- Duties for each position ---------- */

export function DutiesAdmin() {
  const { L } = usePrefs();
  const positions = useData(async () => Array.from(new Set(((await must(supabase.from("profiles").select("position"))) as Row[]).map((r) => r.position).filter(Boolean))) as string[], []);
  return (
    <Crud table="principal_duties" order={["group_order", true]} noun="duty" nounBn="দায়িত্ব" defaults={{ penalty_points: 0, group_order: 0 }}
      searchKeys={["title", "position", "category", "member_code", "holder_name"]}
      intro={<p className="lead">{L("A duty with a member ID shows only for that person. Without one, it shows for everyone whose English position matches exactly; use \"All principal members\" for duties everyone has. A duty written for someone without a member ID stays hidden until you add one.", "মেম্বার আইডি দেওয়া দায়িত্ব শুধু সেই সদস্যের জন্য দেখায়। আইডি না দিলে যাদের ইংরেজি পদ হুবহু মেলে তাদের সবার জন্য দেখায়; সবার দায়িত্বের জন্য \"All principal members\" লিখুন। মেম্বার আইডি নেই এমন কারো নামে লেখা দায়িত্ব আইডি না দেওয়া পর্যন্ত লুকানো থাকে।")}
        {positions.data?.length ? <> {L("Positions in use:", "ব্যবহৃত পদ:")} {positions.data.join(", ")}</> : null}</p>}
      fields={[
        { key: "position", label: ["Position", "পদ"], required: true, half: true },
        { key: "category", label: ["Category", "বিভাগ"], type: "select", options: [["online", "Online"], ["offline", "Offline"], ["", "—"]], half: true },
        { key: "member_code", label: ["Only for member ID", "শুধু এই মেম্বার আইডির জন্য"], hint: "e.g. JBOPM12. Leave empty for the whole position.", half: true },
        { key: "holder_name", label: ["Written for (name)", "যার জন্য লেখা (নাম)"], hint: "Only when the person has no member ID yet", half: true },
        { key: "title", label: ["Duty", "দায়িত্ব"], bn: true, required: true },
        { key: "penalty_points", label: ["Points (+ for doing it, − for missing it)", "পয়েন্ট (+ করলে, − না করলে)"], type: "number", half: true },
        { key: "group_order", label: ["Order", "ক্রম"], type: "number", half: true },
      ]}
      transform={(p) => ({ ...p, member_code: (p.member_code || "").trim().toUpperCase() || null, holder_name: (p.holder_name || "").trim() || null })}
      itemTitle={(r) => r.title} itemSub={(r) => [r.position, r.member_code || (r.holder_name ? `${r.holder_name} (${L("hidden: no member ID", "লুকানো: মেম্বার আইডি নেই")})` : ""), r.category].filter(Boolean).join(" · ")}
      itemSide={(r) => r.penalty_points ? <Badge tone={r.penalty_points > 0 ? "good" : "bad"}>{r.penalty_points > 0 ? "+" : "−"}{Math.abs(r.penalty_points)}</Badge> : null} />
  );
}

/* ---------- Home photo strip ---------- */

export function PhotoStripAdmin() {
  const { L } = usePrefs();
  const { session } = useAuth();
  const toast = useToast();
  const [list, setList] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const res = useData(async () => (await must(supabase.from("site_content").select("en").eq("key", "photos.strip"))) as Row[], []);
  useEffect(() => {
    if (!res.data) return;
    try { const v = JSON.parse(res.data[0]?.en || "[]"); setList(Array.isArray(v) ? v : []); } catch { setList([]); }
  }, [res.data]);
  const save = async () => {
    setBusy(true);
    try {
      await must(supabase.from("site_content").upsert({ key: "photos.strip", page: "home", kind: "gallery", label: "Home photo strip", en: JSON.stringify(list ?? []), bn: "", updated_by: session?.user.id, updated_at: new Date().toISOString() }));
      toast(L("Photos saved. The home page shows them now.", "ছবি সেভ হয়েছে। হোম পেজে এখন দেখাচ্ছে।"));
      res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  if (res.loading || list === null) return <Loading />;
  if (res.error) return <Failed onRetry={res.reload} />;
  return (
    <div className="stack">
      <Card title={L("Photos on the home page strip", "হোম পেজের ছবির সারি")}>
        <p className="muted">{L(
          "Add photos from your programs and events. They run across the home page in two moving rows, in this order. Until you add any, the website uses the photos of completed programs.",
          "প্রোগ্রাম আর ইভেন্টের ছবি যোগ করুন। হোম পেজে দুই সারিতে এই ক্রমে ঘুরতে থাকবে। কোনো ছবি না দিলে শেষ হওয়া প্রোগ্রামগুলোর ছবি দেখাবে।",
        )}</p>
        <GalleryInput bucket="site" value={list} onChange={setList} max={1400} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 16 }}>
          <span className="muted">{L(`${list.length} photos`, `${list.length}টি ছবি`)}</span>
          <button className="btn btn-gold" disabled={busy} onClick={save}>{busy ? L("Saving…", "সেভ হচ্ছে…") : L("Save photos", "ছবি সেভ করুন")}</button>
        </div>
      </Card>
    </div>
  );
}
