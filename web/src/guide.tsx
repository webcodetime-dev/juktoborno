import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "./i18n";
import { api } from "./lib/api";
import logoSmall from "./assets/logo-small.webp";
import "./invite.css";
import "./guide.css";

/* Guide for people thinking about joining as a principal member: juktoborno.org/guide
   Opened from an invite message as /guide?i=<invite token>, it ends with a button to that form.
   Written to be glanced at, not read: short lines, numbers and icons. */

const UNIVERSAL: { icon: ReactNode; what: string; plus: string; minus: string }[] = [
  { icon: <IcMeet />, what: "সংঘের মিটিংয়ে উপস্থিত থাকা", plus: "+২", minus: "−২" },
  { icon: <IcFlag />, what: "সংঘের যেকোনো প্রোগ্রামে উপস্থিত থাকা", plus: "+১", minus: "−১" },
  { icon: <IcFb />, what: "ফেসবুক পেইজের পোস্টে রিয়েক্ট আর কমেন্ট", plus: "+১", minus: "−১" },
  { icon: <IcIg />, what: "ইনস্টাগ্রাম পোস্টে রিয়েক্ট-কমেন্ট, WhatsApp চ্যানেলে রিয়েক্ট", plus: "+১", minus: "−১" },
  { icon: <IcBell />, what: "গ্রুপের নোটিশ মেসেজে রিয়েক্ট", plus: "+১", minus: "−১" },
  { icon: <IcPoll />, what: "@All দিয়ে পোল বা প্রশ্ন দিলে মতামত দেওয়া", plus: "+১", minus: "−১" },
  { icon: <IcStar />, what: "স্পেশাল দায়িত্ব সময়মতো করা (বই কালেক্ট, সদস্য বাড়ানো)", plus: "+১", minus: "−১" },
  { icon: <IcTaka />, what: "মাসিক ফান্ড আর ইভেন্টের ফান্ড সময়মতো দেওয়া", plus: "+১", minus: "−১" },
];

export default function GuidePage() {
  const { lang, setLang } = useI18n();
  const token = new URLSearchParams(location.search).get("i") ?? "";
  const formUrl = /^[A-Za-z0-9_-]{16,64}$/.test(token) ? `/invite/${token}` : "";
  const [photos, setPhotos] = useState<string[]>([]);

  useEffect(() => {
    document.title = "যুক্তবর্ণ সংঘে যোগ দেওয়ার আগে · Jukto Borno";
    api.photoStrip().then((p) => setPhotos(p.slice(0, 6))).catch(() => {});
    if (lang !== "bn") setLang("bn");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="iv gd" lang="bn">
      <header className="iv-top">
        <a href="/" className="iv-brand"><img src={logoSmall} alt="" width={36} height={36} /><span>Jukto Borno <small>যুক্তবর্ণ সংঘ</small></span></a>
        {formUrl && <a className="gd-topcta" href={formUrl}>ফর্মে যান</a>}
      </header>

      <section className="gd-hero">
        <p className="gd-kicker">৩ মিনিটে জেনে নিন</p>
        <h1><span className="iv-art">যুক্তবর্ণ সংঘে</span> যোগ দেওয়ার আগে</h1>
        <p className="gd-lead">আমরা কী করি, একজন প্রিন্সিপাল মেম্বারের কাজ কী, আর আমাদের নিয়মগুলো কী, সব এক জায়গায়।</p>
        <ol className="gd-map" aria-label="এই পেজে যা আছে">
          <li><a href="#what"><IcHeart />আমরা কী করি</a></li>
          <li><a href="#role"><IcBadge />আপনার কাজ</a></li>
          <li><a href="#points"><IcTrophy />পয়েন্ট ও পুরস্কার</a></li>
          <li><a href="#money"><IcTaka />ফান্ড</a></li>
          <li><a href="#rules"><IcShield />নিয়ম</a></li>
        </ol>
      </section>

      <section className="gd-sec" id="what">
        <h2><span>১</span>আমরা কী করি</h2>
        <p className="gd-sub">২০২৪ সালের সেপ্টেম্বর থেকে ২২টি প্রোগ্রাম করেছি। সবাই মিলে টাকা জমিয়ে, নিজেরা গিয়ে কাজগুলো করি।</p>
        <div className="gd-cards">
          <Card icon={<IcWave />} title="বন্যায় ত্রাণ" text="বন্যার্ত পরিবারের কাছে ত্রাণ পৌঁছে দেওয়া।" />
          <Card icon={<IcBlanket />} title="শীতবস্ত্র বিতরণ" text="শীতার্ত মানুষের হাতে কম্বল তুলে দেওয়া।" />
          <Card icon={<IcMoon />} title="রমজানের আয়োজন" text="রমজানে অসহায় পরিবারের জন্য খাবার।" />
          <Card icon={<IcBook />} title="আরও অনেক কিছু" text="বই সংগ্রহ আর যখন যেখানে সাহায্য দরকার।" />
        </div>
        {photos.length > 0 && (
          <div className="gd-photos" aria-label="আমাদের কিছু আয়োজনের ছবি">
            {photos.map((p) => <img key={p} src={p} alt="" loading="lazy" />)}
          </div>
        )}
      </section>

      <section className="gd-sec" id="role">
        <h2><span>২</span>প্রিন্সিপাল মেম্বার হলে আপনার কাজ</h2>
        <div className="gd-steps">
          <Step n="ক" title="একটা পদ পাবেন" text="যেমন অর্গানাইজিং সেক্রেটারি, এডিটর, ফটোগ্রাফার। প্রতিটা পদের নিজস্ব দায়িত্ব আছে।" />
          <Step n="খ" title="পদের দায়িত্ব পালন করবেন" text="কোন কাজ, কাকে দিতে হবে, কখন, সব মেম্বার অ্যাপের ‘আমার দায়িত্ব’-এ লেখা থাকবে।" />
          <Step n="গ" title="সবার দায়িত্বগুলোও করবেন" text="পদ যা-ই হোক, নিচের কাজগুলো প্রত্যেক প্রিন্সিপাল মেম্বারের।" />
        </div>
        <div className="gd-board" role="table" aria-label="সবার দায়িত্ব ও পয়েন্ট">
          <div className="gd-row gd-head" role="row"><span role="columnheader">সবার দায়িত্ব</span><span role="columnheader">করলে</span><span role="columnheader">না করলে</span></div>
          {UNIVERSAL.map((u) => (
            <div className="gd-row" role="row" key={u.what}>
              <span className="gd-what" role="cell"><i aria-hidden="true">{u.icon}</i>{u.what}</span>
              <b className="gd-plus" role="cell">{u.plus}</b>
              <b className="gd-minus" role="cell">{u.minus}</b>
            </div>
          ))}
        </div>
        <p className="gd-note">ফান্ড দিতে না পারার যৌক্তিক কারণ থাকলে জানাবেন, বিবেচনা করে পয়েন্ট কাটা হবে না।</p>
      </section>

      <section className="gd-sec" id="points">
        <h2><span>৩</span>পয়েন্ট, লিডারবোর্ড আর পুরস্কার</h2>
        <div className="gd-flow" aria-label="পয়েন্ট যেভাবে কাজ করে">
          <div className="gd-flow-item good"><strong>কাজ করলেন</strong><span>পয়েন্ট বাড়বে</span></div>
          <div className="gd-flow-item bad"><strong>কাজ বাদ দিলেন</strong><span>পয়েন্ট কাটবে</span></div>
          <div className="gd-flow-item gold"><strong>লিডারবোর্ডে প্রথম</strong><span>সংঘের পক্ষ থেকে পুরস্কার</span></div>
        </div>
        <ul className="gd-list">
          <li><IcTrophy /><span>সবার পয়েন্ট মেম্বার অ্যাপের <b>লিডারবোর্ডে</b> দেখা যায়, এই মাসের আর সব সময়ের।</span></li>
          <li><IcList /><span>কোন কাজে কত পয়েন্ট পেলেন বা হারালেন, আপনার টাইমলাইনে লেখা থাকে।</span></li>
          <li><IcStar /><span>যার রেটিং সবচেয়ে বেশি, সংঘের পক্ষ থেকে তাকে <b>পুরস্কার (প্রাইজ মানি)</b> দেওয়া হয়।</span></li>
        </ul>
      </section>

      <section className="gd-sec" id="money">
        <h2><span>৪</span>টাকা-পয়সার হিসাব</h2>
        <div className="gd-money">
          <div><b>১০০৳</b><span>মাসিক ফান্ড</span><small>সব প্রোগ্রাম আর সংঘের উন্নয়নে খরচ হয়</small></div>
          <div><b>২০৳</b><span>প্রতি মিটিং ফি</span><small>মিটিংয়ের খাতা-কলম, পানি, নাস্তা</small></div>
          <div><b>৫০৳</b><span>দেরিতে আসার জরিমানা</span><small>মিটিং বা প্রোগ্রামে দেরি করলে</small></div>
        </div>
        <p className="gd-note">কত দিলেন, কত বাকি, সবকিছুর হিসাব মেম্বার অ্যাপের ‘ফান্ড’-এ দেখা যায়। সংঘের সব খরচও ওয়েবসাইটে খোলা থাকে।</p>
      </section>

      <section className="gd-sec" id="rules">
        <h2><span>৫</span>আমাদের নিয়ম</h2>
        <ol className="iv-rules">
          <li>আপনাকে দেওয়া দায়িত্ব ঠিক মতো পালন করতে হবে। কোনো কারণে না পারলে আমাদের জানাতে হবে।</li>
          <li>মাসিক ফান্ড ১০০ টাকা। এই টাকা আমাদের সব প্রোগ্রাম আর সংঘের উন্নয়নের কাজে ব্যবহার হয়।</li>
          <li>যুক্তবর্ণ সংঘ একটা পরিবার। পরিবারের সদস্যদের সাথে যেভাবে থাকেন, আমাদের সাথেও সেভাবে থাকবেন।</li>
        </ol>
        <div className="gd-two">
          <div className="gd-box">
            <h3><IcMeet />মিটিংয়ে</h3>
            <ul><li>মোবাইল ব্যবহার নিষেধ</li><li>মিটিং শুরু হলে আলাদা কথা নয়</li><li>মত দেওয়ার সময় একজন একজন করে</li><li>ভদ্র আচরণ আর কথাবার্তা</li></ul>
            <p className="gd-minus-note">নিয়ম ভাঙলে −৩ পয়েন্ট</p>
          </div>
          <div className="gd-box">
            <h3><IcFlag />প্রোগ্রামে</h3>
            <ul><li>মোবাইল ব্যবহার নিষেধ</li><li>দায়িত্বপ্রাপ্তদের নির্দেশনা মানা</li><li>অকারণে ব্যক্তিগত ছবি তোলা নিষেধ</li><li>তর্ক বা অসম্মান নয়, ভদ্রতা বজায় রাখা</li></ul>
            <p className="gd-minus-note">আইডি কার্ড সাথে আনবেন</p>
          </div>
        </div>
      </section>

      <section className="gd-sec gd-end">
        <h2 className="gd-end-h">সব ঠিক মনে হলে, স্বাগতম!</h2>
        <p className="gd-sub">যোগ দেওয়ার পর মেম্বার অ্যাপে আপনার দায়িত্ব, চ্যাট গ্রুপ, পয়েন্ট আর ফান্ডের হিসাব সব পাবেন। কোথায় কী আছে, ছবিসহ একটা গাইডও পাঠানো হবে।</p>
        {formUrl
          ? <a className="btn btn-gold gd-cta" href={formUrl}>পড়েছি, ফর্ম পূরণ করি</a>
          : <p className="gd-note">যোগ দিতে চাইলে যিনি আপনাকে এই পেজটা পাঠিয়েছেন তাঁর কাছে ফর্মের লিংক চেয়ে নিন।</p>}
      </section>
    </div>
  );
}

function Card({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="gd-card"><i aria-hidden="true">{icon}</i><strong>{title}</strong><span>{text}</span></div>;
}
function Step({ n, title, text }: { n: string; title: string; text: string }) {
  return <div className="gd-step"><b aria-hidden="true">{n}</b><div><strong>{title}</strong><span>{text}</span></div></div>;
}

/* ---------- icons (24px line icons) ---------- */
function S({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}
function IcMeet() { return <S><circle cx="8" cy="8" r="2.6" /><circle cx="16" cy="8" r="2.6" /><path d="M3 19c.5-3.3 2.4-5 5-5s4.5 1.7 5 5M11 19c.5-3.3 2.4-5 5-5s4.5 1.7 5 5" /></S>; }
function IcFlag() { return <S><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></S>; }
function IcFb() { return <S><path d="M14 21v-7h2.5l.5-3h-3V9.2c0-.9.3-1.5 1.6-1.5H17V5.1C16.6 5 15.7 5 14.8 5 12.6 5 11 6.3 11 8.8V11H8.5v3H11v7" /></S>; }
function IcIg() { return <S><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.6" /><circle cx="16.8" cy="7.2" r=".6" fill="currentColor" /></S>; }
function IcBell() { return <S><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></S>; }
function IcPoll() { return <S><path d="M5 20V10M12 20V4M19 20v-7" /></S>; }
function IcStar() { return <S><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" /></S>; }
function IcTaka() { return <S><circle cx="12" cy="12" r="9" /><path d="M9 7.5c1.2 0 2 .8 2 2v6.5c0 1 .7 1.5 1.6 1.5 1.6 0 2.9-1.4 2.9-3.2M8.5 11h6" /></S>; }
function IcHeart() { return <S><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /></S>; }
function IcBadge() { return <S><rect x="5" y="3.5" width="14" height="17" rx="2.5" /><circle cx="12" cy="10" r="2.6" /><path d="M8.5 16.5c.6-1.6 1.9-2.4 3.5-2.4s2.9.8 3.5 2.4" /></S>; }
function IcTrophy() { return <S><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5A3.5 3.5 0 0 1 16.5 11M12 14v3.5M8.5 20.5h7M9.5 17.5h5v3h-5z" /></S>; }
function IcShield() { return <S><path d="M12 3l7 3v5.5c0 4.4-3 7.9-7 9.5-4-1.6-7-5.1-7-9.5V6z" /><path d="M9 12l2 2 4-4" /></S>; }
function IcList() { return <S><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></S>; }
function IcWave() { return <S><path d="M3 9c2 0 2-1.5 4.5-1.5S9.5 9 12 9s2.5-1.5 4.5-1.5S19 9 21 9M3 14c2 0 2-1.5 4.5-1.5S9.5 14 12 14s2.5-1.5 4.5-1.5S19 14 21 14M3 19c2 0 2-1.5 4.5-1.5S9.5 19 12 19s2.5-1.5 4.5-1.5S19 19 21 19" /></S>; }
function IcBlanket() { return <S><path d="M4 6h16v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" /><path d="M4 10h16M9 6v12" /></S>; }
function IcMoon() { return <S><path d="M19 15.5A8 8 0 0 1 8.5 5a8 8 0 1 0 10.5 10.5z" /></S>; }
function IcBook() { return <S><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 21H20" /></S>; }
