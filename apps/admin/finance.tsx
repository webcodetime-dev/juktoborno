import { useMemo, useState } from "react";
import { must, supabase } from "@shared/supabase";
import { useAuth, useData, usePrefs, useToast } from "@shared/core";
import { Badge, Card, Empty, Failed, Field, Loading, Sheet, Tabs } from "@shared/ui";
import { Icon } from "@shared/icons";
import { Crud, MemberSelect, PersonLine, day, isActive, loadMembers, statusTone, taka, when, type MemberLite, type Row } from "./kit";

type FTab = "review" | "dues" | "spending" | "usage" | "categories" | "adjust" | "telegram";

export function Finance() {
  const { L } = usePrefs();
  const [tab, setTab] = useState<FTab>("review");
  const sum = useData(async () => {
    const { data, error } = await supabase.rpc("get_fund_summary");
    if (error) throw new Error(error.message);
    return (Array.isArray(data) ? data[0] : data) as Row;
  }, [tab]);
  return (
    <div className="stack">
      <div className="grid4">
        <div className="stat stat-hero"><span>{L("Balance", "ব্যালান্স")}</span><strong>{sum.data ? taka(sum.data.balance) : "…"}</strong></div>
        <div className="stat"><span>{L("Received", "মোট প্রাপ্তি")}</span><strong>{sum.data ? taka(sum.data.received) : "…"}</strong></div>
        <div className="stat"><span>{L("Spent", "মোট খরচ")}</span><strong>{sum.data ? taka(sum.data.spent) : "…"}</strong></div>
        <div className="stat"><span>{L("Supporters this week", "এই সপ্তাহের দাতা")}</span><strong>{sum.data?.supporters_week ?? "…"}</strong></div>
      </div>
      <Tabs value={tab} onChange={setTab} items={[
        ["review", L("Approve payments", "পেমেন্ট অনুমোদন")], ["dues", L("Dues & monthly fund", "বকেয়া ও মাসিক ফান্ড")], ["spending", L("Spending", "খরচ")],
        ["usage", L("Where money went", "টাকা কোথায় গেল")], ["categories", L("Categories", "ক্যাটাগরি")], ["adjust", L("Adjustments", "সমন্বয়")], ["telegram", L("bKash/Nagad SMS", "বিকাশ/নগদ SMS")],
      ]} />
      {tab === "review" && <Review />}
      {tab === "dues" && <Dues />}
      {tab === "spending" && <Crud table="fund_expenses" order={["expense_date", false]} noun="expense" nounBn="খরচ" searchKeys={["name", "category", "reason"]}
        defaults={{ expense_date: new Date().toISOString().slice(0, 10) }}
        fields={[
          { key: "name", label: ["What was bought or paid", "কী কেনা বা পরিশোধ"], bn: true, required: true },
          { key: "amount", label: ["Amount ৳", "পরিমাণ ৳"], type: "number", required: true, half: true },
          { key: "expense_date", label: ["Date", "তারিখ"], type: "date", half: true },
          { key: "category", label: ["Category", "ক্যাটাগরি"], half: true },
          { key: "program_id", label: ["Program", "প্রোগ্রাম"], type: "program", half: true },
          { key: "reason", label: ["Reason", "কারণ"], type: "textarea" },
          { key: "receipt_url", label: ["Receipt photo", "রসিদের ছবি"], type: "image", bucket: "fund-usage" },
        ]}
        itemTitle={(r) => r.name} itemSub={(r) => `${day(r.expense_date)} · ${r.category || ""}`} itemSide={(r) => <span className="money">{taka(r.amount)}</span>} />}
      {tab === "usage" && <Crud table="fund_usage_posts" order={["usage_date", false]} noun="report" nounBn="রিপোর্ট"
        intro={<p className="lead">{L("Public reports with photos that show donors how their money was used.", "দাতাদের দেখানোর জন্য ছবিসহ পাবলিক রিপোর্ট, টাকা কীভাবে খরচ হলো।")}</p>}
        fields={[
          { key: "title", label: ["Title", "শিরোনাম"], bn: true, required: true },
          { key: "description", label: ["Details", "বিস্তারিত"], type: "textarea", bn: true },
          { key: "amount", label: ["Amount ৳", "পরিমাণ ৳"], type: "number", half: true },
          { key: "usage_date", label: ["Date", "তারিখ"], type: "date", half: true },
          { key: "category", label: ["Category", "ক্যাটাগরি"], half: true },
          { key: "photos", label: ["Photos", "ছবি"], type: "gallery", bucket: "fund-usage" },
        ]}
        itemImage={(r) => r.photos?.[0]} itemTitle={(r) => r.title} itemSub={(r) => day(r.usage_date)} itemSide={(r) => <span className="money">{taka(r.amount)}</span>} />}
      {tab === "categories" && <Crud table="finance_categories" order={["position", true]} noun="category" nounBn="ক্যাটাগরি" searchKeys={["name"]} defaults={{ is_active: true, position: 0 }}
        fields={[
          { key: "name", label: ["Name", "নাম"], required: true, half: true },
          { key: "default_amount", label: ["Usual amount ৳", "সাধারণ পরিমাণ ৳"], type: "number", half: true },
          { key: "position", label: ["Order", "ক্রম"], type: "number", half: true },
          { key: "is_active", label: ["In use", "চালু"], type: "bool", half: true },
        ]}
        itemTitle={(r) => r.name} itemSide={(r) => <span className="money">{taka(r.default_amount)}</span>} />}
      {tab === "adjust" && <Adjustments />}
      {tab === "telegram" && <Telegram />}
    </div>
  );
}

/* ---------- approve donations, member payments and fund invoices ---------- */

function Review() {
  const { L } = usePrefs();
  const toast = useToast();
  const { session } = useAuth();
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected">("pending");
  const [open, setOpen] = useState<Row | null>(null);
  const [note, setNote] = useState("");
  const res = useData(async () => {
    const [d, p, f, members] = await Promise.all([
      must(supabase.from("donations").select("*").eq("status", filter).order("created_at", { ascending: false }).limit(300)),
      must(supabase.from("due_payments").select("*, member_dues(category_name, reason, amount)").eq("status", filter).order("created_at", { ascending: false }).limit(300)),
      must(supabase.from("fund_invoices").select("*").eq("status", filter).order("created_at", { ascending: false }).limit(300)),
      loadMembers(),
    ]);
    const rows: Row[] = [
      ...(d as Row[]).map((x) => ({ ...x, _t: "donations", _who: x.donor_name || L("Anonymous", "নাম ছাড়া"), _what: L("Donation", "দান"), _trx: x.transaction_id, _phone: x.phone })),
      ...(p as Row[]).map((x) => ({ ...x, _t: "due_payments", _who: members.find((m) => m.id === x.member_id)?.full_name ?? "—", _what: `${x.member_dues?.category_name || L("Due", "বকেয়া")} ${x.member_dues?.reason || ""}`, _trx: x.trx_id, _member: x.member_id })),
      ...(f as Row[]).map((x) => ({ ...x, _t: "fund_invoices", _who: x.name || members.find((m) => m.id === x.user_id)?.full_name || "—", _what: x.purpose || L("Fund payment", "ফান্ড পেমেন্ট"), _trx: x.trx_id, _phone: x.phone, _member: x.user_id })),
    ];
    return rows.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  }, [filter]);

  const decide = async (r: Row, status: "approved" | "rejected") => {
    try {
      await must(supabase.from(r._t).update({ status, admin_note: note, approved_at: status === "approved" ? new Date().toISOString() : null }).eq("id", r.id));
      if (r._t !== "due_payments") {
        await supabase.from("payment_audit_log").insert({ [r._t === "donations" ? "donation_id" : "fund_invoice_id"]: r.id, actor_id: session?.user.id, source: "admin", result: status, reason: note });
      }
      toast(status === "approved" ? L("Approved", "অনুমোদিত") : L("Rejected", "বাতিল"));
      setOpen(null); res.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
  };

  const total = (res.data ?? []).reduce((s, r) => s + Number(r.amount || 0), 0);
  return (
    <>
      <div className="toolbar">
        <div className="pill-row">{(["pending", "approved", "rejected"] as const).map((s) => <button key={s} className="chip" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s === "pending" ? L("Waiting", "অপেক্ষমাণ") : s === "approved" ? L("Approved", "অনুমোদিত") : L("Rejected", "বাতিল")}</button>)}</div>
        <span className="muted">{(res.data ?? []).length} · {taka(total)}</span>
      </div>
      <p className="lead">{L("Payments are matched with bKash/Nagad SMS automatically when the Telegram bot is set up. Check the transaction ID in your bKash app before approving the rest.", "টেলিগ্রাম বট চালু থাকলে বিকাশ/নগদ SMS-এর সাথে পেমেন্ট নিজে থেকেই মিলে যায়। বাকিগুলো অনুমোদনের আগে বিকাশ অ্যাপে ট্রানজেকশন আইডি মিলিয়ে নিন।")}</p>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !res.data?.length ? <Empty icon="wallet" text={L("Nothing to review.", "দেখার মতো কিছু নেই।")} /> : (
          <div className="list">
            {res.data.map((r) => (
              <button key={r._t + r.id} className="item" onClick={() => { setOpen(r); setNote(r.admin_note ?? ""); }}>
                <span className="item-main"><span className="item-title">{r._who}</span><span className="item-sub">{r._what} · {r._trx || L("no TrxID", "TrxID নেই")} · {when(r.created_at)}</span></span>
                <span className="money">{taka(r.amount)}</span>
                <Badge tone={statusTone(r.status)}>{r._t === "donations" ? L("Donation", "দান") : r._t === "due_payments" ? L("Due", "বকেয়া") : L("Fund", "ফান্ড")}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>
      {open && (
        <Sheet title={`${open._who} · ${taka(open.amount)}`} onClose={() => setOpen(null)}>
          <div className="form">
            <dl className="kv kv-left">
              <dt>{L("For", "উদ্দেশ্য")}</dt><dd>{open._what}</dd>
              <dt>{L("Transaction ID", "ট্রানজেকশন আইডি")}</dt><dd><code>{open._trx || "—"}</code></dd>
              {open._phone && <><dt>{L("Phone", "ফোন")}</dt><dd><a href={`tel:${open._phone}`}>{open._phone}</a></dd></>}
              {open.method && <><dt>{L("Method", "মাধ্যম")}</dt><dd>{open.method}</dd></>}
              {(open.note || open.reason) && <><dt>{L("Their note", "তাদের নোট")}</dt><dd>{open.note || open.reason}</dd></>}
              <dt>{L("Sent", "পাঠানো")}</dt><dd>{when(open.created_at)}</dd>
            </dl>
            <Field label={L("Note (the member sees this if rejected)", "নোট (বাতিল হলে সদস্য দেখবেন)")}><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="sheet-actions">
              {open.status !== "rejected" && <button className="btn btn-danger" onClick={() => decide(open, "rejected")}>{L("Reject", "বাতিল")}</button>}
              <span style={{ flex: 1 }} />
              {open.status !== "approved" && <button className="btn btn-gold" onClick={() => decide(open, "approved")}><Icon name="check" size={18} />{L("Approve", "অনুমোদন")}</button>}
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}

/* ---------- dues: assign, monthly fund, waive ---------- */

function Dues() {
  const { L } = usePrefs();
  const toast = useToast();
  const { session } = useAuth();
  const [filter, setFilter] = useState<"open" | "paid" | "all">("open");
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const res = useData(async () => {
    const [d, members, cfg] = await Promise.all([
      must(supabase.from("member_dues").select("*").order("created_at", { ascending: false }).limit(2000)),
      loadMembers(),
      must(supabase.from("app_settings").select("value").eq("key", "monthly_fund").maybeSingle()),
    ]);
    return { dues: d as Row[], members, cfg: (cfg as Row | null)?.value ?? {} };
  }, []);
  const rows = useMemo(() => {
    const all = res.data?.dues ?? [];
    const f = all.filter((d) => filter === "all" || (filter === "open" ? ["pending", "overdue"].includes(d.status) : ["paid", "waived"].includes(d.status)));
    const s = q.toLowerCase().trim();
    return s ? f.filter((d) => `${res.data!.members.find((m) => m.id === d.member_id)?.full_name} ${d.category_name} ${d.reason}`.toLowerCase().includes(s)) : f;
  }, [res.data, filter, q]);
  const openTotal = (res.data?.dues ?? []).filter((d) => ["pending", "overdue"].includes(d.status)).reduce((s, d) => s + Number(d.amount), 0);

  const generate = async () => {
    const now = new Date();
    const { data, error } = await supabase.rpc("generate_monthly_dues", { _year: now.getFullYear(), _month: now.getMonth() + 1 });
    if (error) { toast(error.message, "bad"); return; }
    toast(Number(data) ? L(`Created ${data} monthly fund dues`, `${data}টি মাসিক ফান্ডের বকেয়া তৈরি হয়েছে`) : L("Nothing new: everyone already has this month's due, or the monthly amount is 0 in Settings.", "নতুন কিছু নেই: সবার এই মাসের বকেয়া আছে, অথবা সেটিংসে মাসিক পরিমাণ ০।"));
    res.reload();
  };
  const setStatus = async (d: Row, status: string) => {
    try { await must(supabase.from("member_dues").update({ status, paid_at: status === "paid" ? new Date().toISOString() : null }).eq("id", d.id)); res.reload(); }
    catch (e) { toast((e as Error).message, "bad"); }
  };
  const amount = Number(res.data?.cfg.amount ?? 0);

  return (
    <>
      <Card title={L("Monthly fund", "মাসিক ফান্ড")} action={<button className="btn btn-ghost btn-sm" onClick={generate}>{L("Create this month's dues now", "এই মাসের বকেয়া এখনই তৈরি করুন")}</button>}>
        <p className="muted small">
          {amount > 0
            ? L(`${taka(amount)} per principal member, due on day ${res.data?.cfg.due_day ?? 10} of each month. Created automatically on the 1st. Late payers lose ${Math.abs(res.data?.cfg.late_points ?? 0)} points${Number(res.data?.cfg.late_fine) ? ` and get a ${taka(res.data?.cfg.late_fine)} fine` : ""}.`,
              `প্রতি প্রিন্সিপাল মেম্বার ${taka(amount)}, প্রতি মাসের ${res.data?.cfg.due_day ?? 10} তারিখের মধ্যে। ১ তারিখে নিজে থেকে তৈরি হয়। দেরি করলে ${Math.abs(res.data?.cfg.late_points ?? 0)} পয়েন্ট কাটবে${Number(res.data?.cfg.late_fine) ? ` আর ${taka(res.data?.cfg.late_fine)} জরিমানা হবে` : ""}।`)
            : L("The monthly amount is 0, so no monthly dues are created. Set it in Settings.", "মাসিক পরিমাণ ০, তাই কোনো মাসিক বকেয়া তৈরি হচ্ছে না। সেটিংসে ঠিক করুন।")}
        </p>
      </Card>
      <div className="toolbar">
        <div className="pill-row">{(["open", "paid", "all"] as const).map((s) => <button key={s} className="chip" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s === "open" ? L("Unpaid", "অপরিশোধিত") : s === "paid" ? L("Paid", "পরিশোধিত") : L("All", "সব")}</button>)}</div>
        <div className="search"><Icon name="search" /><input placeholder={L("Search", "খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button className="btn btn-gold" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{L("Add due", "বকেয়া যোগ")}</button>
      </div>
      <p className="muted small">{L("Unpaid in total:", "মোট অপরিশোধিত:")} <strong className="money">{taka(openTotal)}</strong></p>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !rows.length ? <Empty icon="wallet" text={L("No dues here.", "কোনো বকেয়া নেই।")} /> : (
          <div className="list">
            {rows.map((d) => (
              <div key={d.id} className="item">
                <PersonLine m={res.data!.members.find((m) => m.id === d.member_id)} sub={`${d.category_name || L("Due", "বকেয়া")} ${d.reason ? "· " + d.reason : ""} · ${L("by", "শেষ তারিখ")} ${day(d.deadline)}`} />
                <span className="money">{taka(d.amount)}</span>
                <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                <select className="mini-select" value="" onChange={(e) => e.target.value && setStatus(d, e.target.value)} aria-label={L("Change status", "অবস্থা বদলান")}>
                  <option value="">⋯</option>
                  {d.status !== "paid" && <option value="paid">{L("Mark paid (cash)", "পরিশোধিত (নগদ)")}</option>}
                  {d.status !== "waived" && <option value="waived">{L("Waive", "মাফ করুন")}</option>}
                  {d.status !== "pending" && <option value="pending">{L("Back to unpaid", "অপরিশোধিত করুন")}</option>}
                </select>
              </div>
            ))}
          </div>
        )}
      </Card>
      {adding && res.data && <AddDue members={res.data.members} uid={session?.user.id} onClose={() => setAdding(false)} onSaved={res.reload} />}
    </>
  );
}

function AddDue({ members, uid, onClose, onSaved }: { members: MemberLite[]; uid?: string; onClose: () => void; onSaved: () => void }) {
  const { L } = usePrefs();
  const toast = useToast();
  const cats = useData(async () => (await must(supabase.from("finance_categories").select("*").eq("is_active", true).order("position"))) as Row[], []);
  const [who, setWho] = useState<"one" | "principal" | "all">("one");
  const [member, setMember] = useState<string | null>(null);
  const [cat, setCat] = useState(""); const [amount, setAmount] = useState(""); const [reason, setReason] = useState("");
  const [deadline, setDeadline] = useState(new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const targets = who === "one" ? (member ? [member] : []) : members.filter((m) => isActive(m) && (who === "all" || m.roles.includes("principal_member"))).map((m) => m.id);
  const save = async () => {
    if (!targets.length || !Number(amount)) { toast(L("Choose who and the amount.", "কাকে আর কত টাকা, বাছুন।"), "bad"); return; }
    setBusy(true);
    try {
      const c = cats.data?.find((x) => x.id === cat);
      await must(supabase.from("member_dues").insert(targets.map((id) => ({ member_id: id, category_id: c?.id ?? null, category_name: c?.name ?? "Other", amount: Number(amount), reason, deadline, created_by: uid }))));
      toast(L(`Added ${targets.length} due(s). Members get a notification.`, `${targets.length}টি বকেয়া যোগ হয়েছে। সদস্যরা নোটিফিকেশন পাবেন।`));
      onSaved(); onClose();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  return (
    <Sheet title={L("Add a due", "বকেয়া যোগ করুন")} onClose={onClose}>
      <div className="form">
        <div className="pill-row">
          {([["one", L("One member", "একজন")], ["principal", L("All principal members", "সব প্রিন্সিপাল মেম্বার")], ["all", L("Every active member", "সব সক্রিয় সদস্য")]] as const).map(([k, l]) => <button key={k} className="chip" aria-pressed={who === k} onClick={() => setWho(k)}>{l}</button>)}
        </div>
        {who === "one" && <Field label={L("Member", "সদস্য")}><MemberSelect value={member} onChange={setMember} /></Field>}
        <div className="row2">
          <Field label={L("Category", "ক্যাটাগরি")}><select value={cat} onChange={(e) => { setCat(e.target.value); const c = cats.data?.find((x) => x.id === e.target.value); if (c?.default_amount) setAmount(String(c.default_amount)); }}><option value="">{L("Other", "অন্যান্য")}</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label={L("Amount ৳", "পরিমাণ ৳")}><input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        </div>
        <div className="row2">
          <Field label={L("Reason", "কারণ")}><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Field label={L("Pay by", "শেষ তারিখ")}><input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
        </div>
        <div className="sheet-actions"><span style={{ flex: 1 }} /><button className="btn btn-ghost" onClick={onClose}>{L("Cancel", "বাতিল")}</button><button className="btn btn-gold" onClick={save} disabled={busy}>{L(`Add for ${targets.length}`, `${targets.length} জনের জন্য যোগ`)}</button></div>
      </div>
    </Sheet>
  );
}

function Adjustments() {
  const { L } = usePrefs();
  const { session } = useAuth();
  return (
    <Crud table="funding_adjustments" order={["created_at", false]} noun="adjustment" nounBn="সমন্বয়" searchKeys={["note", "target"]} deletable
      intro={<p className="lead">{L("Record money received outside the app, such as cash. It is added to the received total and the balance. Use a negative amount to correct a mistake. Spending goes under Spending.", "অ্যাপের বাইরে পাওয়া টাকা (যেমন নগদ) লিখুন। এটা মোট প্রাপ্তি আর ব্যালান্সে যোগ হবে। ভুল ঠিক করতে মাইনাস দিন। খরচ লিখুন খরচ ট্যাবে।")}</p>}
      fields={[
        { key: "amount", label: ["Amount ৳ (negative to subtract)", "পরিমাণ ৳ (কমাতে মাইনাস)"], type: "number", required: true, half: true },
        { key: "note", label: ["Why", "কেন"], type: "textarea", required: true },
      ]}
      defaults={{ target: "received" }}
      transform={(p, isNew) => (isNew ? { ...p, created_by: session?.user.id } : p)}
      itemTitle={(r) => r.note} itemSub={(r) => day(r.created_at)} itemSide={(r) => <span className="money">{taka(r.amount)}</span>} />
  );
}

function Telegram() {
  const { L } = usePrefs();
  const res = useData(async () => (await must(supabase.from("telegram_payments").select("*").order("received_at", { ascending: false }).limit(300))) as Row[], []);
  return (
    <>
      <p className="lead">{L("SMS forwarded to the Telegram bot. A matched SMS approved a payment automatically.", "টেলিগ্রাম বটে পাঠানো SMS। মিলে যাওয়া SMS নিজে থেকেই পেমেন্ট অনুমোদন করেছে।")}</p>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !res.data?.length ? <Empty icon="chat" text={L("No SMS yet. Set up the Telegram bot to start.", "এখনো কোনো SMS নেই। শুরু করতে টেলিগ্রাম বট চালু করুন।")} /> : (
          <div className="list">
            {res.data.map((t) => (
              <div key={t.id} className="item">
                <span className="item-main"><span className="item-title">{t.provider} · {t.sender_phone || "—"} · <code>{t.trx_id || "—"}</code></span><span className="item-sub">{when(t.received_at ?? t.created_at)} · {t.raw_message}</span></span>
                <span className="money">{taka(t.amount)}</span>
                <Badge tone={t.matched_at ? "good" : t.parse_status === "failed" ? "bad" : "warn"}>{t.matched_at ? L("Matched", "মিলেছে") : t.parse_status === "failed" ? L("Unreadable", "পড়া যায়নি") : L("Waiting", "অপেক্ষমাণ")}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
