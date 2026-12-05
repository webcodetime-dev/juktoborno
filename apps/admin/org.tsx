import { useMemo, useState } from "react";
import { must, supabase } from "@shared/supabase";
import { useAuth, useData, usePrefs, useToast } from "@shared/core";
import { Avatar, Badge, Card, Empty, Failed, Field, Loading, Sheet, Tabs } from "@shared/ui";
import { Icon } from "@shared/icons";
import { Crud, FormFields, MemberSelect, PersonLine, day, fromLocalInput, isActive, loadMembers, statusTone, toLocalInput, when, type MemberLite, type Row } from "./kit";

const APP = "https://app.juktoborno.org";

/* ---------- Notices ---------- */

export function NoticesAdmin() {
  const { L } = usePrefs();
  const { session } = useAuth();
  return (
    <Crud table="notices" order={["created_at", false]} noun="notice" nounBn="নোটিস" searchKeys={["title", "body"]}
      defaults={{ priority: "normal", pinned: false, publish_at: new Date().toISOString() }}
      fields={[
        { key: "title", label: ["Title", "শিরোনাম"], required: true },
        { key: "body", label: ["Notice", "নোটিস"], type: "textarea" },
        { key: "priority", label: ["Priority", "গুরুত্ব"], type: "select", options: [["low", "Low"], ["normal", "Normal"], ["high", "High"], ["urgent", "Urgent"]], half: true },
        { key: "pinned", label: ["Pin to the top", "উপরে পিন করুন"], type: "bool", half: true },
        { key: "publish_at", label: ["Show from", "কখন থেকে দেখাবে"], type: "datetime", half: true },
        { key: "expires_at", label: ["Hide after", "কখন লুকাবে"], type: "datetime", half: true },
        { key: "image_url", label: ["Image", "ছবি"], type: "image", bucket: "sections" },
      ]}
      transform={(p, isNew) => (isNew ? { ...p, created_by: session?.user.id } : p)}
      itemTitle={(r) => r.title} itemSub={(r) => when(r.publish_at ?? r.created_at)}
      itemSide={(r) => <span className="pill-row">{r.pinned && <Badge tone="gold">{L("Pinned", "পিন")}</Badge>}{["high", "urgent"].includes(r.priority) && <Badge tone="bad">{r.priority}</Badge>}</span>} />
  );
}

/* ---------- Meetings + attendance ---------- */

export function MeetingsAdmin() {
  const { L } = usePrefs();
  return (
    <Crud table="meetings" order={["starts_at", false]} noun="meeting" nounBn="মিটিং" searchKeys={["title", "location"]}
      fields={[
        { key: "title", label: ["Title", "শিরোনাম"], required: true },
        { key: "starts_at", label: ["Starts", "শুরু"], type: "datetime", required: true, half: true },
        { key: "location", label: ["Place or link", "স্থান বা লিংক"], half: true },
        { key: "description", label: ["Agenda", "আলোচ্যসূচি"], type: "textarea" },
        { key: "image_url", label: ["Image", "ছবি"], type: "image", bucket: "sections" },
      ]}
      itemTitle={(r) => r.title} itemSub={(r) => `${when(r.starts_at)} · ${r.location || ""}`}
      itemSide={(r) => new Date(r.starts_at) > new Date() ? <Badge tone="gold">{L("Upcoming", "আসন্ন")}</Badge> : null}
      extra={(r) => <Attendance meetingId={r.id} />} />
  );
}

const ATT: [string, string, string][] = [["present", "Present", "উপস্থিত"], ["late", "Late", "দেরি"], ["excused", "Excused", "ছুটি"], ["absent", "Absent", "অনুপস্থিত"]];

function Attendance({ meetingId }: { meetingId: string }) {
  const { L } = usePrefs();
  const toast = useToast();
  const res = useData(async () => {
    const [members, att, ops] = await Promise.all([
      loadMembers(),
      must(supabase.from("meeting_attendance").select("*").eq("meeting_id", meetingId)),
      must(supabase.from("meeting_opinions").select("*").eq("meeting_id", meetingId).order("created_at")),
    ]);
    return { members: members.filter((m) => m.roles.includes("principal_member")), att: att as Row[], ops: ops as Row[] };
  }, [meetingId]);
  const mark = async (memberId: string, status: string) => {
    try {
      const ex = res.data!.att.find((a) => a.member_id === memberId);
      if (ex) await must(supabase.from("meeting_attendance").update({ status }).eq("id", ex.id));
      else await must(supabase.from("meeting_attendance").insert({ meeting_id: meetingId, member_id: memberId, status }));
      res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
  };
  if (!res.data) return <Loading />;
  const count = (s: string) => res.data!.att.filter((a) => a.status === s).length;
  return (
    <>
      <fieldset className="box">
        <legend>{L("Attendance", "উপস্থিতি")} · {ATT.map(([s, e, b]) => `${L(e, b)} ${count(s)}`).join(" · ")}</legend>
        <div className="list">
          {res.data.members.map((m) => {
            const cur = res.data!.att.find((a) => a.member_id === m.id)?.status;
            return (
              <div key={m.id} className="item">
                <PersonLine m={m} sub={m.position} />
                <div className="seg" role="group" aria-label={m.full_name}>
                  {ATT.map(([s, e, b]) => <button type="button" key={s} aria-pressed={cur === s} className={`seg-${s}`} onClick={() => mark(m.id, s)}>{L(e, b)}</button>)}
                </div>
              </div>
            );
          })}
          {!res.data.members.length && <p className="muted small">{L("No principal members yet.", "এখনো কোনো প্রিন্সিপাল মেম্বার নেই।")}</p>}
        </div>
      </fieldset>
      {res.data.ops.length > 0 && (
        <fieldset className="box">
          <legend>{L("Members' opinions", "সদস্যদের মতামত")}</legend>
          {res.data.ops.map((o) => <p key={o.id} className="quote"><strong>{res.data!.members.find((m) => m.id === o.member_id)?.full_name ?? "—"}:</strong> {o.opinion}</p>)}
        </fieldset>
      )}
    </>
  );
}

/* ---------- Tasks: assign and review ---------- */

type TFilter = "review" | "open" | "done" | "overdue" | "all";

export function TasksAdmin() {
  const { L } = usePrefs();
  const [filter, setFilter] = useState<TFilter>("review");
  const [open, setOpen] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const res = useData(async () => {
    const [t, members] = await Promise.all([must(supabase.from("tasks").select("*, programs(title)").order("created_at", { ascending: false }).limit(1000)), loadMembers()]);
    return { tasks: t as Row[], members };
  }, []);
  const groups: Record<TFilter, string[]> = { review: ["submitted"], open: ["todo", "in_progress", "rejected"], done: ["approved"], overdue: ["overdue"], all: [] };
  const rows = (res.data?.tasks ?? []).filter((t) => filter === "all" || groups[filter].includes(t.status));
  const n = (f: TFilter) => (res.data?.tasks ?? []).filter((t) => groups[f].includes(t.status)).length;
  return (
    <div className="stack">
      <div className="toolbar">
        <div className="pill-row">
          {([["review", L("To review", "রিভিউ করতে হবে")], ["open", L("In progress", "চলমান")], ["overdue", L("Overdue", "সময় পার")], ["done", L("Approved", "অনুমোদিত")], ["all", L("All", "সব")]] as [TFilter, string][]).map(([k, l]) => (
            <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}{k !== "all" && ` (${n(k)})`}</button>
          ))}
        </div>
        <button className="btn btn-gold" onClick={() => setCreating(true)}><Icon name="plus" size={18} />{L("Assign a task", "টাস্ক দিন")}</button>
      </div>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !rows.length ? <Empty icon="tasks" text={filter === "review" ? L("No tasks waiting for review.", "রিভিউয়ের অপেক্ষায় কোনো টাস্ক নেই।") : L("No tasks here.", "এখানে কোনো টাস্ক নেই।")} /> : (
          <div className="list">
            {rows.map((t) => (
              <button key={t.id} className="item" onClick={() => setOpen(t)}>
                <PersonLine m={res.data!.members.find((m) => m.id === t.assigned_to)} sub={<>{t.title}{t.due_at && <> · {L("due", "শেষ")} {when(t.due_at)}</>}</>} />
                <Badge tone="gold">+{t.points}</Badge>
                <Badge tone={statusTone(t.status)}>{t.status.replace("_", " ")}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>
      {creating && <NewTask onClose={() => setCreating(false)} onSaved={res.reload} />}
      {open && res.data && <TaskReview task={open} members={res.data.members} onClose={() => setOpen(null)} onSaved={res.reload} />}
    </div>
  );
}

function NewTask({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { L } = usePrefs();
  const toast = useToast();
  const { session } = useAuth();
  const members = useData(() => loadMembers(), []);
  const defs = useData(async () => ((await must(supabase.from("app_settings").select("value").eq("key", "task_defaults").maybeSingle())) as Row | null)?.value ?? {}, []);
  const [v, setV] = useState<Row>({ title: "", description: "", program_id: null, due_at: new Date(Date.now() + 3 * 864e5).toISOString() });
  const [who, setWho] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const active = (members.data ?? []).filter(isActive);
  const points = v.points ?? defs.data?.points ?? 10, late = v.late_points ?? defs.data?.late_points ?? -5;
  const save = async () => {
    if (!v.title.trim() || !who.length) { toast(L("Add a title and choose at least one member.", "শিরোনাম দিন আর অন্তত একজন সদস্য বাছুন।"), "bad"); return; }
    setBusy(true);
    try {
      await must(supabase.from("tasks").insert(who.map((id) => ({ title: v.title.trim(), description: v.description, program_id: v.program_id, due_at: v.due_at, points, late_points: -Math.abs(late), assigned_to: id, assigned_by: session?.user.id, status: "todo" }))));
      toast(L(`Task sent to ${who.length} member(s)`, `${who.length} জনকে টাস্ক পাঠানো হয়েছে`));
      onSaved(); onClose();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  return (
    <Sheet title={L("Assign a task", "টাস্ক দিন")} onClose={onClose} wide>
      <div className="form">
        <FormFields value={{ ...v, points, late_points: late }} set={(p) => setV((x) => ({ ...x, ...p }))} fields={[
          { key: "title", label: ["Task", "টাস্ক"], required: true },
          { key: "description", label: ["Details", "বিস্তারিত"], type: "textarea" },
          { key: "due_at", label: ["Deadline", "শেষ সময়"], type: "datetime", half: true },
          { key: "program_id", label: ["Program", "প্রোগ্রাম"], type: "program", half: true },
          { key: "points", label: ["Points when approved", "অনুমোদনে পয়েন্ট"], type: "number", half: true },
          { key: "late_points", label: ["Points lost if late", "দেরিতে পয়েন্ট কাটবে"], type: "number", half: true },
        ]} />
        <fieldset className="box">
          <legend>{L("Assign to", "যাকে দেবেন")} ({who.length})</legend>
          <div className="pill-row">
            <button type="button" className="chip" onClick={() => setWho(active.filter((m) => m.roles.includes("principal_member")).map((m) => m.id))}>{L("All principal members", "সব প্রিন্সিপাল মেম্বার")}</button>
            <button type="button" className="chip" onClick={() => setWho([])}>{L("Clear", "মুছুন")}</button>
          </div>
          <div className="pick-grid">
            {active.map((m) => (
              <label key={m.id} className="pick">
                <input type="checkbox" checked={who.includes(m.id)} onChange={(e) => setWho((w) => (e.target.checked ? [...w, m.id] : w.filter((x) => x !== m.id)))} />
                <Avatar name={m.full_name} src={m.avatar_url} size={28} /><span>{m.full_name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="field-hint">{L("Missing the deadline marks the task overdue at midnight and takes the points away automatically.", "সময় পার হলে রাত ১২টায় টাস্কটি ওভারডিউ হবে আর পয়েন্ট নিজে থেকেই কেটে যাবে।")}</p>
        <div className="sheet-actions"><span style={{ flex: 1 }} /><button className="btn btn-ghost" onClick={onClose}>{L("Cancel", "বাতিল")}</button><button className="btn btn-gold" onClick={save} disabled={busy}>{busy ? L("Sending…", "পাঠানো হচ্ছে…") : L("Send task", "টাস্ক পাঠান")}</button></div>
      </div>
    </Sheet>
  );
}

function TaskReview({ task, members, onClose, onSaved }: { task: Row; members: MemberLite[]; onClose: () => void; onSaved: () => void }) {
  const { L } = usePrefs();
  const toast = useToast();
  const [note, setNote] = useState(task.review_note ?? "");
  const [due, setDue] = useState(toLocalInput(task.due_at));
  const subs = useData(async () => (await must(supabase.from("task_submissions").select("*").eq("task_id", task.id).order("created_at", { ascending: false }))) as Row[], [task.id]);
  const m = members.find((x) => x.id === task.assigned_to);
  const update = async (patch: Row, msg: string) => {
    try { await must(supabase.from("tasks").update(patch).eq("id", task.id)); toast(msg); onSaved(); onClose(); }
    catch (e) { toast((e as Error).message, "bad"); }
  };
  const remove = async () => {
    if (!confirm(L("Delete this task?", "টাস্কটি মুছবেন?"))) return;
    try { await must(supabase.from("tasks").delete().eq("id", task.id)); onSaved(); onClose(); } catch (e) { toast((e as Error).message, "bad"); }
  };
  return (
    <Sheet title={task.title} onClose={onClose}>
      <div className="form">
        <div className="item"><PersonLine m={m} sub={m?.position} side={<Badge tone={statusTone(task.status)}>{task.status.replace("_", " ")}</Badge>} /></div>
        {task.description && <p className="quote">{task.description}</p>}
        <dl className="kv kv-left">
          <dt>{L("Points", "পয়েন্ট")}</dt><dd>+{task.points} / {task.late_points}</dd>
          {task.programs?.title && <><dt>{L("Program", "প্রোগ্রাম")}</dt><dd>{task.programs.title}</dd></>}
          <dt>{L("Assigned", "দেওয়া হয়েছে")}</dt><dd>{when(task.created_at)}</dd>
        </dl>
        <fieldset className="box">
          <legend>{L("Submitted work", "জমা দেওয়া কাজ")}</legend>
          {subs.loading ? <Loading /> : !subs.data?.length ? <p className="muted small">{L("Nothing submitted yet.", "এখনো কিছু জমা দেওয়া হয়নি।")}</p> : subs.data.map((s) => (
            <div key={s.id} className="sub">
              <span className="muted small">{when(s.created_at)}</span>
              {s.note && <p>{s.note.split(/(\s+)/).map((w: string, i: number) => /^https?:\/\//.test(w) ? <a key={i} href={w} target="_blank" rel="noopener">{w}</a> : w)}</p>}
            </div>
          ))}
        </fieldset>
        <Field label={L("Feedback to the member", "সদস্যকে মতামত")}><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label={L("Deadline", "শেষ সময়")}><input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <div className="sheet-actions wrap">
          <button className="btn btn-danger" onClick={remove}><Icon name="trash" size={16} /></button>
          <span style={{ flex: 1 }} />
          {due !== toLocalInput(task.due_at) && <button className="btn btn-ghost" onClick={() => update({ due_at: fromLocalInput(due), ...(task.status === "overdue" ? { status: "todo", penalized: false } : {}) }, L("Deadline changed", "সময় বদলানো হয়েছে"))}>{L("Save deadline", "সময় সেভ")}</button>}
          {task.status !== "rejected" && task.status !== "approved" && <button className="btn btn-ghost" onClick={() => update({ status: "rejected", review_note: note }, L("Sent back for changes", "সংশোধনের জন্য ফেরত"))}>{L("Send back", "ফেরত পাঠান")}</button>}
          {task.status !== "approved" && <button className="btn btn-gold" onClick={() => update({ status: "approved", review_note: note }, L(`Approved · +${task.points} points`, `অনুমোদিত · +${task.points} পয়েন্ট`))}><Icon name="check" size={18} />{L("Approve", "অনুমোদন")}</button>}
        </div>
      </div>
    </Sheet>
  );
}

/* ---------- Points ---------- */

const ALL_PRINCIPAL = "All principal members";

/** The duties a member sees in the member app: written for their member ID, for their position, and for everyone. */
async function dutiesFor(memberId: string | null, position: string): Promise<Row[]> {
  const ors = [`and(member_code.is.null,holder_name.is.null,position.in.(${JSON.stringify(position || "-")},${JSON.stringify(ALL_PRINCIPAL)}))`];
  if (memberId) ors.unshift(`member_code.eq.${JSON.stringify(memberId)}`);
  const rows = (await must(supabase.from("principal_duties").select("id,title,bn,position,penalty_points,group_order,member_code").is("member_id", null).or(ors.join(",")).order("group_order"))) as Row[];
  return [...rows.filter((d) => d.position !== ALL_PRINCIPAL), ...rows.filter((d) => d.position === ALL_PRINCIPAL)];
}

export function PointsAdmin() {
  const { L, lang } = usePrefs();
  const toast = useToast();
  const { session } = useAuth();
  const [tab, setTab] = useState<"board" | "log">("board");
  const [member, setMember] = useState<string | null>(null);
  const [duty, setDuty] = useState<string | null>(null); // a duty id, "other", or null
  const [pts, setPts] = useState(""); const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const res = useData(async () => {
    const [board, log, members] = await Promise.all([
      supabase.rpc("get_principal_leaderboard", { _since: null }).then((r) => { if (r.error) throw new Error(r.error.message); return r.data as Row[]; }),
      must(supabase.from("rating_events").select("*").order("occurred_at", { ascending: false }).limit(300)),
      loadMembers(),
    ]);
    return { board, log: log as Row[], members };
  }, []);
  const who = res.data?.members.find((m) => m.id === member);
  const duties = useData(async () => (who ? dutiesFor(who.member_id, who.position) : []), [who?.id]);
  const picked = duties.data?.find((d) => d.id === duty);
  const titleOf = (d: Row) => (lang === "bn" ? d.bn?.title || d.title : d.title || d.bn?.title) as string;
  const pickMember = (id: string | null) => { setMember(id); setDuty(null); setPts(""); setReason(""); };
  const pickDuty = (id: string) => {
    setDuty(id);
    const d = duties.data?.find((x) => x.id === id);
    setPts(d && d.penalty_points ? String(Math.abs(d.penalty_points)) : "");
  };
  const add = async () => {
    const n = Number(pts);
    if (!member || !duty) { toast(L("Choose a member and a duty (or Other).", "সদস্য আর দায়িত্ব (বা অন্যান্য) বেছে নিন।"), "bad"); return; }
    if (!n) { toast(L("Enter the points, e.g. 5 or -3.", "পয়েন্ট লিখুন, যেমন ৫ বা -৩।"), "bad"); return; }
    if (duty === "other" && !reason.trim()) { toast(L("Write what the points are for.", "কিসের জন্য পয়েন্ট, সেটা লিখুন।"), "bad"); return; }
    const title = picked ? (picked.bn?.title || picked.title) : "";
    setBusy(true);
    try {
      await must(supabase.from("rating_events").insert({
        member_id: member, points: n, created_by: session?.user.id,
        action_type: duty === "other" ? "manual" : "duty",
        reason: duty === "other" ? reason.trim() : `${n > 0 ? L("Did", "করেছেন") : L("Missed", "করেননি")}: ${title}`,
        admin_note: duty === "other" ? "" : reason.trim(),
      }));
      setDuty(null); setPts(""); setReason("");
      toast(L("Points saved", "পয়েন্ট সেভ হয়েছে")); res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const base = picked ? Math.abs(picked.penalty_points || 0) : 0;
  return (
    <div className="stack">
      <Card title={L("Give or take points", "পয়েন্ট দিন বা কাটুন")}>
        <div className="inline-add">
          <MemberSelect value={member} onChange={pickMember} />
          {member && (
            <div className="duty-pick">
              <span className="duty-pick-label">{L("For which duty?", "কোন দায়িত্বের জন্য?")}</span>
              {duties.loading ? <Loading /> : (
                <div className="duty-options" role="radiogroup">
                  {(duties.data ?? []).map((d) => (
                    <label key={d.id} className={`duty-opt${duty === d.id ? " on" : ""}`}>
                      <input type="radio" name="duty" checked={duty === d.id} onChange={() => pickDuty(d.id)} />
                      <span className="duty-opt-text">{titleOf(d)}{d.position === ALL_PRINCIPAL && <small> · {L("everyone", "সবার")}</small>}</span>
                      {d.penalty_points ? <Badge tone="gold">±{Math.abs(d.penalty_points)}</Badge> : null}
                    </label>
                  ))}
                  {!duties.data?.length && <p className="muted small">{L("This member has no duties yet.", "এই সদস্যের এখনো কোনো দায়িত্ব নেই।")}</p>}
                  <label className={`duty-opt other${duty === "other" ? " on" : ""}`}>
                    <input type="radio" name="duty" checked={duty === "other"} onChange={() => { setDuty("other"); setPts(""); }} />
                    <span className="duty-opt-text">{L("Other (something outside the duties)", "অন্যান্য (দায়িত্বের বাইরের কোনো কাজ)")}</span>
                  </label>
                </div>
              )}
            </div>
          )}
          {duty && duty !== "other" && (
            <div className="seg-row">
              <button type="button" className={`btn ${Number(pts) > 0 ? "btn-gold" : "btn-ghost"}`} onClick={() => setPts(String(base || 1))}>{L("Did it", "করেছেন")} +{base || 1}</button>
              <button type="button" className={`btn ${Number(pts) < 0 ? "btn-danger on" : "btn-ghost"}`} onClick={() => setPts(String(-(base || 1)))}>{L("Missed it", "করেননি")} −{base || 1}</button>
            </div>
          )}
          {duty && (
            <>
              <input type="number" placeholder={L("Points, e.g. 5 or -3", "পয়েন্ট, যেমন ৫ বা -৩")} value={pts} onChange={(e) => setPts(e.target.value)} />
              <input placeholder={duty === "other" ? L("What is it for? (required)", "কিসের জন্য? (অবশ্যই লিখুন)") : L("Note (optional)", "নোট (ইচ্ছা হলে)")} value={reason} onChange={(e) => setReason(e.target.value)} />
              <button className="btn btn-gold" onClick={add} disabled={busy}>{busy ? L("Saving…", "সেভ হচ্ছে…") : L("Save", "সেভ")}</button>
            </>
          )}
        </div>
      </Card>
      <Tabs value={tab} onChange={setTab} items={[["board", L("Leaderboard", "লিডারবোর্ড")], ["log", L("History", "ইতিহাস")]]} />
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : tab === "board" ? (
          !res.data!.board.length ? <Empty icon="trophy" text={L("No points yet.", "এখনো পয়েন্ট নেই।")} /> :
            <div className="list">{res.data!.board.map((b, i) => (
              <div key={b.member_id} className="item"><span className="rank">{i + 1}</span><PersonLine m={res.data!.members.find((m) => m.id === b.member_id)} sub={res.data!.members.find((m) => m.id === b.member_id)?.position} /><strong className="money">{b.total_points}</strong></div>
            ))}</div>
        ) : (
          <div className="list">{res.data!.log.map((e) => (
            <div key={e.id} className="item">
              <PersonLine m={res.data!.members.find((m) => m.id === e.member_id)} sub={`${e.reason || e.action_type}${e.admin_note ? ` (${e.admin_note})` : ""} · ${day(e.occurred_at)}`} />
              <Badge tone={e.points >= 0 ? "good" : "bad"}>{e.points > 0 ? "+" : ""}{e.points}</Badge>
              <button className="icon-btn" aria-label={L("Delete", "মুছুন")} onClick={async () => { if (confirm(L("Remove this entry?", "এন্ট্রিটি সরাবেন?"))) { await supabase.from("rating_events").delete().eq("id", e.id); res.reload(); } }}><Icon name="trash" size={16} /></button>
            </div>
          ))}</div>
        )}
      </Card>
    </div>
  );
}

/* ---------- Chat groups ---------- */

export function Groups() {
  const { L } = usePrefs();
  const [open, setOpen] = useState<Row | null | undefined>(undefined);
  const res = useData(async () => {
    const [g, cm] = await Promise.all([
      must(supabase.from("conversations").select("*").eq("type", "group").order("created_at", { ascending: false })),
      must(supabase.from("conversation_members").select("conversation_id,user_id,role")),
    ]);
    return { groups: g as Row[], cm: cm as Row[] };
  }, []);
  return (
    <div className="stack">
      <div className="toolbar">
        <p className="lead">{L("Private groups: only the people you add can see and read them.", "প্রাইভেট গ্রুপ: শুধু যাদের যোগ করবেন তারাই দেখতে আর পড়তে পারবেন।")}</p>
        <button className="btn btn-gold" onClick={() => setOpen(null)}><Icon name="plus" size={18} />{L("New group", "নতুন গ্রুপ")}</button>
      </div>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !res.data?.groups.length ? <Empty icon="group" text={L("No groups yet. Create one for a team or program.", "এখনো কোনো গ্রুপ নেই। কোনো টিম বা প্রোগ্রামের জন্য একটা তৈরি করুন।")} /> : (
          <div className="list">
            {res.data.groups.map((g) => (
              <button key={g.id} className="item" onClick={() => setOpen(g)}>
                <Avatar name={g.title} src={g.avatar_url} size={42} />
                <span className="item-main"><span className="item-title">{g.title}</span><span className="item-sub">{res.data!.cm.filter((x) => x.conversation_id === g.id).length} {L("members", "সদস্য")}{g.only_admins_post && ` · ${L("announcements only", "শুধু ঘোষণা")}`}{g.auto_join && ` · ${L("everyone joins", "সবাই যোগ হন")}`}</span></span>
                <Icon name="edit" size={18} />
              </button>
            ))}
          </div>
        )}
      </Card>
      <DirectMessages />
      {open !== undefined && <GroupEditor group={open} current={open ? res.data!.cm.filter((x) => x.conversation_id === open.id) : []} onClose={() => setOpen(undefined)} onSaved={res.reload} />}
    </div>
  );
}

/* Who may message other members one to one. Admins always can. */
function DirectMessages() {
  const { L } = usePrefs();
  const toast = useToast();
  const res = useData(async () => {
    const [set, members] = await Promise.all([
      must(supabase.from("app_settings").select("value").eq("key", "direct_messages")),
      loadMembers(true),
    ]);
    const v = (set as Row[])[0]?.value ?? {};
    return { mode: (v.mode ?? "selected") as "off" | "selected" | "all", users: (v.users ?? []) as string[], members: members.filter(isActive) };
  }, []);
  const [mode, setMode] = useState<"off" | "selected" | "all" | null>(null);
  const [users, setUsers] = useState<string[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  if (res.loading) return <Card title={L("Direct messages", "সরাসরি মেসেজ")}><Loading /></Card>;
  if (res.error || !res.data) return <Card title={L("Direct messages", "সরাসরি মেসেজ")}><Failed onRetry={res.reload} /></Card>;
  const m = mode ?? res.data.mode;
  const u = users ?? res.data.users;
  const dirty = m !== res.data.mode || JSON.stringify([...u].sort()) !== JSON.stringify([...res.data.users].sort());
  const isAdmin = (x: MemberLite) => x.roles.includes("admin");
  const list = res.data.members.filter((x) => !q || `${x.full_name} ${x.position} ${x.member_id ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setUsers(u.includes(id) ? u.filter((x) => x !== id) : [...u, id]);
  const save = async () => {
    setBusy(true);
    try {
      await must(supabase.from("app_settings").upsert({ key: "direct_messages", value: { mode: m, users: u }, updated_at: new Date().toISOString() }));
      toast(L("Saved", "সেভ হয়েছে"));
      setMode(null); setUsers(null); res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const allowed = m === "all" ? res.data.members.length : m === "off" ? 0 : res.data.members.filter((x) => isAdmin(x) || u.includes(x.id)).length;
  return (
    <Card title={L("Direct messages between members", "মেম্বারদের নিজেদের মধ্যে সরাসরি মেসেজ")}>
      <div className="stack">
        <p className="muted small">{L("Members with access see a New chat button in the app and can message any member one to one. The other person can reply. Admins can always message anyone.", "যাদের অনুমতি আছে তারা অ্যাপে \"নতুন চ্যাট\" বাটন পাবেন, আর যেকোনো মেম্বারকে আলাদা করে মেসেজ করতে পারবেন। যাকে মেসেজ করা হবে তিনি উত্তর দিতে পারবেন। অ্যাডমিনরা সবসময় সবাইকে মেসেজ করতে পারেন।")}</p>
        <div className="pill-row">
          {([["off", L("Off", "বন্ধ")], ["selected", L("Only members I choose", "শুধু যাদের বেছে দেব")], ["all", L("Everyone", "সবার জন্য চালু")]] as const).map(([k, t]) => (
            <button key={k} type="button" className="chip" aria-pressed={m === k} onClick={() => setMode(k)}>{t}</button>
          ))}
        </div>
        <p className="small">{L(`${allowed} of ${res.data.members.length} members can start direct chats.`, `${res.data.members.length} জনের মধ্যে ${allowed} জন সরাসরি মেসেজ শুরু করতে পারবেন।`)}</p>
        {m === "selected" && (
          <>
            <div className="toolbar">
              <input placeholder={L("Search members", "সদস্য খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setUsers(res.data!.members.filter((x) => !isAdmin(x)).map((x) => x.id))}>{L("Select all", "সবাইকে বাছুন")}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setUsers([])}>{L("Clear", "সব বাদ দিন")}</button>
            </div>
            <div className="list dm-list">
              {list.map((x) => (
                <label key={x.id} className="item dm-item">
                  <Avatar name={x.full_name} src={x.avatar_url} size={38} />
                  <span className="item-main"><span className="item-title">{x.full_name || x.member_id}</span><span className="item-sub">{x.position || x.member_id}</span></span>
                  {isAdmin(x)
                    ? <Badge tone="gold">{L("Admin · always", "অ্যাডমিন · সবসময়")}</Badge>
                    : <input type="checkbox" checked={u.includes(x.id)} onChange={() => toggle(x.id)} aria-label={x.full_name} />}
                </label>
              ))}
            </div>
          </>
        )}
        {dirty && <button className="btn btn-gold" disabled={busy} onClick={save}>{busy ? L("Saving…", "সেভ হচ্ছে…") : L("Save", "সেভ করুন")}</button>}
      </div>
    </Card>
  );
}

function GroupEditor({ group, current, onClose, onSaved }: { group: Row | null; current: Row[]; onClose: () => void; onSaved: () => void }) {
  const { L } = usePrefs();
  const toast = useToast();
  const { session } = useAuth();
  const members = useData(() => loadMembers(), []);
  const [v, setV] = useState<Row>({ title: group?.title ?? "", description: group?.description ?? "", only_admins_post: group?.only_admins_post ?? false, avatar_url: group?.avatar_url ?? null, auto_join: group?.auto_join ?? false });
  const [sel, setSel] = useState<string[]>(() => current.map((c) => c.user_id));
  const [admins, setAdmins] = useState<string[]>(() => current.filter((c) => c.role === "admin").map((c) => c.user_id));
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const me = session!.user.id;
  const active = useMemo(() => (members.data ?? []).filter(isActive).filter((m) => !q || m.full_name.toLowerCase().includes(q.toLowerCase())), [members.data, q]);

  const save = async () => {
    if (!v.title.trim()) { toast(L("Give the group a name.", "গ্রুপের নাম দিন।"), "bad"); return; }
    setBusy(true);
    try {
      const id = group?.id ?? crypto.randomUUID();
      const want = Array.from(new Set(group ? sel : [...sel, me]));
      const wantAdmins = Array.from(new Set(group ? admins : [...admins, me]));
      if (group) await must(supabase.from("conversations").update({ title: v.title.trim(), description: v.description, only_admins_post: v.only_admins_post, avatar_url: v.avatar_url, auto_join: v.auto_join }).eq("id", id));
      else await must(supabase.from("conversations").insert({ id, type: "group", title: v.title.trim(), description: v.description, only_admins_post: v.only_admins_post, avatar_url: v.avatar_url, auto_join: v.auto_join, created_by: me }));
      const had = current.map((c) => c.user_id);
      const removed = had.filter((u) => !want.includes(u));
      if (removed.length) await must(supabase.from("conversation_members").delete().eq("conversation_id", id).in("user_id", removed));
      if (want.length) await must(supabase.from("conversation_members").upsert(want.map((u) => ({ conversation_id: id, user_id: u, role: wantAdmins.includes(u) ? "admin" : "member" })), { onConflict: "conversation_id,user_id" }));
      toast(L("Group saved", "গ্রুপ সেভ হয়েছে"));
      onSaved(); onClose();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const remove = async () => {
    if (!group || !confirm(L("Delete this group and all its messages?", "গ্রুপ আর এর সব মেসেজ মুছবেন?"))) return;
    try { await must(supabase.from("conversations").delete().eq("id", group.id)); onSaved(); onClose(); } catch (e) { toast((e as Error).message, "bad"); }
  };
  return (
    <Sheet title={group ? group.title : L("New group", "নতুন গ্রুপ")} onClose={onClose} wide>
      <div className="form">
        <FormFields value={v} set={(p) => setV((x) => ({ ...x, ...p }))} fields={[
          { key: "title", label: ["Group name", "গ্রুপের নাম"], required: true, half: true },
          { key: "avatar_url", label: ["Group photo", "গ্রুপের ছবি"], type: "image", bucket: "site", half: true },
          { key: "description", label: ["About this group", "গ্রুপ সম্পর্কে"], type: "textarea" },
          { key: "only_admins_post", label: ["Only group admins can post (announcement group)", "শুধু গ্রুপ অ্যাডমিন পোস্ট করতে পারবেন (ঘোষণা গ্রুপ)"], type: "bool" },
          { key: "auto_join", label: ["Every principal member joins automatically, now and when new members are approved", "সব প্রিন্সিপাল মেম্বার নিজে থেকে যোগ হবেন, নতুনরাও অনুমোদনের পর"], type: "bool" },
        ]} />
        <fieldset className="box">
          <legend>{L("Members", "সদস্য")} ({sel.length})</legend>
          <div className="toolbar">
            <div className="search"><Icon name="search" /><input placeholder={L("Find a member", "সদস্য খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <button type="button" className="chip" onClick={() => setSel(active.map((m) => m.id))}>{L("Select all", "সবাই")}</button>
          </div>
          <div className="pick-grid">
            {active.map((m) => (
              <div key={m.id} className="pick">
                <input type="checkbox" checked={sel.includes(m.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, m.id] : s.filter((x) => x !== m.id)))} aria-label={m.full_name} />
                <Avatar name={m.full_name} src={m.avatar_url} size={28} /><span>{m.full_name}</span>
                {sel.includes(m.id) && <button type="button" className={`mini ${admins.includes(m.id) ? "on" : ""}`} onClick={() => setAdmins((a) => (a.includes(m.id) ? a.filter((x) => x !== m.id) : [...a, m.id]))}>{L("admin", "অ্যাডমিন")}</button>}
              </div>
            ))}
          </div>
        </fieldset>
        <div className="sheet-actions wrap">
          {group && <button className="btn btn-danger" onClick={remove}><Icon name="trash" size={16} />{L("Delete group", "গ্রুপ মুছুন")}</button>}
          {group && <a className="btn btn-ghost" href={`${APP}/chat/${group.id}`} target="_blank" rel="noopener"><Icon name="chat" size={16} />{L("Open chat", "চ্যাট খুলুন")}</a>}
          <span style={{ flex: 1 }} />
          <button className="btn btn-gold" onClick={save} disabled={busy}>{busy ? L("Saving…", "সেভ হচ্ছে…") : L("Save group", "গ্রুপ সেভ")}</button>
        </div>
      </div>
    </Sheet>
  );
}

/* ---------- Send notifications ---------- */

export function Notify() {
  const { L } = usePrefs();
  const toast = useToast();
  const { session, profile } = useAuth();
  const members = useData(() => loadMembers(), []);
  const templates = useData(async () => (await must(supabase.from("notification_templates").select("*").order("created_at", { ascending: false }))) as Row[], []);
  const history = useData(async () => (await must(supabase.from("notifications").select("title,message,created_at,sender_name,priority").not("sender_id", "is", null).order("created_at", { ascending: false }).limit(400))) as Row[], []);
  const [to, setTo] = useState<"all" | "principal" | "one">("principal");
  const [one, setOne] = useState<string | null>(null);
  const [t, setT] = useState(""); const [m, setM] = useState(""); const [prio, setPrio] = useState("normal");
  const [busy, setBusy] = useState(false);
  const active = (members.data ?? []).filter(isActive);
  const targets = to === "one" ? (one ? [one] : []) : active.filter((x) => to === "all" || x.roles.includes("principal_member")).map((x) => x.id);
  const send = async () => {
    if (!t.trim() || !targets.length) { toast(L("Add a title and choose who gets it.", "শিরোনাম দিন আর কে পাবে বাছুন।"), "bad"); return; }
    setBusy(true);
    try {
      await must(supabase.from("notifications").insert(targets.map((u) => ({ user_id: u, title: t.trim(), message: m, type: "info", category: "announcement", priority: prio, sender_id: session?.user.id, sender_name: profile?.full_name ?? "Admin" }))));
      toast(L(`Sent to ${targets.length}`, `${targets.length} জনকে পাঠানো হয়েছে`)); setT(""); setM(""); history.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const saveTemplate = async () => {
    if (!t.trim()) return;
    try { await must(supabase.from("notification_templates").insert({ title: t.trim(), body: m, priority: prio, category: "announcement" })); templates.reload(); toast(L("Saved as template", "টেমপ্লেট হিসেবে সেভ হয়েছে")); } catch (e) { toast((e as Error).message, "bad"); }
  };
  // one row per send, not per person
  const sends = useMemo(() => {
    const map = new Map<string, Row & { n: number }>();
    for (const h of history.data ?? []) { const k = `${h.title}|${h.created_at.slice(0, 16)}`; const x = map.get(k); if (x) x.n++; else map.set(k, { ...h, n: 1 }); }
    return Array.from(map.values()).slice(0, 40);
  }, [history.data]);
  return (
    <div className="grid2">
      <Card title={L("Send a notification", "নোটিফিকেশন পাঠান")}>
        <div className="form">
          <div className="pill-row">
            {([["principal", L("Principal members", "প্রিন্সিপাল মেম্বার")], ["all", L("Everyone active", "সব সক্রিয় সদস্য")], ["one", L("One person", "একজন")]] as const).map(([k, l]) => <button key={k} className="chip" aria-pressed={to === k} onClick={() => setTo(k)}>{l}</button>)}
          </div>
          {to === "one" && <MemberSelect value={one} onChange={setOne} />}
          {!!templates.data?.length && <Field label={L("Start from a template", "টেমপ্লেট থেকে শুরু")}><select value="" onChange={(e) => { const x = templates.data!.find((y) => y.id === e.target.value); if (x) { setT(x.title); setM(x.body ?? ""); setPrio(x.priority ?? "normal"); } }}><option value="">—</option>{templates.data.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Field>}
          <Field label={L("Title", "শিরোনাম")}><input value={t} onChange={(e) => setT(e.target.value)} /></Field>
          <Field label={L("Message", "মেসেজ")}><textarea value={m} onChange={(e) => setM(e.target.value)} /></Field>
          <Field label={L("Priority", "গুরুত্ব")}><select value={prio} onChange={(e) => setPrio(e.target.value)}><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></Field>
          <div className="sheet-actions"><button className="linkbtn" onClick={saveTemplate}>{L("Save as template", "টেমপ্লেট হিসেবে সেভ")}</button><span style={{ flex: 1 }} /><button className="btn btn-gold" onClick={send} disabled={busy}><Icon name="send" size={18} />{L(`Send to ${targets.length}`, `${targets.length} জনকে পাঠান`)}</button></div>
        </div>
      </Card>
      <Card title={L("Sent before", "আগে পাঠানো")}>
        {history.loading ? <Loading /> : !sends.length ? <Empty icon="bell" text={L("Nothing sent yet.", "এখনো কিছু পাঠানো হয়নি।")} /> : (
          <div className="list">{sends.map((s, i) => <div key={i} className="item"><span className="item-main"><span className="item-title">{s.title}</span><span className="item-sub">{s.message}</span><span className="item-sub">{when(s.created_at)} · {s.n} {L("people", "জন")} · {s.sender_name}</span></span></div>)}</div>
        )}
      </Card>
    </div>
  );
}

/* ---------- App rules: monthly fund, fines, task defaults ---------- */

export function AppRules() {
  const { L } = usePrefs();
  const toast = useToast();
  const res = useData(async () => Object.fromEntries(((await must(supabase.from("app_settings").select("key,value"))) as Row[]).map((r) => [r.key, r.value])), []);
  const [mf, setMf] = useState<Row | null>(null);
  const [td, setTd] = useState<Row | null>(null);
  const fund = mf ?? res.data?.monthly_fund ?? {};
  const task = td ?? res.data?.task_defaults ?? {};
  const save = async () => {
    try {
      await must(supabase.from("app_settings").upsert([
        { key: "monthly_fund", value: { amount: Number(fund.amount) || 0, due_day: Math.min(28, Math.max(1, Number(fund.due_day) || 10)), late_fine: Number(fund.late_fine) || 0, late_points: -Math.abs(Number(fund.late_points) || 0) }, updated_at: new Date().toISOString() },
        { key: "task_defaults", value: { points: Number(task.points) || 0, late_points: -Math.abs(Number(task.late_points) || 0) }, updated_at: new Date().toISOString() },
      ]));
      toast(L("Rules saved", "নিয়ম সেভ হয়েছে")); setMf(null); setTd(null); res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
  };
  if (res.loading) return <Loading />;
  if (res.error) return <Failed onRetry={res.reload} />;
  const num = (o: Row, set: (r: Row) => void, k: string, label: string, hint?: string) => (
    <Field label={label} hint={hint}><input type="number" inputMode="numeric" value={o[k] ?? ""} onChange={(e) => set({ ...o, [k]: e.target.value })} /></Field>
  );
  return (
    <div className="stack">
      <Card title={L("Monthly fund", "মাসিক ফান্ড")}>
        <div className="fgrid">
          {num(fund, setMf, "amount", L("Amount per principal member ৳", "প্রতি প্রিন্সিপাল মেম্বার ৳"), L("0 turns the monthly fund off", "০ দিলে মাসিক ফান্ড বন্ধ"))}
          {num(fund, setMf, "due_day", L("Pay by day of month (1–28)", "মাসের কত তারিখের মধ্যে (১–২৮)"))}
          {num(fund, setMf, "late_fine", L("Fine for paying late ৳", "দেরিতে দিলে জরিমানা ৳"), L("Added as a new due, 7 days to pay", "নতুন বকেয়া হিসেবে যোগ হবে, ৭ দিনের মধ্যে"))}
          {num(fund, setMf, "late_points", L("Points lost for paying late", "দেরিতে দিলে পয়েন্ট কাটবে"))}
        </div>
      </Card>
      <Card title={L("Tasks", "টাস্ক")}>
        <div className="fgrid">
          {num(task, setTd, "points", L("Default points for a task", "টাস্কের সাধারণ পয়েন্ট"))}
          {num(task, setTd, "late_points", L("Default points lost when late", "দেরিতে সাধারণত পয়েন্ট কাটবে"))}
        </div>
      </Card>
      <p className="muted small">{L("Penalties run every night at 12:05 AM Bangladesh time. Monthly dues are created on the 1st.", "জরিমানা প্রতি রাত ১২:০৫-এ (বাংলাদেশ সময়) চলে। মাসিক বকেয়া ১ তারিখে তৈরি হয়।")}</p>
      <div className="sticky-save"><button className="btn btn-gold" onClick={save}>{L("Save rules", "নিয়ম সেভ করুন")}</button></div>
    </div>
  );
}

export { APP };
