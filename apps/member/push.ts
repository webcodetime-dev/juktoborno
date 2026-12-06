// Push notifications in the member app.
//  * Inside the Android app: the app passes its Firebase token in the address
//    (?jbapp=…&fcm=…&dev=…&np=…&bo=…). We save it for the signed-in member and clean the address.
//  * In a browser (iPhone home-screen app, computer, Android Chrome): standard Web Push.
import { supabase } from "@shared/supabase";

export type NativeInfo = { v: number; fcm: string | null; dev: string; np: boolean; bo: boolean };

const NATIVE_KEYS = ["jbapp", "fcm", "dev", "np", "bo"];

// Runs once, before the router reads the address.
(function captureNative() {
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has("jbapp")) return;
    const info: NativeInfo = {
      v: Number(u.searchParams.get("jbapp")) || 0,
      fcm: u.searchParams.get("fcm"),
      dev: (u.searchParams.get("dev") ?? "").slice(0, 80),
      np: u.searchParams.get("np") !== "0",
      bo: u.searchParams.get("bo") !== "0",
    };
    sessionStorage.setItem("jb-native", JSON.stringify(info));
    for (const k of NATIVE_KEYS) u.searchParams.delete(k);
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  } catch { /* private mode etc. */ }
})();

export function nativeInfo(): NativeInfo | null {
  try { const s = sessionStorage.getItem("jb-native"); return s ? JSON.parse(s) as NativeInfo : null; } catch { return null; }
}

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/i.test(navigator.userAgent);
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const webPushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Phone makers that stop apps in the background unless the member allows it. */
export function brandOf(dev: string): "xiaomi" | "oppo" | "vivo" | "samsung" | "huawei" | "transsion" | "other" {
  const d = dev.toLowerCase();
  if (/xiaomi|redmi|poco/.test(d)) return "xiaomi";
  if (/oppo|realme|oneplus/.test(d)) return "oppo";
  if (/vivo|iqoo/.test(d)) return "vivo";
  if (/samsung/.test(d)) return "samsung";
  if (/huawei|honor/.test(d)) return "huawei";
  if (/infinix|tecno|itel/.test(d)) return "transsion";
  return "other";
}

/** Link that opens a settings screen of the Android app (see PhoneSettings.java). */
export const phoneSettingsLink = (what: "notifications" | "battery" | "autostart") =>
  `intent://settings/${what}#Intent;scheme=juktoborno;package=org.juktoborno.app;end`;

function b64uToBytes(s: string) {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

let vapid: string | null = null;
async function vapidKey(): Promise<string> {
  if (vapid) return vapid;
  const { data, error } = await supabase.rpc("push_public_config");
  if (error || !data?.vapid) throw new Error("push not ready");
  vapid = data.vapid as string;
  return vapid;
}

function webLabel() {
  const ua = navigator.userAgent;
  const os = isIOS() ? "iPhone" : isAndroid() ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : "Computer";
  const br = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser";
  return `${os} · ${br}${isStandalone() ? " (app)" : ""}`;
}

async function saveWebSubscription(sub: PushSubscription) {
  const j = sub.toJSON();
  await supabase.rpc("register_push_device", {
    _kind: "web", _token: sub.endpoint, _p256dh: j.keys?.p256dh ?? null, _auth: j.keys?.auth ?? null,
    _platform: isIOS() ? "ios" : isAndroid() ? "android-web" : "desktop", _label: webLabel(),
  });
}

/** The service worker, or null if it is not running (e.g. it failed to install). */
async function swReady(ms = 4000): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

async function getSubscription(): Promise<PushSubscription | null> {
  if (!webPushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Asks for permission (needs a tap) and subscribes this browser. */
export async function enableWebPush(): Promise<"ok" | "denied" | "unsupported" | "error"> {
  if (!webPushSupported()) return "unsupported";
  try {
    const p = await Notification.requestPermission();
    if (p !== "granted") return "denied";
    const reg = (await swReady()) ?? await navigator.serviceWorker.register("/sw.js").then(() => swReady(8000));
    if (!reg) return "error";
    const key = await vapidKey();
    let sub = await reg.pushManager.getSubscription();
    if (sub) {
      // a subscription made with another key cannot receive our pushes
      const k = sub.options?.applicationServerKey;
      if (k && btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") !== key) { await sub.unsubscribe(); sub = null; }
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    await saveWebSubscription(sub);
    return "ok";
  } catch {
    return "error";
  }
}

/** Every app start, once signed in: keep this phone/browser saved for the member. */
export async function syncPush() {
  const n = nativeInfo();
  if (n) {
    if (n.fcm) await supabase.rpc("register_push_device", { _kind: "fcm", _token: n.fcm, _platform: "android", _label: n.dev });
    // Inside the Android app the phone gets native notifications; a browser subscription here
    // (Chrome shares it with the app) would show every push twice.
    const sub = await getSubscription().catch(() => null);
    if (sub) { await supabase.rpc("unregister_push_device", { _token: sub.endpoint }); await sub.unsubscribe().catch(() => {}); }
    return;
  }
  if (!webPushSupported() || Notification.permission !== "granted") return;
  try {
    const sub = await getSubscription();
    if (sub) await saveWebSubscription(sub);
    else await enableWebPush();
  } catch { /* try again next start */ }
}

export type PushState =
  | { kind: "app"; ok: boolean; token: boolean; np: boolean; bo: boolean; brand: ReturnType<typeof brandOf> }
  | { kind: "web"; ok: boolean; permission: NotificationPermission | "unsupported"; subscribed: boolean; needsHomeScreen: boolean };

export async function pushState(): Promise<PushState> {
  const n = nativeInfo();
  if (n) return { kind: "app", ok: !!n.fcm && n.np, token: !!n.fcm, np: n.np, bo: n.bo, brand: brandOf(n.dev) };
  const needsHomeScreen = isIOS() && !isStandalone();
  if (!webPushSupported()) return { kind: "web", ok: false, permission: "unsupported", subscribed: false, needsHomeScreen };
  const sub = await getSubscription().catch(() => null);
  return { kind: "web", ok: Notification.permission === "granted" && !!sub, permission: Notification.permission, subscribed: !!sub, needsHomeScreen };
}
