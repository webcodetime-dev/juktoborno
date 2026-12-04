import { useMemo, useState } from "react";
import { must, supabase } from "@shared/supabase";
import { useAuth, useData, usePrefs, useToast } from "@shared/core";
import { Avatar, Badge, Card, Empty, Failed, Field, Loading, Sheet, Tabs } from "@shared/ui";
import { Icon } from "@shared/icons";
import { EditSheet, loadMembers, loadPrograms, statusTone, when, day, type FieldDef, type MemberLite, type Row } from "./kit";

export const ROLES: [string, string, string][] = [
  ["admin", "Admin", "অ্যাডমিন"],
  ["principal_member", "Principal member", "প্রিন্সিপাল মেম্বার"],
  ["exclusive_member", "Exclusive member", "এক্সক্লুসিভ মেম্বার"],
  ["general_member", "General member", "সাধারণ মেম্বার"],
  ["finance_secretary", "Finance secretary", "অর্থ সম্পাদক"],
  ["deputy_finance_secretary", "Deputy finance secretary", "উপ-অর্থ সম্পাদক"],
  ["writer", "Writer (programs, posts)", "লেখক (প্রোগ্রাম, পোস্ট)"],
  ["dos", "Organizing secretary (notices, meetings)", "সাংগঠনিক সম্পাদক (নোটিস, মিটিং)"],
  ["it_web_secretary", "IT & web secretary (website, points)", "আইটি ও ওয়েব সম্পাদক (ওয়েবসাইট, পয়েন্ট)"],
];
const roleLabel = (r: string, L: (a: string, b: string) => string) => { const x = ROLES.find((y) => y[0] === r); return x ? L(x[1], x[2]) : r; };

const PROFILE_FIELDS: FieldDef[] = [
  { key: "avatar_url", label: ["Profile photo", "প্রোফাইল ছবি"], type: "image", bucket: "avatars", half: true },
  { key: "landscape_image", label: ["Cover photo", "কভার ছবি"], type: "image", bucket: "avatars", half: true },
  { key: "full_name", label: ["Full name", "পুরো নাম"], bn: true, required: true },
  { key: "position", label: ["Position", "পদ"], bn: true, hint: "Shown on the website. Duties are matched to this English position." },
  { key: "bio", label: ["Bio", "পরিচিতি"], type: "textarea", bn: true },
  { key: "slug", label: ["Profile link", "প্রোফাইল লিংক"], hint: "juktoborno.org/members/this-name", half: true },
  { key: "display_order", label: ["Order on website", "ওয়েবসাইটে ক্রম"], type: "number", hint: "Lower numbers come first", half: true },
  { key: "phone", label: ["Phone", "ফোন"], half: true },
  { key: "public_email", label: ["Public email", "পাবলিক ইমেইল"], half: true },
  { key: "blood_group", label: ["Blood group", "রক্তের গ্রুপ"], type: "select", options: [["", "—"], ...["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => [b, b] as [string, string])], half: true },
  { key: "date_of_birth", label: ["Date of birth", "জন্মতারিখ"], type: "date", half: true },
  { key: "membership_date", label: ["Member since", "সদস্য হয়েছেন"], type: "date", half: true },
  { key: "address", label: ["Address", "ঠিকানা"], half: true },
  { key: "facebook_url", label: ["Facebook", "ফেসবুক"], type: "url", half: true },
  { key: "instagram_url", label: ["Instagram", "ইনস্টাগ্রাম"], type: "url", half: true },
  { key: "whatsapp_url", label: ["WhatsApp link", "হোয়াটসঅ্যাপ লিংক"], type: "url", half: true },
  { key: "profile_public", label: ["Show on the website", "ওয়েবসাইটে দেখান"], type: "bool", half: true },
  { key: "show_phone", label: ["Show phone publicly", "ফোন নাম্বার পাবলিক"], type: "bool", half: true },
];

export function Members() {
  const { L } = usePrefs();
  const toast = useToast();
  const [tab, setTab] = useState<"active" | "pending" | "imported">("active");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Row | null>(null);
  const res = useData(async () => {
    const [members, profiles] = await Promise.all([loadMembers(true), must(supabase.from("profiles").select("*"))]);
    return { members, profiles: profiles as Row[] };
  }, []);
  const list = useMemo(() => {
    const ms = res.data?.members ?? [];
    const f = ms.filter((m) => (tab === "pending" ? !m.roles.some((r) => r !== "pending") : m.roles.some((r) => r !== "pending")));
    const s = q.trim().toLowerCase();
    return s ? f.filter((m) => `${m.full_name} ${m.email} ${m.member_id ?? ""}`.toLowerCase().includes(s)) : f;
  }, [res.data, tab, q]);
  const pendingCount = (res.data?.members ?? []).filter((m) => !m.roles.some((r) => r !== "pending")).length;

  const approve = async (m: MemberLite, role: string) => {
    try {
      await must(supabase.from("user_roles").insert({ user_id: m.id, role }));
      await supabase.from("notifications").insert({ user_id: m.id, title: "Membership approved", message: "Welcome to Jukto Borno. Your account is now active.", type: "success", category: "member" });
      toast(L(`${m.full_name} approved`, `${m.full_name} অনুমোদিত`));
      res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <Tabs value={tab} onChange={setTab} items={[["active", L("Members", "সদস্য")], ["pending", L(`Waiting for approval (${pendingCount})`, `অনুমোদনের অপেক্ষায় (${pendingCount})`)], ["imported", L("Not signed up yet", "এখনো অ্যাকাউন্ট খোলেননি")]]} />
        <div className="search"><Icon name="search" /><input placeholder={L("Name, email or ID", "নাম, ইমেইল বা আইডি")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {tab === "imported" ? <Imported q={q} /> : <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !list.length ? (
          <Empty icon="user" text={tab === "pending" ? L("No one is waiting for approval.", "কেউ অনুমোদনের অপেক্ষায় নেই।") : L("No members found.", "কোনো সদস্য পাওয়া যায়নি।")} />
        ) : (
          <div className="list">
            {list.map((m) => (
              <div key={m.id} className="item">
                <Avatar name={m.full_name} src={m.avatar_url} size={42} />
                <span className="item-main">
                  <span className="item-title">{m.full_name} {m.member_id && <span className="muted small">· {m.member_id}</span>}</span>
                  <span className="item-sub">{tab === "pending" ? m.email : [m.position, ...m.roles.map((r) => roleLabel(r, L))].filter(Boolean).join(" · ")}</span>
                </span>
                {tab === "pending" ? (
                  <span className="pill-row">
                    <button className="btn btn-gold btn-sm" onClick={() => approve(m, "principal_member")}>{L("Principal", "প্রিন্সিপাল")}</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => approve(m, "general_member")}>{L("General", "সাধারণ")}</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setEdit(res.data!.profiles.find((p) => p.id === m.id) ?? null)}>{L("View", "দেখুন")}</button>
                  </span>
                ) : (
                  <button className="btn btn-ghost btn-sm" onClick={() => setEdit(res.data!.profiles.find((p) => p.id === m.id) ?? null)}><Icon name="edit" size={16} />{L("Edit", "এডিট")}</button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>}
      {edit && <MemberEditor row={edit} onClose={() => setEdit(null)} onSaved={res.reload} />}
    </div>
  );
}

function MemberEditor({ row, onClose, onSaved }: { row: Row; onClose: () => void; onSaved: () => void }) {
  const { L } = usePrefs();
  const { session } = useAuth();
  return (
    <EditSheet title={row.full_name || row.email} table="profiles" fields={PROFILE_FIELDS} row={row} deletable={false} onClose={onClose} onSaved={() => { void loadMembers(true); onSaved(); }}
      transform={async (payload) => {
        const changes: Row = {};
        for (const k of Object.keys(payload)) if (JSON.stringify(payload[k] ?? null) !== JSON.stringify(row[k] ?? null)) changes[k] = { from: row[k] ?? null, to: payload[k] };
        if (Object.keys(changes).length) await supabase.from("member_edit_logs").insert({ member_id: row.id, admin_id: session?.user.id, admin_email: session?.user.email, action: "profile_update", changes });
        if (payload.slug) payload.slug = String(payload.slug).trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || null;
        else payload.slug = null;
        return payload;
      }}>
      {() => (
        <>
          <p className="muted small">{L("Login email", "লগইন ইমেইল")}: {row.email} {row.member_id && <>· {L("Member ID", "মেম্বার আইডি")}: <strong>{row.member_id}</strong></>}</p>
          {row.member_id && <MemberEvents code={row.member_id} />}
          <RolesEditor userId={row.id} />
          <Documents userId={row.id} />
          <EditHistory userId={row.id} />
        </>
      )}
    </EditSheet>
  );
}

function RolesEditor({ userId }: { userId: string }) {
  const { L } = usePrefs();
  const toast = useToast();
  const res = useData(async () => ((await must(supabase.from("user_roles").select("role").eq("user_id", userId))) as Row[]).map((r) => r.role as string), [userId]);
  const toggle = async (role: string, on: boolean) => {
    try {
      if (on) await must(supabase.from("user_roles").insert({ user_id: userId, role }));
      else await must(supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role));
      void loadMembers(true);
      res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
  };
  return (
    <fieldset className="box">
      <legend>{L("Roles and access", "রোল ও অ্যাক্সেস")}</legend>
      <p className="field-hint">{L("Roles decide what this person can do in the apps. Principal and exclusive members get a member ID automatically.", "রোল ঠিক করে অ্যাপে কে কী করতে পারবে। প্রিন্সিপাল আর এক্সক্লুসিভ মেম্বার নিজে থেকেই মেম্বার আইডি পায়।")}</p>
      {res.loading ? <Loading /> : (
        <div className="role-grid">
          {ROLES.map(([r, en, bn]) => (
            <label key={r} className="check"><input type="checkbox" checked={res.data?.includes(r) ?? false} onChange={(e) => toggle(r, e.target.checked)} />{L(en, bn)}</label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function Documents({ userId }: { userId: string }) {
  const { L } = usePrefs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const res = useData(async () => (await must(supabase.from("member_documents").select("*").eq("user_id", userId).order("created_at", { ascending: false }))) as Row[], [userId]);
  const add = async (file: File) => {
    setBusy(true);
    try {
      const path = `${userId}/${Date.now().toString(36)}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await supabase.storage.from("member-documents").upload(path, file, { contentType: file.type });
      if (up.error) throw new Error(up.error.message);
      await must(supabase.from("member_documents").insert({ user_id: userId, name: file.name, file_path: path, mime_type: file.type, size_bytes: file.size, doc_type: "other" }));
      res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const open = async (d: Row) => {
    const { data, error } = await supabase.storage.from("member-documents").createSignedUrl(d.file_path, 120);
    if (error || !data) { toast(error?.message ?? "Error", "bad"); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  };
  const remove = async (d: Row) => {
    if (!confirm(L("Delete this document?", "ডকুমেন্টটি মুছবেন?"))) return;
    await supabase.storage.from("member-documents").remove([d.file_path]);
    await supabase.from("member_documents").delete().eq("id", d.id);
    res.reload();
  };
  return (
    <fieldset className="box">
      <legend>{L("Private documents", "ব্যক্তিগত ডকুমেন্ট")}</legend>
      <p className="field-hint">{L("NID copies, forms and similar. Only admins and this member can open them.", "এনআইডি কপি, ফর্ম ইত্যাদি। শুধু অ্যাডমিন আর এই সদস্য খুলতে পারবেন।")}</p>
      <div className="list">
        {(res.data ?? []).map((d) => (
          <div key={d.id} className="item">
            <Icon name="clip" />
            <span className="item-main"><button className="linkbtn" onClick={() => open(d)}>{d.name}</button><span className="item-sub">{day(d.created_at)} · {Math.ceil((d.size_bytes ?? 0) / 1024)} KB</span></span>
            <button className="icon-btn" onClick={() => remove(d)} aria-label={L("Delete", "মুছুন")}><Icon name="trash" size={16} /></button>
          </div>
        ))}
      </div>
      <label className="btn btn-ghost btn-sm">{busy ? L("Uploading…", "আপলোড হচ্ছে…") : L("Upload document", "ডকুমেন্ট আপলোড")}<input type="file" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void add(f); }} /></label>
    </fieldset>
  );
}

function EditHistory({ userId }: { userId: string }) {
  const { L } = usePrefs();
  const res = useData(async () => (await must(supabase.from("member_edit_logs").select("*").eq("member_id", userId).order("created_at", { ascending: false }).limit(20))) as Row[], [userId]);
  if (!res.data?.length) return null;
  return (
    <details className="box">
      <summary>{L("Edit history", "এডিটের ইতিহাস")} ({res.data.length})</summary>
      <div className="list">
        {res.data.map((l) => (
          <div key={l.id} className="item"><span className="item-main"><span className="item-title small">{Object.keys(l.changes ?? {}).join(", ") || l.action}</span><span className="item-sub">{l.admin_email} · {when(l.created_at)}</span></span></div>
        ))}
      </div>
    </details>
  );
}

/* ---------- Applications: join, volunteers, contact ---------- */

export function Applications() {
  const { L } = usePrefs();
  const [tab, setTab] = useState<"join" | "volunteer" | "contact">("join");
  return (
    <div className="stack">
      <Tabs value={tab} onChange={setTab} items={[["join", L("Join requests", "যোগদানের আবেদন")], ["volunteer", L("Volunteers", "স্বেচ্ছাসেবক")], ["contact", L("Messages", "মেসেজ")]]} />
      {tab === "join" ? <Inbox table="join_applications" statuses={["pending", "accepted", "rejected"]} noteKey="admin_note"
        title={(r) => r.name} sub={(r) => [r.phone, r.area, (r.interests ?? []).join(", ")].filter(Boolean).join(" · ")}
        body={(r) => <dl className="kv kv-left"><dt>{L("Phone", "ফোন")}</dt><dd><a href={`tel:${r.phone}`}>{r.phone}</a></dd><dt>{L("Email", "ইমেইল")}</dt><dd>{r.email || "—"}</dd><dt>{L("Area", "এলাকা")}</dt><dd>{r.area || "—"}</dd><dt>{L("Interests", "আগ্রহ")}</dt><dd>{(r.interests ?? []).join(", ") || "—"}</dd><dt>{L("Hours per week", "সাপ্তাহিক সময়")}</dt><dd>{r.hours_per_week || "—"}</dd><dt>{L("Why", "কেন")}</dt><dd>{r.why || "—"}</dd></dl>} />
        : tab === "volunteer" ? <Inbox table="volunteer_requests" select="*, programs(title)" statuses={["pending", "approved", "rejected"]} noteKey="admin_message"
          title={(r) => r.name} sub={(r) => [r.phone, r.programs?.title].filter(Boolean).join(" · ")}
          body={(r) => <dl className="kv kv-left"><dt>{L("Phone", "ফোন")}</dt><dd><a href={`tel:${r.phone}`}>{r.phone}</a></dd><dt>{L("Program", "প্রোগ্রাম")}</dt><dd>{r.programs?.title ?? "—"}</dd><dt>{L("Hours", "সময়")}</dt><dd>{r.work_hours || "—"}</dd></dl>} />
          : <Inbox table="contact_messages" statuses={["new", "read", "replied", "archived"]} noteKey="admin_reply" noteLabel={L("Reply note (for your records)", "উত্তরের নোট (রেকর্ডের জন্য)")}
            title={(r) => r.subject || r.name} sub={(r) => `${r.name} · ${r.phone || r.email || ""}`}
            body={(r) => <><dl className="kv kv-left"><dt>{L("From", "প্রেরক")}</dt><dd>{r.name}</dd><dt>{L("Phone", "ফোন")}</dt><dd>{r.phone ? <a href={`tel:${r.phone}`}>{r.phone}</a> : "—"}</dd><dt>{L("Email", "ইমেইল")}</dt><dd>{r.email ? <a href={`mailto:${r.email}?subject=Re: ${encodeURIComponent(r.subject || "")}`}>{r.email}</a> : "—"}</dd></dl><p className="quote">{r.message}</p></>} />}
    </div>
  );
}

function Inbox({ table, select = "*", statuses, noteKey, noteLabel, title, sub, body }: {
  table: string; select?: string; statuses: string[]; noteKey: string; noteLabel?: string;
  title: (r: Row) => string; sub: (r: Row) => string; body: (r: Row) => React.ReactNode;
}) {
  const { L } = usePrefs();
  const toast = useToast();
  const [filter, setFilter] = useState(statuses[0]);
  const [open, setOpen] = useState<Row | null>(null);
  const [note, setNote] = useState("");
  const res = useData(async () => (await must(supabase.from(table).select(select).order("created_at", { ascending: false }).limit(500))) as unknown as Row[], [table]);
  const rows = (res.data ?? []).filter((r) => filter === "all" || r.status === filter);
  const setStatus = async (r: Row, status: string) => {
    try { await must(supabase.from(table).update({ status, [noteKey]: note }).eq("id", r.id)); toast(L("Updated", "আপডেট হয়েছে")); setOpen(null); res.reload(); }
    catch (e) { toast((e as Error).message, "bad"); }
  };
  return (
    <>
      <div className="pill-row">
        {[...statuses, "all"].map((s) => <button key={s} className="chip" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s === "all" ? L("All", "সব") : s} {s !== "all" && `(${(res.data ?? []).filter((r) => r.status === s).length})`}</button>)}
      </div>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !rows.length ? <Empty text={L("Nothing here.", "এখানে কিছু নেই।")} /> : (
          <div className="list">
            {rows.map((r) => (
              <button key={r.id} className="item" onClick={() => { setOpen(r); setNote(r[noteKey] ?? ""); if (table === "contact_messages" && r.status === "new") void supabase.from(table).update({ status: "read" }).eq("id", r.id).then(() => res.reload()); }}>
                <span className="item-main"><span className="item-title">{title(r)}</span><span className="item-sub">{sub(r)} · {day(r.created_at)}</span></span>
                <Badge tone={statusTone(r.status)}>{r.status}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>
      {open && (
        <Sheet title={title(open)} onClose={() => setOpen(null)}>
          <div className="form">
            {body(open)}
            <Field label={noteLabel ?? L("Note to keep with this request", "এই আবেদনের সাথে নোট")}><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="sheet-actions wrap">
              {statuses.filter((s) => s !== open.status).map((s) => (
                <button key={s} className={`btn ${["approved", "accepted", "replied"].includes(s) ? "btn-gold" : s === "rejected" ? "btn-danger" : "btn-ghost"}`} onClick={() => setStatus(open, s)}>{L("Mark", "চিহ্নিত:")} {s}</button>
              ))}
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}

/* ---------- Members carried over from the old website, waiting to sign up ---------- */

const IMPORT_FIELDS: FieldDef[] = [
  { key: "avatar_url", label: ["Profile photo", "প্রোফাইল ছবি"], type: "image", bucket: "avatars", half: true },
  { key: "landscape_image", label: ["Cover photo", "কভার ছবি"], type: "image", bucket: "avatars", half: true },
  { key: "full_name", label: ["Full name", "পুরো নাম"], bn: true, required: true },
  { key: "position", label: ["Position", "পদ"], bn: true },
  { key: "bio", label: ["Bio", "পরিচিতি"], type: "textarea", bn: true },
  { key: "member_id", label: ["Member ID", "মেম্বার আইডি"], half: true },
  { key: "slug", label: ["Profile link", "প্রোফাইল লিংক"], half: true },
  { key: "phone", label: ["Phone", "ফোন"], half: true },
  { key: "display_order", label: ["Order on website", "ওয়েবসাইটে ক্রম"], type: "number", half: true },
  { key: "public_email", label: ["Public email", "পাবলিক ইমেইল"], half: true },
  { key: "blood_group", label: ["Blood group", "রক্তের গ্রুপ"], half: true },
  { key: "facebook_url", label: ["Facebook", "ফেসবুক"], type: "url", half: true },
  { key: "instagram_url", label: ["Instagram", "ইনস্টাগ্রাম"], type: "url", half: true },
  { key: "whatsapp_url", label: ["WhatsApp link", "হোয়াটসঅ্যাপ লিংক"], type: "url", half: true },
  { key: "profile_public", label: ["Show on the website", "ওয়েবসাইটে দেখান"], type: "bool", half: true },
  { key: "show_phone", label: ["Show phone publicly", "ফোন নাম্বার পাবলিক"], type: "bool", half: true },
];

function Imported({ q }: { q: string }) {
  const { L } = usePrefs();
  const [edit, setEdit] = useState<Row | null>(null);
  const res = useData(async () => (await must(supabase.from("member_imports").select("*").is("claimed_by", null).order("member_id"))) as Row[], []);
  const rows = (res.data ?? []).filter((r) => !q || `${r.data?.full_name} ${r.email} ${r.member_id}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <p className="lead">{L("Members from the old website. They already show on the website. When one signs up in the member app with the email below and confirms it, this profile, the member ID and the principal member role link to their account automatically, with no approval needed.", "পুরোনো ওয়েবসাইটের সদস্য। এরা এখনই ওয়েবসাইটে দেখা যাচ্ছেন। কেউ নিচের ইমেইল দিয়ে মেম্বার অ্যাপে অ্যাকাউন্ট খুলে ইমেইল নিশ্চিত করলে এই প্রোফাইল, মেম্বার আইডি আর প্রিন্সিপাল মেম্বার রোল নিজে থেকেই তার অ্যাকাউন্টে যুক্ত হবে, অনুমোদন লাগবে না।")}</p>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !rows.length ? <Empty icon="user" text={L("Everyone has signed up.", "সবাই অ্যাকাউন্ট খুলেছেন।")} /> : (
          <div className="list">
            {rows.map((r) => (
              <button key={r.email} className="item" onClick={() => setEdit(r)}>
                <Avatar name={r.data?.full_name ?? "?"} src={r.data?.avatar_url || null} size={42} />
                <span className="item-main"><span className="item-title">{r.data?.full_name} <span className="muted small">· {r.member_id}</span></span><span className="item-sub">{r.data?.position} · {r.email}</span></span>
                <Badge tone="warn">{L("Not signed up", "অ্যাকাউন্ট নেই")}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>
      {edit && (
        <EditSheet title={edit.data?.full_name ?? edit.email} table="member_imports" pk="email" fields={IMPORT_FIELDS}
          row={{ email: edit.email, member_id: edit.member_id, ...edit.data, bn: edit.data?.bn ?? {} }}
          onClose={() => setEdit(null)} onSaved={res.reload}
          transform={(p) => { const { member_id, ...data } = p; return { member_id: member_id || null, data: { ...edit.data, ...data } }; }}>
          {() => (
            <>
              <p className="muted small">{L("Sign-up email", "অ্যাকাউন্ট খোলার ইমেইল")}: <strong>{edit.email}</strong></p>
              {edit.member_id && <MemberEvents code={edit.member_id} />}
            </>
          )}
        </EditSheet>
      )}
    </>
  );
}

/* ---------- Events a member took part in (shown on their public profile) ---------- */

const EVENT_FIELDS: FieldDef[] = [
  { key: "program_id", label: ["Program (if it is on the website)", "প্রোগ্রাম (ওয়েবসাইটে থাকলে)"], type: "program", half: true },
  { key: "event_date", label: ["Date", "তারিখ"], type: "date", half: true },
  { key: "title", label: ["Event name (if not a program above)", "আয়োজনের নাম (উপরের প্রোগ্রাম না হলে)"], bn: true },
  { key: "note", label: ["What they did there (optional)", "সেখানে কী করেছেন (ইচ্ছা হলে)"], type: "textarea", bn: true },
  { key: "photos", label: ["Their photos from this event", "এই আয়োজনে তার ছবি"], type: "gallery", bucket: "programs" },
  { key: "position", label: ["Order", "ক্রম"], type: "number", half: true },
];

function MemberEvents({ code }: { code: string }) {
  const { L } = usePrefs();
  const [edit, setEdit] = useState<Row | null | undefined>(undefined);
  const res = useData(async () => {
    const [rows, programs] = await Promise.all([
      must(supabase.from("member_events").select("*").eq("member_code", code).order("event_date", { ascending: false, nullsFirst: false }).order("position")),
      loadPrograms(),
    ]);
    return { rows: rows as Row[], programs };
  }, [code]);
  const nameOf = (r: Row) => r.title || res.data?.programs.find((p) => p.id === r.program_id)?.title || L("Event", "আয়োজন");
  return (
    <section className="me-events">
      <h3 className="h-sub">{L("Events with us (shown on their profile)", "যেসব আয়োজনে ছিলেন (প্রোফাইলে দেখায়)")}</h3>
      {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : (
        <>
          {res.data!.rows.length ? (
            <div className="list">
              {res.data!.rows.map((r) => (
                <button key={r.id} type="button" className="item" onClick={() => setEdit(r)}>
                  {Array.isArray(r.photos) && r.photos[0] ? <img className="me-thumb" src={r.photos[0]} alt="" /> : <span className="me-thumb" />}
                  <span className="item-main"><span className="item-title">{nameOf(r)}</span><span className="item-sub">{r.event_date ? day(r.event_date) : ""}{Array.isArray(r.photos) && r.photos.length ? ` · ${r.photos.length} ${L("photos", "ছবি")}` : ""}</span></span>
                </button>
              ))}
            </div>
          ) : <p className="muted small">{L("No events added yet.", "এখনো কোনো আয়োজন যোগ করা হয়নি।")}</p>}
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit(null)}><Icon name="plus" size={16} />{L("Add event", "আয়োজন যোগ করুন")}</button>
        </>
      )}
      {edit !== undefined && (
        <EditSheet title={edit ? nameOf(edit) : L("Add event", "আয়োজন যোগ করুন")} table="member_events" fields={EVENT_FIELDS} row={edit}
          defaults={{ member_code: code, photos: [], position: 0 }}
          transform={async (p) => {
            const out: Row = { ...p, member_code: code };
            if (!out.title && !out.program_id) throw new Error(L("Choose a program or write the event name.", "একটা প্রোগ্রাম বাছুন বা আয়োজনের নাম লিখুন।"));
            if (out.program_id && !out.event_date) {
              const prog = (await must(supabase.from("programs").select("program_date").eq("id", out.program_id))) as Row[];
              out.event_date = prog[0]?.program_date ?? null;
            }
            return out;
          }}
          onClose={() => setEdit(undefined)} onSaved={res.reload} />
      )}
    </section>
  );
}
