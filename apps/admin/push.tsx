import { useMemo, useState } from "react";
import { useData, usePrefs, useToast } from "@shared/core";
import { supabase, must } from "@shared/supabase";
import { Avatar, Badge, Card, Empty, Failed, Loading } from "@shared/ui";
import { Icon } from "@shared/icons";
import { relTime } from "@shared/format";

type Status = { service_account: boolean; service_project: string | null; android: boolean; android_project: string | null; vapid: boolean; queued: number; sent_24h: number; failed_24h: number };
type Dev = { user_id: string; full_name: string; avatar_url: string | null; member_id: string | null; position: string; android: number; web: number; last_ok_at: string | null; last_seen_at: string | null; last_error: string };
type Log = { id: number; user_id: string; title: string; source: string; status: string; result: string; created_at: string };

const ERRORS: Record<string, [string, string]> = {
  not_service_account: ["This is not the service account key file. Use Project settings → Service accounts → Generate new private key.", "এটা সার্ভিস অ্যাকাউন্টের কি ফাইল নয়। Project settings → Service accounts → Generate new private key থেকে নামান।"],
  no_android_app: ["This google-services.json has no Android app named org.juktoborno.app.", "এই google-services.json-এ org.juktoborno.app নামের Android অ্যাপ নেই।"],
  bad_google_services: ["This google-services.json looks incomplete. Download it again.", "google-services.json ফাইলটা অসম্পূর্ণ মনে হচ্ছে। আবার ডাউনলোড করুন।"],
};

/** Admin: connect Firebase, see whose phones get notifications, and what was sent. */
export function PushAdmin() {
  const { L, lang } = usePrefs();
  const toast = useToast();
  const status = useData(async () => (await must(supabase.rpc("admin_push_status"))) as Status, []);
  const devs = useData(async () => (await must(supabase.rpc("admin_push_devices"))) as Dev[], []);
  const log = useData(async () => (await must(supabase.from("push_queue").select("id,user_id,title,source,status,result,created_at").order("id", { ascending: false }).limit(40))) as Log[], []);
  const [filter, setFilter] = useState<"all" | "none">("all");
  const [busy, setBusy] = useState(false);
  const names = useMemo(() => new Map((devs.data ?? []).map((d) => [d.user_id, d.full_name])), [devs.data]);

  const upload = async (key: "fcm_service_account" | "android", file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      let json: unknown;
      try { json = JSON.parse(await file.text()); } catch { throw new Error(L("This is not a JSON file.", "এটা JSON ফাইল নয়।")); }
      const { error } = await supabase.rpc("admin_set_push_config", { _key: key, _value: json });
      if (error) { const e = ERRORS[error.message]; throw new Error(e ? L(e[0], e[1]) : error.message); }
      toast(L("Saved", "সেভ হয়েছে"));
      status.reload();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };

  if (status.loading && !status.data) return <Loading />;
  if (status.error) return <Failed onRetry={status.reload} />;
  const s = status.data!;
  const ready = s.service_account && s.android;
  const mismatch = ready && s.service_project !== s.android_project;
  const list = (devs.data ?? []).filter((d) => filter === "all" || d.android + d.web === 0);
  const withDevice = (devs.data ?? []).filter((d) => d.android + d.web > 0).length;

  return (
    <div className="stack">
      <div className="grid2">
        <Card title={L("Android app notifications (Firebase)", "Android অ্যাপের নোটিফিকেশন (Firebase)")}>
          <div className="stack">
            <div className="push-status">
              <Badge tone={s.android ? "good" : "warn"}>{s.android ? `✓ google-services.json · ${s.android_project}` : L("google-services.json missing", "google-services.json বাকি")}</Badge>
              <Badge tone={s.service_account ? "good" : "warn"}>{s.service_account ? `✓ ${L("Service account", "সার্ভিস অ্যাকাউন্ট")} · ${s.service_project}` : L("Service account key missing", "সার্ভিস অ্যাকাউন্ট কি বাকি")}</Badge>
            </div>
            {mismatch && <p className="note note-bad">{L("The two files are from different Firebase projects. Use files from the same project.", "দুটো ফাইল আলাদা Firebase প্রজেক্টের। একই প্রজেক্টের ফাইল দিন।")}</p>}
            {ready && !mismatch && <p className="note note-good">{L("Firebase is connected. Members' Android apps pick it up the next time they open the app.", "Firebase যুক্ত হয়েছে। মেম্বাররা পরেরবার অ্যাপ খুললেই এটা চালু হয়ে যাবে।")}</p>}
            {!ready && (
              <ol className="push-steps">
                <li>{L("Open console.firebase.google.com with the organisation's Gmail and create a project (Google Analytics can be off). It is free.", "সংগঠনের Gmail দিয়ে console.firebase.google.com খুলে একটা প্রজেক্ট বানান (Google Analytics বন্ধ রাখতে পারেন)। এটা ফ্রি।")}</li>
                <li>{L("Add app → Android. Package name: org.juktoborno.app → Register app → download google-services.json. Skip the other steps.", "Add app → Android। Package name: org.juktoborno.app → Register app → google-services.json ডাউনলোড করুন। বাকি ধাপ Skip করুন।")}</li>
                <li>{L("Gear icon → Project settings → Service accounts → Generate new private key → Generate key. A second JSON file downloads.", "গিয়ার চিহ্ন → Project settings → Service accounts → Generate new private key → Generate key। আরেকটা JSON ফাইল ডাউনলোড হবে।")}</li>
                <li>{L("Upload both files below. Keep the key file private and delete it from the phone afterwards.", "দুটো ফাইল নিচে আপলোড করুন। কি ফাইলটা কাউকে দেবেন না, আপলোডের পর ফোন থেকে মুছে ফেলুন।")}</li>
              </ol>
            )}
            <div className="push-uploads">
              <label className={`btn ${s.android ? "btn-ghost" : "btn-gold"}`}>
                <Icon name="clip" />{s.android ? L("Replace google-services.json", "google-services.json বদলান") : L("Upload google-services.json", "google-services.json আপলোড")}
                <input type="file" accept=".json,application/json" hidden disabled={busy} onChange={(e) => { void upload("android", e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              <label className={`btn ${s.service_account ? "btn-ghost" : "btn-gold"}`}>
                <Icon name="shield" />{s.service_account ? L("Replace service account key", "সার্ভিস অ্যাকাউন্ট কি বদলান") : L("Upload service account key", "সার্ভিস অ্যাকাউন্ট কি আপলোড")}
                <input type="file" accept=".json,application/json" hidden disabled={busy} onChange={(e) => { void upload("fcm_service_account", e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            <p className="muted small">{L("The key is stored where only the server can read it. Nobody can see or download it from here.", "কি-টা এমন জায়গায় রাখা হয় যেখান থেকে শুধু সার্ভার পড়তে পারে। এখান থেকে কেউ দেখতে বা নামাতে পারবে না।")}</p>
          </div>
        </Card>
        <Card title={L("Last 24 hours", "গত ২৪ ঘণ্টা")}>
          <div className="push-stats">
            <div><strong>{s.sent_24h}</strong><span>{L("delivered", "পৌঁছেছে")}</span></div>
            <div><strong>{s.failed_24h}</strong><span>{L("not delivered", "পৌঁছায়নি")}</span></div>
            <div><strong>{withDevice}/{devs.data?.length ?? 0}</strong><span>{L("members with a device", "মেম্বারের ডিভাইস যুক্ত")}</span></div>
          </div>
          <p className="muted small">{L("Browser notifications (iPhone home-screen app, computers) work already; they don't need Firebase.", "ব্রাউজারের নোটিফিকেশন (iPhone হোম স্ক্রিন অ্যাপ, কম্পিউটার) এখনই কাজ করে, এর জন্য Firebase লাগে না।")}</p>
        </Card>
      </div>

      <Card title={L("Members' phones", "মেম্বারদের ফোন")} action={
        <div className="pill-row">
          <button className="chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>{L("All", "সবাই")}</button>
          <button className="chip" aria-pressed={filter === "none"} onClick={() => setFilter("none")}>{L("Not connected", "যুক্ত নয়")}</button>
        </div>}>
        {devs.loading && !devs.data ? <Loading /> : !list.length ? <Empty icon="bell" text={L("Everyone is connected.", "সবাই যুক্ত আছে।")} /> : (
          <div className="list">{list.map((d) => (
            <div key={d.user_id} className="item">
              <Avatar name={d.full_name} src={d.avatar_url} size={36} />
              <span className="item-main">
                <span className="item-title">{d.full_name} {d.member_id && <span className="muted small">· {d.member_id}</span>}</span>
                <span className="item-sub">
                  {d.android + d.web === 0 ? L("No phone or browser connected", "কোনো ফোন বা ব্রাউজার যুক্ত নেই")
                    : d.last_ok_at ? L(`Last delivered ${relTime(d.last_ok_at, lang)}`, `শেষ পৌঁছেছে ${relTime(d.last_ok_at, lang)}`) : L("Connected, nothing delivered yet", "যুক্ত, এখনো কিছু পৌঁছায়নি")}
                  {d.last_error && <> · <span className="bad-text">{d.last_error.slice(0, 60)}</span></>}
                </span>
              </span>
              {d.android > 0 && <Badge tone="good">Android</Badge>}
              {d.web > 0 && <Badge tone="plain">{L("Browser", "ব্রাউজার")}</Badge>}
            </div>
          ))}</div>
        )}
      </Card>

      <Card title={L("Recently sent", "সম্প্রতি পাঠানো")}>
        {log.loading && !log.data ? <Loading /> : !log.data?.length ? <Empty icon="send" text={L("Nothing sent yet.", "এখনো কিছু পাঠানো হয়নি।")} /> : (
          <div className="list">{log.data.map((x) => (
            <div key={x.id} className="item">
              <span className="item-main">
                <span className="item-title">{x.title}</span>
                <span className="item-sub">{names.get(x.user_id) ?? "—"} · {relTime(x.created_at, lang)}{x.result && x.status !== "sent" ? ` · ${x.result.slice(0, 80)}` : ""}</span>
              </span>
              <Badge tone={x.status === "sent" ? "good" : x.status === "queued" || x.status === "sending" ? "plain" : "bad"}>
                {({ sent: L("Delivered", "পৌঁছেছে"), queued: L("Waiting", "অপেক্ষায়"), sending: L("Sending", "যাচ্ছে"), failed: L("Failed", "ব্যর্থ"), no_device: L("No device", "ডিভাইস নেই") } as Record<string, string>)[x.status] ?? x.status}
              </Badge>
            </div>
          ))}</div>
        )}
      </Card>
    </div>
  );
}
