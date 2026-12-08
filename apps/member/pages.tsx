import { useEffect, useState, type FormEvent } from "react";
import { supabase, must } from "@shared/supabase";
import { A, useAuth, useData, usePrefs, useToast, type ThemePref } from "@shared/core";
import { Avatar, Badge, Card, Empty, Failed, Field, Loading, Sheet, Tabs, shrinkImage } from "@shared/ui";
import { Icon } from "@shared/icons";
import { fmtDate, fmtMoney, fmtNum, relTime } from "@shared/format";
import { loadDirectory } from "./chat";
import { PushNudge } from "./notify";

/* ---------- types ---------- */
interface Task { id: string; title: string; description: string; due_at: string | null; points: number; late_points: number; status: string; review_note: string; created_at: string }
interface Due { id: string; category_name: string; amount: number; reason: string; deadline: string | null; status: string; member_id: string }
interface Notice { id: string; title: string; body: string; image_url: string | null; priority: string; pinned: boolean; publish_at: string; expires_at: string | null }
interface Meeting { id: string; title: string; description: string; location: string; starts_at: string; image_url: string }
interface Notif { id: string; title: string; message: string; type: string; category: string; read: boolean; created_at: string }
interface Pay { bkash: string; nagad: string; rocket: string; qr_image: string }

const TASK_TONE: Record<string, "plain" | "gold" | "good" | "bad" | "warn"> = { todo: "plain", in_progress: "gold", submitted: "warn", approved: "good", rejected: "bad", overdue: "bad" };
function useTaskLabel() {
  const { L } = usePrefs();
  return (s: string) => ({ todo: L("To do", "করতে হবে"), in_progress: L("In progress", "চলছে"), submitted: L("Submitted", "জমা দেওয়া"), approved: L("Approved", "অনুমোদিত"), rejected: L("Needs changes", "সংশোধন দরকার"), overdue: L("Overdue", "সময় পার") }[s] ?? s);
}

async function paySettings(): Promise<Pay> {
  const rows = await must(supabase.from("site_content").select("key,en").like("key", "settings.%"));
  const g = (k: string) => (rows as { key: string; en: string }[]).find((r) => r.key === `settings.${k}`)?.en ?? "";
  return { bkash: g("bkash"), nagad: g("nagad"), rocket: g("rocket"), qr_image: g("qr_image") };
}

/* ---------- Home ---------- */

export function Home() {
  const { L, lang } = usePrefs();
  const { profile, session } = useAuth();
  const me = session!.user.id;
  const taskLabel = useTaskLabel();
  const d = useData(async () => {
    const [tasks, dues, notices, meetings, board] = await Promise.all([
      must(supabase.from("tasks").select("*").eq("assigned_to", me).in("status", ["todo", "in_progress", "rejected", "overdue"]).order("due_at", { nullsFirst: false })),
      must(supabase.from("member_dues").select("*").eq("member_id", me).in("status", ["pending", "overdue"])),
      must(supabase.from("notices").select("*").lte("publish_at", new Date().toISOString()).order("pinned", { ascending: false }).order("publish_at", { ascending: false }).limit(3)),
      must(supabase.from("meetings").select("*").gte("starts_at", new Date().toISOString()).order("starts_at").limit(1)),
      Promise.resolve(supabase.rpc("get_principal_leaderboard", { _since: null })).then((r) => (r.data ?? []) as { member_id: string; total_points: number }[]),
    ]);
    return { tasks: tasks as Task[], dues: dues as Due[], notices: notices as Notice[], meeting: (meetings as Meeting[])[0], board };
  });
  const rank = d.data ? d.data.board.findIndex((b) => b.member_id === me) + 1 : 0;
  const pts = d.data?.board.find((b) => b.member_id === me)?.total_points ?? 0;
  const owed = d.data?.dues.reduce((s, x) => s + Number(x.amount), 0) ?? 0;
  const hour = new Date().getHours();
  const greet = hour < 12 ? L("Good morning", "শুভ সকাল") : hour < 17 ? L("Good afternoon", "শুভ দুপুর") : L("Good evening", "শুভ সন্ধ্যা");
  return (
    <div className="stack">
      <PushNudge />
      <section className="hello">
        <span className="art" lang="bn">যুক্তবর্ণ</span>
        <h1>{greet}, {(profile?.full_name || "").split(" ")[0]}</h1>
        <p className="muted">{profile?.position}{profile?.member_id && <> · {profile.member_id}</>}</p>
      </section>
      {d.loading && !d.data ? <Loading /> : d.error ? <Failed onRetry={d.reload} /> : d.data && (
        <>
          <div className="grid3">
            <A to="/points" className="stat"><strong>{fmtNum(pts, lang)}</strong><span>{L("Points", "পয়েন্ট")}{rank > 0 && ` · #${fmtNum(rank, lang)}`}</span></A>
            <A to="/tasks" className="stat"><strong>{fmtNum(d.data.tasks.length, lang)}</strong><span>{L("Open tasks", "চলমান টাস্ক")}</span></A>
            <A to="/fund" className="stat"><strong>{fmtMoney(owed, lang)}</strong><span>{L("You owe", "বকেয়া")}</span></A>
          </div>
          <div className="grid2">
            <Card title={L("Your tasks", "আপনার টাস্ক")} action={<A to="/tasks" className="linkbtn">{L("All", "সব")}</A>}>
              {d.data.tasks.length === 0 ? <Empty icon="check" text={L("Nothing waiting on you.", "আপনার কোনো কাজ বাকি নেই।")} /> : (
                <div className="list">{d.data.tasks.slice(0, 4).map((t) => (
                  <A key={t.id} to={`/tasks/${t.id}`} className="item"><span className="item-main"><span className="item-title">{t.title}</span><span className="item-sub">{t.due_at ? L("Due ", "শেষ সময় ") + fmtDate(t.due_at, lang, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : L("No deadline", "ডেডলাইন নেই")}</span></span><Badge tone={TASK_TONE[t.status]}>{taskLabel(t.status)}</Badge></A>
                ))}</div>
              )}
            </Card>
            <Card title={L("Notices", "নোটিস")} action={<A to="/notices" className="linkbtn">{L("All", "সব")}</A>}>
              {d.data.notices.length === 0 ? <Empty icon="megaphone" text={L("No notices.", "কোনো নোটিস নেই।")} /> : (
                <div className="list">{d.data.notices.map((n) => (
                  <A key={n.id} to="/notices" className="item"><span className="item-main"><span className="item-title">{n.pinned && "📌 "}{n.title}</span><span className="item-sub">{n.body}</span></span>{n.priority === "urgent" || n.priority === "high" ? <Badge tone="bad">{L("Important", "জরুরি")}</Badge> : null}</A>
                ))}</div>
              )}
            </Card>
          </div>
          {d.data.meeting && (
            <Card title={L("Next meeting", "পরের মিটিং")} action={<A to="/meetings" className="linkbtn">{L("Details", "বিস্তারিত")}</A>}>
              <div className="item"><Icon name="calendar" /><span className="item-main"><span className="item-title">{d.data.meeting.title}</span><span className="item-sub">{fmtDate(d.data.meeting.starts_at, lang, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}{d.data.meeting.location && ` · ${d.data.meeting.location}`}</span></span></div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

/* ---------- Tasks ---------- */

export function Tasks() {
  const { L, lang } = usePrefs();
  const { session } = useAuth();
  const taskLabel = useTaskLabel();
  const [tab, setTab] = useState<"open" | "done">("open");
  const t = useData(() => must(supabase.from("tasks").select("*").eq("assigned_to", session!.user.id).order("created_at", { ascending: false })).then((x) => x as Task[]));
  const list = (t.data ?? []).filter((x) => (tab === "open" ? !["approved"].includes(x.status) : x.status === "approved"));
  return (
    <div className="stack">
      <Tabs value={tab} onChange={setTab} items={[["open", L("Open", "চলমান")], ["done", L("Completed", "সম্পন্ন")]]} />
      {t.loading && !t.data ? <Loading /> : t.error ? <Failed onRetry={t.reload} /> : list.length === 0 ? <Empty icon="tasks" text={tab === "open" ? L("No open tasks. New ones appear here when an admin assigns them.", "কোনো চলমান টাস্ক নেই। অ্যাডমিন কাজ দিলে এখানে আসবে।") : L("No completed tasks yet.", "এখনো কোনো সম্পন্ন টাস্ক নেই।")} /> : (
        <div className="card list">{list.map((x) => (
          <A key={x.id} to={`/tasks/${x.id}`} className="item">
            <span className="item-main"><span className="item-title">{x.title}</span><span className="item-sub">{x.due_at ? fmtDate(x.due_at, lang, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : L("No deadline", "ডেডলাইন নেই")} · {fmtNum(x.points, lang)} {L("pts", "পয়েন্ট")}</span></span>
            <Badge tone={TASK_TONE[x.status]}>{taskLabel(x.status)}</Badge>
          </A>
        ))}</div>
      )}
    </div>
  );
}

export function TaskDetail({ id }: { id: string }) {
  const { L, lang } = usePrefs();
  const toast = useToast();
  const taskLabel = useTaskLabel();
  const t = useData(async () => {
    const [task, subs] = await Promise.all([
      must(supabase.from("tasks").select("*").eq("id", id).maybeSingle()),
      must(supabase.from("task_submissions").select("*").eq("task_id", id).order("created_at", { ascending: false })),
    ]);
    return { task: task as Task | null, subs: subs as { id: string; note: string; created_at: string }[] };
  }, [id]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  if (t.loading && !t.data) return <Loading />;
  if (t.error || !t.data?.task) return <Failed onRetry={t.reload} />;
  const task = t.data.task;
  const open = ["todo", "in_progress", "rejected", "overdue"].includes(task.status);
  const setStatus = async (s: string) => {
    const { error } = await supabase.rpc("set_task_progress", { _task: id, _status: s });
    if (error) toast(L("Could not update.", "আপডেট করা যায়নি।"), "bad"); else t.reload();
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { session } = (await supabase.auth.getSession()).data;
    const { error } = await supabase.from("task_submissions").insert({ task_id: id, user_id: session!.user.id, note });
    if (!error) await setStatus("submitted");
    setBusy(false);
    if (error) toast(L("Could not submit.", "জমা দেওয়া যায়নি।"), "bad"); else { setNote(""); toast(L("Submitted for review", "রিভিউয়ের জন্য জমা হয়েছে")); }
  };
  return (
    <div className="stack">
      <Card title={task.title} action={<Badge tone={TASK_TONE[task.status]}>{taskLabel(task.status)}</Badge>}>
        <div className="stack">
          {task.description && <p style={{ whiteSpace: "pre-wrap" }}>{task.description}</p>}
          <dl className="kv">
            <dt>{L("Deadline", "শেষ সময়")}</dt><dd>{task.due_at ? fmtDate(task.due_at, lang, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "—"}</dd>
            <dt>{L("Points when approved", "অনুমোদন হলে পয়েন্ট")}</dt><dd>+{fmtNum(task.points, lang)}</dd>
            <dt>{L("If late", "দেরি হলে")}</dt><dd>{fmtNum(task.late_points, lang)}</dd>
          </dl>
          {task.status === "rejected" && task.review_note && <p className="note note-bad">{task.review_note}</p>}
          {task.status === "todo" && <button className="btn btn-ghost" onClick={() => setStatus("in_progress")}>{L("Start working", "কাজ শুরু করুন")}</button>}
        </div>
      </Card>
      {open && (
        <Card title={L("Submit your work", "কাজ জমা দিন")}>
          <form className="form" onSubmit={submit}>
            <Field label={L("Note or link", "নোট বা লিংক")} hint={L("Paste a Google Drive or Facebook link for photos and videos.", "ছবি বা ভিডিওর জন্য Google Drive বা Facebook লিংক দিন।")}>
              <textarea required value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <button className="btn btn-gold" disabled={busy}>{L("Submit for review", "রিভিউয়ের জন্য জমা দিন")}</button>
          </form>
        </Card>
      )}
      {t.data.subs.length > 0 && (
        <Card title={L("Your submissions", "আপনার জমা")}>
          <div className="list">{t.data.subs.map((s) => <div key={s.id} className="item"><span className="item-main"><span style={{ whiteSpace: "pre-wrap" }}>{s.note}</span><span className="item-sub">{relTime(s.created_at, lang)}</span></span></div>)}</div>
        </Card>
      )}
    </div>
  );
}

/* ---------- Fund ---------- */

export function Fund() {
  const { L, lang } = usePrefs();
  const { session, profile } = useAuth();
  const toast = useToast();
  const me = session!.user.id;
  const [tab, setTab] = useState<"mine" | "all" | "spend">("mine");
  const [paying, setPaying] = useState<Due | "fund" | null>(null);
  const d = useData(async () => {
    const [sum, dues, invoices, payments, pay, allDues, dir, expenses, months] = await Promise.all([
      Promise.resolve(supabase.rpc("get_fund_summary")).then((r) => (r.data?.[0] ?? null) as { balance: number; received: number; spent: number } | null),
      must(supabase.from("member_dues").select("*").eq("member_id", me).order("created_at", { ascending: false })),
      must(supabase.from("fund_invoices").select("*").eq("user_id", me).order("created_at", { ascending: false })),
      must(supabase.from("due_payments").select("*").eq("member_id", me).order("created_at", { ascending: false })),
      paySettings(),
      must(supabase.from("member_dues").select("member_id,amount,status").in("status", ["pending", "overdue"])),
      loadDirectory(),
      must(supabase.from("fund_expenses").select("id,name,amount,expense_date").order("expense_date", { ascending: false }).limit(20)),
      must(supabase.from("monthly_funds").select("id,year,month,amount,status").eq("member_id", me).order("year", { ascending: false }).order("month", { ascending: false })),
    ]);
    return { sum, dues: dues as Due[], invoices: invoices as { id: string; amount: number; purpose: string; status: string; created_at: string; trx_id: string }[], payments: payments as { id: string; amount: number; status: string; created_at: string; trx_id: string }[], pay, allDues: allDues as Due[], dir, expenses: expenses as { id: string; name: string; amount: number; expense_date: string }[], months: months as { id: string; year: number; month: number; amount: number; status: string }[] };
  });
  const toneOf = (s: string) => (s === "approved" || s === "paid" ? "good" : s === "rejected" || s === "overdue" ? "bad" : "warn");
  const open = d.data?.dues.filter((x) => x.status === "pending" || x.status === "overdue") ?? [];
  return (
    <div className="stack">
      {d.loading && !d.data ? <Loading /> : d.error ? <Failed onRetry={d.reload} /> : d.data && (
        <>
          <section className="hello fund-hero">
            <span className="small muted">{L("Organization fund", "সংগঠনের ফান্ড")}</span>
            <h1 className="money">{fmtMoney(Number(d.data.sum?.balance ?? 0), lang)}</h1>
            <p className="small muted">{L("Received", "এসেছে")} {fmtMoney(Number(d.data.sum?.received ?? 0), lang)} · {L("Spent", "খরচ")} {fmtMoney(Number(d.data.sum?.spent ?? 0), lang)}</p>
            <div className="pill-row"><button className="btn btn-gold" onClick={() => setPaying("fund")}>{L("Pay into fund", "ফান্ডে টাকা দিন")}</button></div>
          </section>
          <Tabs value={tab} onChange={setTab} items={[["mine", L("My dues", "আমার বকেয়া")], ["all", L("All members", "সব সদস্য")], ["spend", L("Spending", "খরচ")]]} />
          {tab === "mine" && (
            <>
              <Card title={L("To pay", "পরিশোধ করতে হবে")}>
                {open.length === 0 ? <Empty icon="check" text={L("You are all clear.", "আপনার কোনো বকেয়া নেই।")} /> : (
                  <div className="list">{open.map((x) => (
                    <div key={x.id} className="item">
                      <span className="item-main"><span className="item-title">{x.category_name || L("Due", "বকেয়া")} <span className="money">{fmtMoney(Number(x.amount), lang)}</span></span><span className="item-sub">{x.reason}{x.deadline && ` · ${L("by", "শেষ")} ${fmtDate(x.deadline, lang)}`}</span></span>
                      {x.status === "overdue" && <Badge tone="bad">{L("Overdue", "সময় পার")}</Badge>}
                      <button className="btn btn-gold btn-sm" onClick={() => setPaying(x)}>{L("Pay", "পরিশোধ")}</button>
                    </div>
                  ))}</div>
                )}
              </Card>
              {d.data.months.length > 0 && (
                <Card title={L("Monthly fund record", "মাসিক ফান্ডের হিসাব")}>
                  <div className="month-grid">
                    {d.data.months.map((m) => (
                      <div key={m.id} className={`month month-${m.status === "paid" ? "paid" : "unpaid"}`}>
                        <span>{new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { month: "short", year: "numeric" }).format(new Date(m.year, m.month - 1, 1))}</span>
                        <strong className="money">{fmtMoney(Number(m.amount), lang)}</strong>
                        <small>{m.status === "paid" ? L("Paid", "পরিশোধিত") : L("Unpaid", "বাকি")}</small>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
              <Card title={L("History", "ইতিহাস")}>
                {d.data.invoices.length + d.data.payments.length === 0 ? <Empty icon="wallet" text={L("No payments yet.", "এখনো কোনো পেমেন্ট নেই।")} /> : (
                  <div className="list">
                    {[...d.data.invoices.map((i) => ({ ...i, label: i.purpose.startsWith("monthly") ? L("Monthly fund", "মাসিক ফান্ড") : L("Fund payment", "ফান্ড পেমেন্ট") })), ...d.data.payments.map((p) => ({ ...p, label: L("Due payment", "বকেয়া পরিশোধ") }))]
                      .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => (
                        <div key={x.id} className="item"><span className="item-main"><span className="item-title">{x.label} <span className="money">{fmtMoney(Number(x.amount), lang)}</span></span><span className="item-sub">{fmtDate(x.created_at, lang)} · TRX {x.trx_id}</span></span><Badge tone={toneOf(x.status)}>{x.status === "approved" ? L("Approved", "অনুমোদিত") : x.status === "rejected" ? L("Rejected", "বাতিল") : L("Checking", "যাচাই চলছে")}</Badge></div>
                      ))}
                  </div>
                )}
              </Card>
            </>
          )}
          {tab === "all" && (
            <Card title={L("Unpaid dues by member", "সদস্যভিত্তিক বকেয়া")}>
              {(() => {
                const by = new Map<string, number>();
                d.data.allDues.forEach((x) => by.set(x.member_id, (by.get(x.member_id) ?? 0) + Number(x.amount)));
                const rows = d.data.dir.filter((m) => m.roles.some((r) => r !== "general_member")).map((m) => ({ m, owe: by.get(m.id) ?? 0 })).sort((a, b) => b.owe - a.owe);
                return <div className="list">{rows.map(({ m, owe }) => (
                  <div key={m.id} className="item"><Avatar name={m.full_name} src={m.avatar_url} size={34} /><span className="item-main"><span className="item-title">{m.full_name}{m.id === me && ` (${L("you", "আপনি")})`}</span><span className="item-sub">{m.position}</span></span>{owe > 0 ? <Badge tone="bad">{fmtMoney(owe, lang)}</Badge> : <Badge tone="good">{L("Clear", "পরিশোধিত")}</Badge>}</div>
                ))}</div>;
              })()}
            </Card>
          )}
          {tab === "spend" && (
            <Card title={L("Recent spending", "সাম্প্রতিক খরচ")}>
              {d.data.expenses.length === 0 ? <Empty icon="wallet" text={L("No expenses recorded.", "কোনো খরচ লেখা হয়নি।")} /> : (
                <div className="list">{d.data.expenses.map((x) => <div key={x.id} className="item"><span className="item-main"><span className="item-title">{x.name}</span><span className="item-sub">{fmtDate(x.expense_date, lang)}</span></span><span className="money">{fmtMoney(Number(x.amount), lang)}</span></div>)}</div>
              )}
            </Card>
          )}
          {paying && <PaySheet target={paying} pay={d.data.pay} name={profile?.full_name ?? ""} phone={profile?.phone ?? ""} onClose={() => setPaying(null)} onDone={() => { setPaying(null); d.reload(); toast(L("Sent. It will show as approved once matched.", "পাঠানো হয়েছে। মিলে গেলে অনুমোদিত দেখাবে।")); }} />}
        </>
      )}
    </div>
  );
}

function PaySheet({ target, pay, name, phone, onClose, onDone }: { target: Due | "fund"; pay: Pay; name: string; phone: string; onClose: () => void; onDone: () => void }) {
  const { L, lang } = usePrefs();
  const toast = useToast();
  const isFund = target === "fund";
  const [amount, setAmount] = useState(isFund ? "" : String((target as Due).amount));
  const [trx, setTrx] = useState("");
  const [purpose, setPurpose] = useState("monthly");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const uid = (await supabase.auth.getSession()).data.session!.user.id;
    const { error } = isFund
      ? await supabase.from("fund_invoices").insert({ user_id: uid, name, phone, amount: Number(amount), purpose, trx_id: trx.trim() })
      : await supabase.from("due_payments").insert({ due_id: (target as Due).id, member_id: uid, amount: Number(amount), trx_id: trx.trim() });
    setBusy(false);
    if (error) toast(L("Could not send.", "পাঠানো যায়নি।"), "bad"); else onDone();
  };
  const numbers = ([["bKash", pay.bkash], ["Nagad", pay.nagad], ["Rocket", pay.rocket]] as const).filter(([, n]) => n);
  return (
    <Sheet title={isFund ? L("Pay into fund", "ফান্ডে টাকা দিন") : `${(target as Due).category_name || L("Due", "বকেয়া")} · ${fmtMoney(Number((target as Due).amount), lang)}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {numbers.length > 0 && (
          <div className="note">
            {L("Send money to:", "এই নাম্বারে সেন্ড মানি করুন:")}
            {numbers.map(([l, n]) => <div key={l} className="item"><span className="item-main"><span className="item-sub">{l}</span><span className="item-title money">{n}</span></span><button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(n)}>{L("Copy", "কপি")}</button></div>)}
          </div>
        )}
        {isFund && (
          <Field label={L("For", "কিসের জন্য")}>
            <select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              <option value="monthly">{L("Monthly fund", "মাসিক ফান্ড")}</option>
              <option value="upcoming_event">{L("Upcoming program", "আসন্ন প্রোগ্রাম")}</option>
              <option value="other">{L("Other", "অন্যান্য")}</option>
            </select>
          </Field>
        )}
        <div className="row2">
          <Field label={L("Amount (৳)", "পরিমাণ (৳)")}><input inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /></Field>
          <Field label={L("Transaction ID", "ট্রানজেকশন আইডি")}><input required minLength={4} value={trx} onChange={(e) => setTrx(e.target.value)} autoCapitalize="characters" /></Field>
        </div>
        <button className="btn btn-gold" disabled={busy}>{L("Submit payment", "পেমেন্ট জমা দিন")}</button>
      </form>
    </Sheet>
  );
}

/* ---------- Notices, Meetings ---------- */

export function Notices() {
  const { L, lang } = usePrefs();
  const n = useData(() => must(supabase.from("notices").select("*").lte("publish_at", new Date().toISOString()).order("pinned", { ascending: false }).order("publish_at", { ascending: false })).then((x) => (x as Notice[]).filter((y) => !y.expires_at || new Date(y.expires_at) > new Date())));
  if (n.loading && !n.data) return <Loading />;
  if (n.error) return <Failed onRetry={n.reload} />;
  if (!n.data?.length) return <Empty icon="megaphone" text={L("No notices right now.", "এখন কোনো নোটিস নেই।")} />;
  return (
    <div className="stack">{n.data.map((x) => (
      <Card key={x.id} title={<>{x.pinned && "📌 "}{x.title}</>} action={x.priority === "urgent" ? <Badge tone="bad">{L("Urgent", "জরুরি")}</Badge> : x.priority === "high" ? <Badge tone="warn">{L("Important", "গুরুত্বপূর্ণ")}</Badge> : null}>
        {x.image_url && <img src={x.image_url} alt="" className="notice-img" />}
        <p style={{ whiteSpace: "pre-wrap" }}>{x.body}</p>
        <p className="small muted" style={{ marginTop: 10 }}>{fmtDate(x.publish_at, lang, { day: "numeric", month: "long", year: "numeric" })}</p>
      </Card>
    ))}</div>
  );
}

export function Meetings() {
  const { L, lang } = usePrefs();
  const { session } = useAuth();
  const toast = useToast();
  const me = session!.user.id;
  const m = useData(async () => {
    const [meetings, att, ops] = await Promise.all([
      must(supabase.from("meetings").select("*").order("starts_at", { ascending: false }).limit(30)),
      must(supabase.from("meeting_attendance").select("meeting_id,status").eq("member_id", me)),
      must(supabase.from("meeting_opinions").select("id,meeting_id,member_id,opinion,created_at").order("created_at")),
    ]);
    return { meetings: meetings as Meeting[], att: att as { meeting_id: string; status: string }[], ops: ops as { id: string; meeting_id: string; member_id: string; opinion: string; created_at: string }[] };
  });
  const dir = useData(() => loadDirectory());
  const [open, setOpen] = useState<Meeting | null>(null);
  const [op, setOp] = useState("");
  if (m.loading && !m.data) return <Loading />;
  if (m.error) return <Failed onRetry={m.reload} />;
  if (!m.data?.meetings.length) return <Empty icon="calendar" text={L("No meetings yet.", "এখনো কোনো মিটিং নেই।")} />;
  const now = Date.now();
  const addOpinion = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("meeting_opinions").insert({ meeting_id: open!.id, member_id: me, opinion: op, created_by: me });
    if (error) toast(L("Could not save.", "সেভ করা যায়নি।"), "bad"); else { setOp(""); m.reload(); }
  };
  const attLabel = (s?: string) => s === "present" ? L("Present", "উপস্থিত") : s === "absent" ? L("Absent", "অনুপস্থিত") : s === "late" ? L("Late", "দেরি") : s === "excused" ? L("Excused", "ছুটি") : "";
  return (
    <div className="stack">
      <div className="card list">{m.data.meetings.map((x) => {
        const a = m.data!.att.find((y) => y.meeting_id === x.id)?.status;
        const up = new Date(x.starts_at).getTime() > now;
        return (
          <button key={x.id} className="item" onClick={() => setOpen(x)}>
            <Icon name="calendar" />
            <span className="item-main"><span className="item-title">{x.title}</span><span className="item-sub">{fmtDate(x.starts_at, lang, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{x.location && ` · ${x.location}`}</span></span>
            {up ? <Badge tone="gold">{L("Upcoming", "আসন্ন")}</Badge> : a ? <Badge tone={a === "present" ? "good" : a === "absent" ? "bad" : "warn"}>{attLabel(a)}</Badge> : null}
          </button>
        );
      })}</div>
      {open && (
        <Sheet title={open.title} onClose={() => setOpen(null)}>
          <div className="stack">
            {open.image_url && <img src={open.image_url} alt="" className="notice-img" />}
            <dl className="kv"><dt>{L("When", "কখন")}</dt><dd>{fmtDate(open.starts_at, lang, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</dd>{open.location && <><dt>{L("Where", "কোথায়")}</dt><dd>{open.location}</dd></>}</dl>
            {open.description && <p style={{ whiteSpace: "pre-wrap" }}>{open.description}</p>}
            <h3 className="section-title">{L("Opinions", "মতামত")}</h3>
            <div className="list">{m.data.ops.filter((o) => o.meeting_id === open.id).map((o) => {
              const p = dir.data?.find((x) => x.id === o.member_id);
              return <div key={o.id} className="item"><Avatar name={p?.full_name || "?"} src={p?.avatar_url} size={32} /><span className="item-main"><span className="item-title">{p?.full_name}</span><span style={{ whiteSpace: "pre-wrap" }}>{o.opinion}</span></span></div>;
            })}</div>
            <form className="form" onSubmit={addOpinion}><Field label={L("Your opinion", "আপনার মতামত")}><textarea required value={op} onChange={(e) => setOp(e.target.value)} /></Field><button className="btn btn-gold">{L("Add opinion", "মতামত দিন")}</button></form>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ---------- Points, Duties ---------- */

export function Points() {
  const { L, lang } = usePrefs();
  const { session } = useAuth();
  const [range, setRange] = useState<"month" | "all">("month");
  const since = range === "month" ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString() : null;
  const b = useData(() => Promise.resolve(supabase.rpc("get_principal_leaderboard", { _since: since })).then((r) => { if (r.error) throw r.error; return r.data as { member_id: string; full_name: string; avatar_url: string | null; total_points: number; events_count: number }[]; }), [range]);
  const tl = useData(() => must(supabase.from("rating_events").select("*").eq("member_id", session!.user.id).order("occurred_at", { ascending: false }).limit(50)).then((x) => x as { id: string; points: number; reason: string; occurred_at: string }[]));
  return (
    <div className="stack">
      <Tabs value={range} onChange={setRange} items={[["month", L("This month", "এই মাস")], ["all", L("All time", "সব সময়")]]} />
      <Card title={L("Leaderboard", "লিডারবোর্ড")}>
        {b.loading && !b.data ? <Loading /> : !b.data?.length ? <Empty icon="trophy" text={L("No points yet.", "এখনো কোনো পয়েন্ট নেই।")} /> : (
          <div className="list">{b.data.map((r, i) => (
            <div key={r.member_id} className={`item ${r.member_id === session!.user.id ? "me-row" : ""}`}>
              <span className={`rank rank-${i + 1}`}>{fmtNum(i + 1, lang)}</span>
              <Avatar name={r.full_name} src={r.avatar_url} size={36} />
              <span className="item-main"><span className="item-title">{r.full_name}</span><span className="item-sub">{fmtNum(r.events_count, lang)} {L("activities", "কাজ")}</span></span>
              <span className="money">{fmtNum(r.total_points, lang)}</span>
            </div>
          ))}</div>
        )}
      </Card>
      <Card title={L("Your timeline", "আপনার টাইমলাইন")}>
        {!tl.data?.length ? <Empty icon="list" text={L("Points you earn or lose show here.", "পাওয়া বা কাটা পয়েন্ট এখানে দেখাবে।")} /> : (
          <div className="list">{tl.data.map((e) => <div key={e.id} className="item"><span className="item-main"><span className="item-title">{e.reason || "—"}</span><span className="item-sub">{fmtDate(e.occurred_at, lang)}</span></span><Badge tone={e.points >= 0 ? "good" : "bad"}>{e.points > 0 ? "+" : ""}{fmtNum(e.points, lang)}</Badge></div>)}</div>
        )}
      </Card>
    </div>
  );
}

export function Duties() {
  const { L, lang } = usePrefs();
  const { profile, session } = useAuth();
  const code = profile?.member_id ? `member_code.eq.${JSON.stringify(profile.member_id)},` : "";
  const d = useData(() => must(supabase.from("principal_duties").select("*")
    .or(`member_id.eq.${session!.user.id},${code}and(member_id.is.null,member_code.is.null,holder_name.is.null,position.in.(${JSON.stringify(profile?.position ?? "")},"All principal members"))`)
    .order("group_order")).then((x) => (x as { id: string; title: string; bn: Record<string, string>; category: string; penalty_points: number; position: string }[])
    .sort((a, b) => Number(a.position === "All principal members") - Number(b.position === "All principal members"))), [profile?.position, profile?.member_id]);
  if (d.loading && !d.data) return <Loading />;
  if (!d.data?.length) return <Empty icon="list" text={L("No duties listed for your position yet.", "আপনার পদের জন্য এখনো কোনো দায়িত্ব লেখা হয়নি।")} />;
  return (
    <Card title={profile?.position || L("Your duties", "আপনার দায়িত্ব")}>
      <div className="list">{d.data.map((x, i) => (
        <div key={x.id} className="item"><span className="rank">{fmtNum(i + 1, lang)}</span><span className="item-main"><span className="item-title">{(lang === "bn" && x.bn?.title) || x.title}</span>{x.category && <span className="item-sub">{x.category === "online" ? L("Online", "অনলাইন") : x.category === "offline" ? L("Offline", "অফলাইন") : x.category}{x.position === "All principal members" ? ` · ${L("Everyone", "সবার জন্য")}` : ""}</span>}</span>{x.penalty_points ? <Badge tone={x.penalty_points > 0 ? "good" : "bad"}>{x.penalty_points > 0 ? "+" : "−"}{fmtNum(Math.abs(x.penalty_points), lang)} {L("pts", "পয়েন্ট")}</Badge> : null}</div>
      ))}</div>
    </Card>
  );
}

/* ---------- Notifications ---------- */

export function useUnreadNotifs() {
  const { session } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!session) return;
    const load = () => supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", session.user.id).eq("read", false).then(({ count }) => setN(count ?? 0));
    void load();
    const ch = supabase.channel("notif-count").on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${session.user.id}` }, load).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [session]);
  return n;
}

export function Notifications() {
  const { L, lang } = usePrefs();
  const { session } = useAuth();
  const n = useData(() => must(supabase.from("notifications").select("*").eq("user_id", session!.user.id).order("created_at", { ascending: false }).limit(100)).then((x) => x as Notif[]));
  const markAll = async () => { await supabase.from("notifications").update({ read: true }).eq("user_id", session!.user.id).eq("read", false); n.reload(); };
  if (n.loading && !n.data) return <Loading />;
  const setup = <A to="/notification-settings" className="linkbtn">{L("Notification settings on this phone", "এই ফোনে নোটিফিকেশন সেটিং")}</A>;
  if (!n.data?.length) return <div className="stack"><Empty icon="bell" text={L("No notifications.", "কোনো নোটিফিকেশন নেই।")} />{setup}</div>;
  return (
    <div className="stack">
      {setup}
      {n.data.some((x) => !x.read) && <button className="btn btn-ghost" onClick={markAll}>{L("Mark all as read", "সব পড়া হয়েছে")}</button>}
      <div className="card list">{n.data.map((x) => (
        <div key={x.id} className={`item ${x.read ? "" : "unread-row"}`}>
          <span className={`notif-dot tone-${x.type}`} />
          <span className="item-main"><span className="item-title">{x.title}</span>{x.message && <span className="muted small">{x.message}</span>}<span className="item-sub">{relTime(x.created_at, lang)}</span></span>
        </div>
      ))}</div>
    </div>
  );
}

/* ---------- Profile, settings ---------- */

export function Profile() {
  const { L } = usePrefs();
  const { profile, refresh, session } = useAuth();
  const toast = useToast();
  const [v, setV] = useState(() => ({
    full_name: profile?.full_name ?? "", bio: profile?.bio ?? "", phone: profile?.phone ?? "", public_email: profile?.public_email ?? "",
    blood_group: profile?.blood_group ?? "", address: profile?.address ?? "", facebook_url: profile?.facebook_url ?? "", instagram_url: profile?.instagram_url ?? "", whatsapp_url: profile?.whatsapp_url ?? "",
    profile_public: profile?.profile_public ?? true, show_phone: profile?.show_phone ?? false,
    name_bn: String(profile?.bn?.full_name ?? ""), bio_bn: String(profile?.bn?.bio ?? ""),
  }));
  const [busy, setBusy] = useState(false);
  if (!profile) return <Loading />;
  const set = (k: string, val: string | boolean) => setV((x) => ({ ...x, [k]: val }));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { name_bn, bio_bn, ...rest } = v;
    const { error } = await supabase.from("profiles").update({ ...rest, bn: { ...profile.bn, full_name: name_bn, bio: bio_bn } }).eq("id", profile.id);
    setBusy(false);
    if (error) toast(L("Could not save.", "সেভ করা যায়নি।"), "bad"); else { toast(L("Profile saved", "প্রোফাইল সেভ হয়েছে")); await refresh(); }
  };
  const uploadImg = async (file: File | undefined, kind: "avatar" | "cover") => {
    if (!file) return;
    const blob = await shrinkImage(file, kind === "avatar" ? 600 : 1600, 0.85);
    const path = `${session!.user.id}/${kind}-${Date.now()}.webp`;
    const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp", upsert: true });
    if (error) { toast(L("Upload failed.", "আপলোড হয়নি।"), "bad"); return; }
    const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    await supabase.from("profiles").update(kind === "avatar" ? { avatar_url: url } : { landscape_image: url }).eq("id", profile.id);
    toast(L("Photo updated", "ছবি বদলানো হয়েছে")); await refresh();
  };
  return (
    <form className="stack" onSubmit={save}>
      <Card>
        <div className="profile-top">
          <label className="avatar-edit"><Avatar name={profile.full_name} src={profile.avatar_url} size={88} /><span>{L("Change photo", "ছবি বদলান")}</span><input type="file" accept="image/*" hidden onChange={(e) => uploadImg(e.target.files?.[0], "avatar")} /></label>
          <div className="stack" style={{ gap: 4 }}>
            <strong style={{ fontSize: "1.25rem" }}>{profile.full_name}</strong>
            <span className="muted">{profile.position} {profile.member_id && <Badge tone="gold">{profile.member_id}</Badge>}</span>
            <label className="linkbtn">{L("Change cover photo", "কভার ছবি বদলান")}<input type="file" accept="image/*" hidden onChange={(e) => uploadImg(e.target.files?.[0], "cover")} /></label>
            {profile.slug && <a className="linkbtn" href={`https://juktoborno.org/members/${profile.slug}`} target="_blank" rel="noopener noreferrer">{L("View public profile", "পাবলিক প্রোফাইল দেখুন")}</a>}
          </div>
        </div>
      </Card>
      <Card title={L("About you", "আপনার তথ্য")}>
        <div className="form">
          <div className="row2"><Field label={L("Name (English)", "নাম (ইংরেজি)")}><input required value={v.full_name} onChange={(e) => set("full_name", e.target.value)} /></Field><Field label={L("Name (Bangla)", "নাম (বাংলা)")}><input value={v.name_bn} onChange={(e) => set("name_bn", e.target.value)} lang="bn" /></Field></div>
          <Field label={L("Short bio (English)", "পরিচয় (ইংরেজি)")}><textarea value={v.bio} onChange={(e) => set("bio", e.target.value)} /></Field>
          <Field label={L("Short bio (Bangla)", "পরিচয় (বাংলা)")}><textarea value={v.bio_bn} onChange={(e) => set("bio_bn", e.target.value)} lang="bn" /></Field>
          <div className="row2">
            <Field label={L("Phone", "ফোন")}><input inputMode="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
            <Field label={L("Blood group", "রক্তের গ্রুপ")}><select value={v.blood_group} onChange={(e) => set("blood_group", e.target.value)}><option value="">—</option>{["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => <option key={b}>{b}</option>)}</select></Field>
          </div>
          <Field label={L("Address", "ঠিকানা")} hint={L("Only admins can see this.", "শুধু অ্যাডমিনরা দেখতে পারবেন।")}><input value={v.address} onChange={(e) => set("address", e.target.value)} /></Field>
        </div>
      </Card>
      <Card title={L("Links on your public profile", "পাবলিক প্রোফাইলের লিংক")}>
        <div className="form">
          <Field label="Facebook"><input type="url" placeholder="https://facebook.com/…" value={v.facebook_url} onChange={(e) => set("facebook_url", e.target.value)} /></Field>
          <Field label="Instagram"><input type="url" value={v.instagram_url} onChange={(e) => set("instagram_url", e.target.value)} /></Field>
          <Field label="WhatsApp"><input type="url" placeholder="https://wa.me/8801…" value={v.whatsapp_url} onChange={(e) => set("whatsapp_url", e.target.value)} /></Field>
          <Field label={L("Public email", "পাবলিক ইমেইল")}><input type="email" value={v.public_email} onChange={(e) => set("public_email", e.target.value)} /></Field>
          <label className="check"><input type="checkbox" checked={v.profile_public} onChange={(e) => set("profile_public", e.target.checked)} />{L("Show my profile on the website", "ওয়েবসাইটে আমার প্রোফাইল দেখাও")}</label>
        </div>
      </Card>
      <button className="btn btn-gold" disabled={busy}>{L("Save profile", "প্রোফাইল সেভ করুন")}</button>
    </form>
  );
}

export function More() {
  const { L, theme, setTheme, lang, setLang } = usePrefs();
  const { profile, signOut, has } = useAuth();
  const items: [string, string, string][] = [
    ["/notices", "megaphone", L("Notices", "নোটিস")],
    ["/meetings", "calendar", L("Meetings", "মিটিং")],
    ["/points", "trophy", L("Points & leaderboard", "পয়েন্ট ও লিডারবোর্ড")],
    ["/duties", "list", L("My duties", "আমার দায়িত্ব")],
    ["/teams", "group", L("Teams", "দলসমূহ")],
    ["/notifications", "bell", L("Notifications", "নোটিফিকেশন")],
    ["/notification-settings", "settings", L("Notification settings", "নোটিফিকেশন সেটিং")],
    ["/profile", "user", L("My profile", "আমার প্রোফাইল")],
  ];
  return (
    <div className="stack">
      <A to="/profile" className="card item"><Avatar name={profile?.full_name ?? ""} src={profile?.avatar_url} size={52} /><span className="item-main"><span className="item-title">{profile?.full_name}</span><span className="item-sub">{profile?.position} {profile?.member_id}</span></span><Icon name="back" className="flip" /></A>
      <div className="card list">{items.map(([to, ic, l]) => <A key={to} to={to} className="item"><Icon name={ic} /><span className="item-main"><span className="item-title">{l}</span></span></A>)}</div>
      <Card title={L("Appearance", "চেহারা")}>
        <div className="stack">
          <div className="pill-row" role="group" aria-label="Theme">
            {([["system", L("Auto", "অটো")], ["light", L("Light", "লাইট")], ["dark", L("Dark", "ডার্ক")]] as [ThemePref, string][]).map(([t, l]) => <button key={t} className="chip" aria-pressed={theme === t} onClick={() => setTheme(t)}>{l}</button>)}
          </div>
          <div className="pill-row" role="group" aria-label="Language">
            <button className="chip" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
            <button className="chip" aria-pressed={lang === "bn"} onClick={() => setLang("bn")}>বাংলা</button>
          </div>
        </div>
      </Card>
      {has("admin", "finance_secretary", "deputy_finance_secretary", "writer", "dos", "it_web_secretary") && (
        <a className="card item" href="https://admin.juktoborno.org"><Icon name="shield" /><span className="item-main"><span className="item-title">{L("Open admin panel", "অ্যাডমিন প্যানেল খুলুন")}</span></span><Icon name="external" /></a>
      )}
      <button className="btn btn-danger" onClick={signOut}><Icon name="logout" />{L("Log out", "লগআউট")}</button>
    </div>
  );
}
