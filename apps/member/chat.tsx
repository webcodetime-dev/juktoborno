import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { supabase } from "@shared/supabase";
import { A, navigate, useAuth, useData, usePrefs, useToast } from "@shared/core";
import { Avatar, Empty, Failed, Loading, Sheet, shrinkImage } from "@shared/ui";
import { Icon } from "@shared/icons";
import { fmtDate } from "@shared/format";

export interface DirMember { id: string; full_name: string; avatar_url: string | null; position: string; member_id: string | null; roles: string[] }
interface InboxRow { conversation_id: string; type: "direct" | "group"; title: string; avatar_url: string | null; last_message_at: string; last_body: string | null; unread: number; other_user: string | null }
interface Msg { id: string; conversation_id: string; sender_id: string | null; body: string; attachments: Att[]; created_at: string; deleted_at: string | null; edited_at: string | null }
/** A chat attachment. New files live on Cloudflare R2 (key); early ones were in the Supabase "chat" bucket (path). */
interface Att { key?: string; path?: string; name: string; type: string; size: number }

const FILES = "https://files.juktoborno.org";
const MAX_FILE = 10 * 1024 * 1024;
const KEEP_DAYS = 180;
const signed = new Map<string, { url: string; exp: number }>();

async function token() { return (await supabase.auth.getSession()).data.session?.access_token ?? ""; }

/** A short-lived link to open a chat file, from the files worker (checks the viewer is in the chat). */
async function fileUrl(conv: string, a: Att): Promise<string | null> {
  if (a.path) return (await supabase.storage.from("chat").createSignedUrl(a.path, 3600)).data?.signedUrl ?? null;
  if (!a.key) return null;
  const hit = signed.get(a.key);
  if (hit && hit.exp > Date.now() + 60_000) return hit.url;
  const r = await fetch(`${FILES}/sign`, { method: "POST", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: JSON.stringify({ conv, keys: [a.key] }) });
  if (!r.ok) return null;
  const url = (await r.json()).urls?.[a.key] as string | undefined;
  if (url) signed.set(a.key, { url, exp: Date.now() + 55 * 60_000 });
  return url ?? null;
}

let dirCache: Promise<DirMember[]> | null = null;
export function loadDirectory(force = false) {
  if (!dirCache || force) dirCache = Promise.resolve(supabase.rpc("get_member_directory")).then(({ data, error }) => { if (error) throw error; return (data ?? []) as DirMember[]; });
  return dirCache;
}

let dmCache: Promise<boolean> | null = null;
/** Whether the admin lets me start direct chats. */
export function loadDmAccess(force = false) {
  if (!dmCache || force) dmCache = Promise.resolve(supabase.rpc("my_dm_access")).then(({ data }) => !!data);
  return dmCache;
}

function timeLabel(iso: string, lang: "en" | "bn") {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { hour: "numeric", minute: "2-digit" }).format(d);
  return fmtDate(iso, lang, { day: "numeric", month: "short" });
}

/** Unread total for the tab badge, kept live. */
export function useUnread() {
  const { session } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!session) return;
    const load = () => supabase.rpc("get_inbox").then(({ data }) => setN(((data ?? []) as InboxRow[]).reduce((s, r) => s + Number(r.unread), 0)));
    void load();
    const ch = supabase.channel("unread").on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, load).subscribe();
    window.addEventListener("jb:read", load);
    return () => { void supabase.removeChannel(ch); window.removeEventListener("jb:read", load); };
  }, [session]);
  return n;
}

export function Inbox() {
  const { L, lang } = usePrefs();
  const inbox = useData(async () => {
    const [{ data, error }, dir, dm] = await Promise.all([supabase.rpc("get_inbox"), loadDirectory(), loadDmAccess(true)]);
    if (error) throw error;
    return { rows: (data ?? []) as InboxRow[], dir, dm };
  });
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => {
    const ch = supabase.channel("inbox").on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => inbox.reload()).subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rows = useMemo(() => {
    if (!inbox.data) return [];
    return inbox.data.rows.map((r) => {
      const other = r.other_user ? inbox.data!.dir.find((m) => m.id === r.other_user) : undefined;
      return { ...r, name: r.type === "group" ? r.title : other?.full_name || L("Member", "সদস্য"), avatar: r.type === "group" ? r.avatar_url : other?.avatar_url ?? null, sub: other?.position };
    }).filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  }, [inbox.data, q, L]);

  return (
    <div className="stack">
      <div className="search"><Icon name="search" /><input placeholder={L("Search chats", "চ্যাট খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {inbox.loading && !inbox.data ? <Loading /> : inbox.error ? <Failed onRetry={inbox.reload} /> : rows.length === 0 ? (
        inbox.data?.dm
          ? <Empty icon="chat" text={L("No chats yet. Start one with a team member.", "এখনো কোনো চ্যাট নেই। টিমের কারো সাথে শুরু করুন।")} action={<button className="btn btn-gold" onClick={() => setPicking(true)}>{L("New chat", "নতুন চ্যাট")}</button>} />
          : <Empty icon="chat" text={L("No chats yet. Groups the admin adds you to show here.", "এখনো কোনো চ্যাট নেই। অ্যাডমিন যে গ্রুপে যোগ করবেন সেগুলো এখানে দেখাবে।")} />
      ) : (
        <div className="card list chat-list">
          {rows.map((r) => (
            <A key={r.conversation_id} to={`/chat/${r.conversation_id}`} className="item">
              {r.type === "group" ? <span className="avatar group-av" style={{ width: 46, height: 46 }}><Icon name="group" /></span> : <Avatar name={r.name} src={r.avatar} size={46} />}
              <span className="item-main">
                <span className="item-title">{r.name}</span>
                <span className="item-sub">{r.last_body || (r.type === "group" ? L("Group", "গ্রুপ") : r.sub)}</span>
              </span>
              <span className="chat-meta">
                <span className="small muted">{timeLabel(r.last_message_at, lang)}</span>
                {Number(r.unread) > 0 && <span className="unread">{r.unread}</span>}
              </span>
            </A>
          ))}
        </div>
      )}
      {inbox.data?.dm && <button className="fab" onClick={() => setPicking(true)} aria-label={L("New chat", "নতুন চ্যাট")}><Icon name="plus" size={24} /></button>}
      {picking && <MemberPicker onClose={() => setPicking(false)} />}
    </div>
  );
}

function MemberPicker({ onClose }: { onClose: () => void }) {
  const { L } = usePrefs();
  const { session } = useAuth();
  const toast = useToast();
  const dir = useData(() => loadDirectory());
  const [q, setQ] = useState("");
  const start = async (id: string) => {
    const { data, error } = await supabase.rpc("start_direct_chat", { _other: id });
    if (error) {
      toast(/no_dm_access/.test(error.message) ? L("You need the admin's permission to message members directly.", "সরাসরি মেসেজ করতে অ্যাডমিনের অনুমতি লাগবে।") : L("Could not start chat.", "চ্যাট শুরু করা যায়নি।"), "bad");
      return;
    }
    onClose();
    navigate(`/chat/${data}`);
  };
  const list = (dir.data ?? []).filter((m) => m.id !== session?.user.id && (!q || `${m.full_name} ${m.position}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Sheet title={L("New chat", "নতুন চ্যাট")} onClose={onClose}>
      <div className="stack">
        <div className="search"><Icon name="search" /><input autoFocus placeholder={L("Search members", "সদস্য খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {dir.loading ? <Loading /> : (
          <div className="list">
            {list.map((m) => (
              <button key={m.id} className="item" onClick={() => start(m.id)}>
                <Avatar name={m.full_name} src={m.avatar_url} />
                <span className="item-main"><span className="item-title">{m.full_name || L("Member", "সদস্য")}</span><span className="item-sub">{m.position || m.member_id}</span></span>
              </button>
            ))}
            {list.length === 0 && <Empty icon="user" text={L("No members found.", "কোনো সদস্য পাওয়া যায়নি।")} />}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function Attachment({ a, mine, conv, at }: { a: Att; mine: boolean; conv: string; at: string }) {
  const { L } = usePrefs();
  const [url, setUrl] = useState<string | null>(null);
  const expired = Date.now() - new Date(at).getTime() > KEEP_DAYS * 864e5;
  useEffect(() => { if (!expired) void fileUrl(conv, a).then(setUrl); }, [a.key, a.path, conv, expired]);
  if (expired) return <span className={`msg-file gone ${mine ? "mine" : ""}`}><Icon name="clip" size={16} />{L("File removed after 6 months", "৬ মাস পর ফাইলটি মুছে গেছে")}</span>;
  if (a.type.startsWith("image/")) return url ? <a href={url} target="_blank" rel="noopener noreferrer"><img className="msg-img" src={url} alt={a.name} /></a> : <div className="msg-img ph" />;
  return <a className={`msg-file ${mine ? "mine" : ""}`} href={url ?? undefined} target="_blank" rel="noopener noreferrer"><Icon name="clip" size={16} />{a.name}</a>;
}

export function Conversation({ id }: { id: string }) {
  const { L, lang } = usePrefs();
  const { session, has } = useAuth();
  const toast = useToast();
  const me = session!.user.id;
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const meta = useData(async () => {
    const [conv, members, dir] = await Promise.all([
      supabase.from("conversations").select("id,type,title,description,only_admins_post").eq("id", id).maybeSingle(),
      supabase.from("conversation_members").select("user_id,role").eq("conversation_id", id),
      loadDirectory(),
    ]);
    if (conv.error) throw conv.error;
    const post = conv.data ? await supabase.rpc("can_post", { _cid: id, _uid: me }).then((r) => r.data !== false) : false;
    return { conv: conv.data as { id: string; type: string; title: string; description: string; only_admins_post: boolean } | null, members: (members.data ?? []) as { user_id: string; role: string }[], dir, post };
  }, [id]);

  const markRead = () => supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", id).eq("user_id", me).then(() => window.dispatchEvent(new Event("jb:read")));

  useEffect(() => {
    setMsgs(null);
    supabase.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: false }).limit(80)
      .then(({ data }) => { setMsgs(((data ?? []) as Msg[]).reverse()); void markRead(); });
    const ch = supabase.channel(`conv-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => {
        setMsgs((m) => (m && !m.some((x) => x.id === (p.new as Msg).id) ? [...m, p.new as Msg] : m));
        void markRead();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => {
        setMsgs((m) => m?.map((x) => (x.id === (p.new as Msg).id ? (p.new as Msg) : x)) ?? m);
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs?.length]);

  const person = (uid: string | null) => meta.data?.dir.find((m) => m.id === uid);
  const conv = meta.data?.conv;
  const other = conv?.type === "direct" ? meta.data?.members.find((m) => m.user_id !== me) : undefined;
  const title = conv?.type === "group" ? conv.title : person(other?.user_id ?? null)?.full_name || L("Chat", "চ্যাট");
  const myRole = meta.data?.members.find((m) => m.user_id === me)?.role;
  const canPost = conv ? (!conv.only_admins_post || myRole === "admin" || has("admin")) && meta.data?.post !== false : false;

  const send = async (e?: FormEvent, atts: Att[] = []) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body && atts.length === 0) return;
    setSending(true);
    const { data, error } = await supabase.from("messages").insert({ conversation_id: id, sender_id: me, body, attachments: atts }).select().single();
    setSending(false);
    if (error) { toast(L("Message not sent.", "মেসেজ যায়নি।"), "bad"); return; }
    setText("");
    setMsgs((m) => (m && !m.some((x) => x.id === data.id) ? [...m, data as Msg] : m));
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setSending(true);
    const atts: Att[] = [];
    for (const f of Array.from(files).slice(0, 5)) {
      const isImg = f.type.startsWith("image/");
      if (!isImg && f.size > MAX_FILE) { toast(L(`${f.name} is over 10 MB. Share big videos as a YouTube or Google Drive link.`, `${f.name} ১০ MB-এর বেশি। বড় ভিডিও YouTube বা Google Drive লিংক হিসেবে দিন।`), "bad"); continue; }
      const blob = isImg ? await shrinkImage(f) : f;
      if (blob.size > MAX_FILE) { toast(L(`${f.name} is over 10 MB.`, `${f.name} ১০ MB-এর বেশি।`), "bad"); continue; }
      const name = isImg && f.type !== "image/gif" && blob.type === "image/webp" ? f.name.replace(/\.\w+$/, "") + ".webp" : f.name;
      const type = blob.type || f.type || "application/octet-stream";
      try {
        let r: Response | null = null;
        try { r = await fetch(`${FILES}/upload?conv=${id}&name=${encodeURIComponent(name)}`, { method: "POST", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": type }, body: blob }); } catch { r = null; }
        if (r?.ok) {
          const { key } = await r.json();
          atts.push({ key, name, type, size: blob.size });
        } else if (!r || r.status === 404 || r.status >= 500 || !r.headers.get("Content-Type")?.includes("json")) {
          // File server not available yet: keep the file in the Supabase chat bucket instead.
          const path = `${id}/${crypto.randomUUID()}-${name.replace(/[^\w.\-]+/g, "_")}`;
          const { error } = await supabase.storage.from("chat").upload(path, blob, { contentType: type });
          if (error) throw new Error(error.message);
          atts.push({ path, name, type, size: blob.size });
        } else {
          throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
        }
      } catch (err) { toast(L(`Could not send ${f.name}: ${(err as Error).message}`, `${f.name} পাঠানো যায়নি: ${(err as Error).message}`), "bad"); }
    }
    setSending(false);
    if (atts.length) await send(undefined, atts);
  };
  const remove = async (m: Msg) => {
    await supabase.from("messages").update({ deleted_at: new Date().toISOString(), body: "", attachments: [] }).eq("id", m.id);
  };

  let lastDay = "";
  return (
    <div className="conv">
      <header className="topbar conv-top">
        <A to="/chat" className="icon-btn" title={L("Back", "ফিরে যান")}><Icon name="back" /></A>
        <button className="conv-title" onClick={() => setShowInfo(true)}>
          {conv?.type === "group" ? <span className="avatar group-av" style={{ width: 36, height: 36 }}><Icon name="group" size={18} /></span> : <Avatar name={title} src={person(other?.user_id ?? null)?.avatar_url} size={36} />}
          <span><strong>{title}</strong><small className="muted">{conv?.type === "group" ? `${meta.data?.members.length ?? ""} ${L("members", "জন সদস্য")}` : person(other?.user_id ?? null)?.position}</small></span>
        </button>
      </header>
      <div className="msgs">
        {msgs === null ? <Loading /> : msgs.length === 0 ? <Empty icon="chat" text={L("Say hello.", "কথা শুরু করুন।")} /> : msgs.map((m, i) => {
          const mine = m.sender_id === me;
          const day = fmtDate(m.created_at, lang, { weekday: "long", day: "numeric", month: "long" });
          const showDay = day !== lastDay; lastDay = day;
          const prev = msgs[i - 1];
          const grouped = prev && prev.sender_id === m.sender_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60e3 && !showDay;
          const who = person(m.sender_id);
          return (
            <div key={m.id}>
              {showDay && <div className="day"><span>{day}</span></div>}
              <div className={`msg ${mine ? "mine" : ""} ${grouped ? "grouped" : ""}`}>
                {!mine && conv?.type === "group" && !grouped && <Avatar name={who?.full_name || "?"} src={who?.avatar_url} size={28} />}
                <div className="bubble">
                  {!mine && conv?.type === "group" && !grouped && <span className="who">{who?.full_name || L("Member", "সদস্য")}</span>}
                  {m.deleted_at ? <em className="muted">{L("Message removed", "মেসেজ মুছে ফেলা হয়েছে")}</em> : (
                    <>
                      {m.attachments?.map((a) => <Attachment key={a.key ?? a.path} a={a} mine={mine} conv={id} at={m.created_at} />)}
                      {m.body && <p>{m.body}</p>}
                    </>
                  )}
                  <span className="time">{new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { hour: "numeric", minute: "2-digit" }).format(new Date(m.created_at))}</span>
                </div>
                {mine && !m.deleted_at && <button className="msg-del" onClick={() => remove(m)} aria-label={L("Delete message", "মেসেজ মুছুন")} title={L("Delete", "মুছুন")}><Icon name="trash" size={14} /></button>}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      {meta.data && !conv ? <Failed /> : canPost ? (
        <form className="composer" onSubmit={send}>
          <input ref={fileRef} type="file" multiple hidden onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
          <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()} aria-label={L("Attach file", "ফাইল যুক্ত করুন")}><Icon name="clip" /></button>
          <textarea rows={1} value={text} placeholder={L("Write a message", "মেসেজ লিখুন")} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 900px)").matches) { e.preventDefault(); void send(); } }} />
          <button className="send" disabled={sending || !text.trim()} aria-label={L("Send", "পাঠান")}><Icon name="send" /></button>
        </form>
      ) : conv && <p className="composer muted small">{conv.type === "direct"
        ? L("Direct messages are turned off for this chat by the admin. You can still read it.", "অ্যাডমিন এই চ্যাটে সরাসরি মেসেজ বন্ধ রেখেছেন। আগের মেসেজগুলো পড়তে পারবেন।")
        : L("Only group admins can post here.", "এই গ্রুপে শুধু অ্যাডমিনরা লিখতে পারেন।")}</p>}
      {showInfo && meta.data && conv && (
        <Sheet title={conv.type === "group" ? conv.title : title} onClose={() => setShowInfo(false)}>
          <div className="stack">
            {conv.description && <p>{conv.description}</p>}
            <div className="list">
              {meta.data.members.map((m) => {
                const p = person(m.user_id);
                return (
                  <div key={m.user_id} className="item">
                    <Avatar name={p?.full_name || "?"} src={p?.avatar_url} />
                    <span className="item-main"><span className="item-title">{p?.full_name || L("Member", "সদস্য")}{m.user_id === me && ` (${L("you", "আপনি")})`}</span><span className="item-sub">{p?.position}</span></span>
                    {m.role === "admin" && <span className="badge badge-gold">{L("Admin", "অ্যাডমিন")}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
