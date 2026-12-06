import { useEffect, useState, type ReactNode } from "react";
import { A, navigate, useAuth, usePrefs, useToast } from "@shared/core";
import { supabase } from "@shared/supabase";
import { Card } from "@shared/ui";
import { Icon } from "@shared/icons";
import { brandOf, enableWebPush, isAndroid, isIOS, nativeInfo, phoneSettingsLink, pushState, syncPush, type PushState } from "./push";

/** Saves this phone/browser for the member on every start, and follows clicks on browser notifications. */
export function usePushSync() {
  const { session } = useAuth();
  useEffect(() => {
    if (!session) return;
    void syncPush();
  }, [session?.user.id]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const on = (e: MessageEvent) => { if (e.data?.type === "open" && typeof e.data.url === "string") navigate(new URL(e.data.url).pathname); };
    navigator.serviceWorker.addEventListener("message", on);
    return () => navigator.serviceWorker.removeEventListener("message", on);
  }, []);
}

function usePushState() {
  const [s, setS] = useState<PushState | null>(null);
  const reload = () => { void pushState().then(setS); };
  useEffect(reload, []);
  useEffect(() => {
    const on = () => { if (document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return { s, reload };
}

/** Small reminder on the home page until notifications work on this phone. */
export function PushNudge() {
  const { L } = usePrefs();
  const { s } = usePushState();
  const [hidden, setHidden] = useState(() => Number(localStorage.getItem("jb-nudge-hide") ?? 0) > Date.now());
  if (!s || s.ok || hidden) return null;
  const hide = () => { localStorage.setItem("jb-nudge-hide", String(Date.now() + 3 * 86400_000)); setHidden(true); };
  return (
    <div className="card push-nudge">
      <Icon name="bell" />
      <span className="item-main">
        <span className="item-title">{L("Turn on notifications", "নোটিফিকেশন চালু করুন")}</span>
        <span className="item-sub">{L("So you never miss a message, task or notice.", "যাতে কোনো মেসেজ, টাস্ক বা নোটিস মিস না হয়।")}</span>
      </span>
      <A to="/notification-settings" className="btn btn-gold">{L("Set up", "চালু করুন")}</A>
      <button className="icon-btn" onClick={hide} title={L("Later", "পরে")}><Icon name="x" size={18} /></button>
    </div>
  );
}

const BRAND_STEPS: Record<ReturnType<typeof brandOf>, [string, string]> = {
  xiaomi: ["Settings → Apps → Jukto Borno → Autostart on, and Battery saver → No restrictions.", "Settings → Apps → Jukto Borno → Autostart চালু করুন, আর Battery saver → No restrictions দিন।"],
  oppo: ["Settings → Apps → Jukto Borno → Battery → allow background activity and auto launch.", "Settings → Apps → Jukto Borno → Battery → Allow background activity আর Allow auto launch চালু করুন।"],
  vivo: ["Settings → Battery → Background power consumption → Jukto Borno → Allow. In i Manager, turn Autostart on.", "Settings → Battery → Background power consumption → Jukto Borno → Allow দিন। i Manager-এ Autostart চালু করুন।"],
  samsung: ["Settings → Apps → Jukto Borno → Battery → Unrestricted.", "Settings → Apps → Jukto Borno → Battery → Unrestricted দিন।"],
  huawei: ["Settings → Battery → App launch → Jukto Borno → Manage manually, turn all three on.", "Settings → Battery → App launch → Jukto Borno → Manage manually, তিনটাই চালু করুন।"],
  transsion: ["Phone Master → Auto-start → Jukto Borno on. Settings → Battery → Jukto Borno → No restrictions.", "Phone Master → Auto-start → Jukto Borno চালু করুন। Settings → Battery → Jukto Borno → No restrictions দিন।"],
  other: ["Settings → Apps → Jukto Borno → Battery → Unrestricted.", "Settings → Apps → Jukto Borno → Battery → Unrestricted দিন।"],
};

function Check({ ok, label, children }: { ok: boolean; label: string; children?: ReactNode }) {
  return (
    <div className={`push-check ${ok ? "is-ok" : "is-bad"}`}>
      <span className="push-mark"><Icon name={ok ? "check" : "x"} size={16} /></span>
      <div className="item-main"><span className="item-title">{label}</span>{children}</div>
    </div>
  );
}

export function NotificationSettings() {
  const { L } = usePrefs();
  const toast = useToast();
  const { session } = useAuth();
  const { s, reload } = usePushState();
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<{ status: string; result: string } | null>(null);
  const [devices, setDevices] = useState<{ kind: string; label: string; last_ok_at: string | null }[]>([]);
  const loadDevices = () => { void supabase.from("push_devices").select("kind,label,last_ok_at").eq("user_id", session!.user.id).order("last_seen_at", { ascending: false }).then(({ data }) => setDevices(data ?? [])); };
  useEffect(loadDevices, []);

  const turnOn = async () => {
    setBusy(true);
    const r = await enableWebPush();
    setBusy(false);
    if (r === "ok") { toast(L("Notifications are on", "নোটিফিকেশন চালু হয়েছে")); loadDevices(); }
    else if (r === "denied") toast(L("Notifications are blocked. Allow them in the browser settings.", "নোটিফিকেশন বন্ধ করা আছে। ব্রাউজারের সেটিং থেকে Allow দিন।"), "bad");
    else toast(L("This browser can't get notifications.", "এই ব্রাউজারে নোটিফিকেশন আসবে না।"), "bad");
    reload();
  };

  const sendTest = async () => {
    setBusy(true); setTest(null);
    const { error } = await supabase.rpc("send_test_push");
    if (error) { setBusy(false); toast(error.message.includes("wait") ? L("Wait a few seconds", "কয়েক সেকেন্ড অপেক্ষা করুন") : error.message, "bad"); return; }
    toast(L("Test sent. It should arrive in a few seconds.", "টেস্ট পাঠানো হয়েছে, কয়েক সেকেন্ডের মধ্যে আসার কথা।"));
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const { data } = await supabase.rpc("my_last_test_push");
      if (data && data.status !== "queued" && data.status !== "sending") { setTest(data); break; }
    }
    setBusy(false); loadDevices();
  };

  if (!s) return null;
  const n = nativeInfo();
  return (
    <div className="stack">
      {s.kind === "app" ? (
        <Card title={L("This phone", "এই ফোন")}>
          <div className="stack">
            <Check ok={s.token} label={s.token ? L("Connected for notifications", "নোটিফিকেশনের জন্য যুক্ত") : L("Not connected yet", "এখনো যুক্ত হয়নি")}>
              {!s.token && <span className="item-sub">{L("Close the app and open it again with internet on. If it still shows this, the admin has not finished the Firebase setup yet.", "ইন্টারনেট চালু রেখে অ্যাপটা বন্ধ করে আবার খুলুন। তারপরও এটা দেখালে অ্যাডমিনের Firebase সেটআপ এখনো বাকি।")}</span>}
            </Check>
            <Check ok={s.np} label={s.np ? L("Notifications allowed", "নোটিফিকেশন Allow করা আছে") : L("Notifications are off for this app", "এই অ্যাপের নোটিফিকেশন বন্ধ")}>
              {!s.np && <a className="btn btn-gold" href={phoneSettingsLink("notifications")}>{L("Turn on", "চালু করুন")}</a>}
            </Check>
            <Check ok={s.bo} label={s.bo ? L("Battery saver won't stop it", "ব্যাটারি সেভার অ্যাপ বন্ধ করবে না") : L("Battery saver may stop notifications", "ব্যাটারি সেভার নোটিফিকেশন আটকাতে পারে")}>
              {!s.bo && <a className="btn btn-gold" href={phoneSettingsLink("battery")}>{L("Allow", "Allow দিন")}</a>}
            </Check>
            {s.brand !== "other" && s.brand !== "samsung" && (
              <Check ok={false} label={L("Auto-start (one time)", "অটো-স্টার্ট (একবারই)")}>
                <span className="item-sub">{L(BRAND_STEPS[s.brand][0], BRAND_STEPS[s.brand][1])}</span>
                <a className="btn btn-ghost" href={phoneSettingsLink("autostart")}>{L("Open the setting", "সেটিং খুলুন")}</a>
              </Check>
            )}
            <p className="muted small">{L("After changing a setting, close the app fully and open it again to see the new state.", "সেটিং বদলানোর পর অ্যাপটা পুরো বন্ধ করে আবার খুললে নতুন অবস্থা দেখাবে।")}{n?.dev ? ` (${n.dev})` : ""}</p>
          </div>
        </Card>
      ) : s.needsHomeScreen ? (
        <Card title={L("On iPhone: add the app to your Home Screen first", "iPhone-এ: আগে অ্যাপটা হোম স্ক্রিনে যোগ করুন")}>
          <ol className="push-steps">
            <li>{L("Open app.juktoborno.org in Safari (not inside WhatsApp or Facebook).", "Safari-তে app.juktoborno.org খুলুন (WhatsApp বা Facebook-এর ভেতরে নয়)।")}</li>
            <li>{L("Tap ••• at the bottom right, then Share. On older iOS, tap the Share button (square with an arrow).", "নিচে ডানদিকের ••• চাপুন, তারপর Share। পুরনো iOS-এ নিচের Share বাটন (তীর চিহ্নওয়ালা বাক্স) চাপুন।")}</li>
            <li>{L("Scroll down and tap Add to Home Screen, then Add.", "নিচে স্ক্রল করে Add to Home Screen, তারপর Add চাপুন।")}</li>
            <li>{L("Open Jukto Borno from the new icon and come back to this page.", "নতুন আইকন থেকে Jukto Borno খুলে এই পেজে আবার আসুন।")}</li>
          </ol>
        </Card>
      ) : (
        <>
          {isAndroid() && (
            <Card title={L("Best on Android: the Jukto Borno app", "Android-এ সবচেয়ে ভালো: Jukto Borno অ্যাপ")}>
              <div className="stack">
                <p className="muted">{L("The app gets notifications like WhatsApp does, even when the browser is closed.", "অ্যাপে WhatsApp-এর মতো নোটিফিকেশন আসে, ব্রাউজার বন্ধ থাকলেও।")}</p>
                <a className="btn btn-gold" href="/juktoborno.apk" download="JuktoBorno.apk"><Icon name="external" />{L("Download the Android app", "Android অ্যাপ ডাউনলোড করুন")}</a>
                <p className="muted small">{L("Open the downloaded file. If the phone asks, allow \"Install unknown apps\" for Chrome, then Install.", "ডাউনলোড হওয়া ফাইলটা খুলুন। ফোন জিজ্ঞেস করলে Chrome-এর জন্য \"Install unknown apps\" Allow দিন, তারপর Install চাপুন।")}</p>
              </div>
            </Card>
          )}
          <Card title={L("This browser", "এই ব্রাউজার")}>
            <div className="stack">
              {s.permission === "unsupported" ? (
                <Check ok={false} label={L("This browser can't get notifications", "এই ব্রাউজারে নোটিফিকেশন আসে না")}>
                  {isIOS() && <span className="item-sub">{L("Update the iPhone to iOS 16.4 or newer.", "iPhone-কে iOS 16.4 বা তার পরের ভার্সনে আপডেট করুন।")}</span>}
                </Check>
              ) : s.permission === "denied" ? (
                <Check ok={false} label={L("Notifications are blocked", "নোটিফিকেশন ব্লক করা আছে")}>
                  <span className="item-sub">{L("Tap the lock icon next to the address, or open the browser's site settings, and set Notifications to Allow.", "অ্যাড্রেসের পাশের তালা চিহ্নে চাপুন, বা ব্রাউজারের Site settings-এ গিয়ে Notifications → Allow দিন।")}</span>
                </Check>
              ) : (
                <Check ok={s.ok} label={s.ok ? L("Notifications are on", "নোটিফিকেশন চালু আছে") : L("Notifications are off", "নোটিফিকেশন বন্ধ")}>
                  {!s.ok && <button className="btn btn-gold" onClick={turnOn} disabled={busy}><Icon name="bell" />{L("Turn on notifications", "নোটিফিকেশন চালু করুন")}</button>}
                </Check>
              )}
            </div>
          </Card>
        </>
      )}

      <Card title={L("Check it", "পরীক্ষা করুন")}>
        <div className="stack">
          <button className="btn btn-ghost" onClick={sendTest} disabled={busy}><Icon name="send" />{L("Send me a test notification", "আমাকে একটা টেস্ট নোটিফিকেশন পাঠাও")}</button>
          {test && (
            test.status === "sent" ? <p className="note note-good">{L("Sent to your phone. If you did not see it, check the settings above.", "আপনার ফোনে পাঠানো হয়েছে। না দেখলে ওপরের সেটিংগুলো দেখুন।")}</p>
            : test.status === "no_device" ? <p className="note note-bad">{L("No phone or browser is connected yet. Turn notifications on above first.", "এখনো কোনো ফোন বা ব্রাউজার যুক্ত নেই। আগে ওপরে নোটিফিকেশন চালু করুন।")}</p>
            : <p className="note note-bad">{L("It could not be delivered. Close the app, open it again and try once more.", "পৌঁছানো যায়নি। অ্যাপটা বন্ধ করে আবার খুলে আরেকবার চেষ্টা করুন।")}</p>
          )}
          {!!devices.length && (
            <div className="list">
              {devices.map((d, i) => (
                <div key={i} className="item">
                  <Icon name={d.kind === "fcm" ? "bell" : "globe"} />
                  <span className="item-main">
                    <span className="item-title">{d.kind === "fcm" ? L("Android app", "Android অ্যাপ") : L("Browser", "ব্রাউজার")} · {d.label}</span>
                    <span className="item-sub">{d.last_ok_at ? L(`Last delivered ${new Date(d.last_ok_at).toLocaleString()}`, `শেষ পৌঁছেছে ${new Date(d.last_ok_at).toLocaleString("bn-BD")}`) : L("Nothing delivered yet", "এখনো কিছু পৌঁছায়নি")}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
