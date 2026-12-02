import { useI18n } from "./i18n";
import { PageHead } from "./components";

const UPDATED = { en: "2 December 2026", bn: "২ ডিসেম্বর ২০২৬" };

type Section = { h: string; p: string[] };

function Legal({ title, lead, ghost, sections }: { title: string; lead: string; ghost: string; sections: Section[] }) {
  const { lang, settings } = useI18n();
  const contact = [settings.email, settings.phone].filter(Boolean).join(" · ");
  return (
    <>
      <PageHead title={title} lead={lead} ghost={ghost} />
      <section className="sec wrap narrow prose legal">
        <p className="muted">{lang === "bn" ? `সর্বশেষ হালনাগাদ: ${UPDATED.bn}` : `Last updated: ${UPDATED.en}`}</p>
        {sections.map((s) => (
          <div key={s.h}>
            <h2 className="h3">{s.h}</h2>
            {s.p.map((x, i) => <p key={i}>{x}</p>)}
          </div>
        ))}
        {contact && <p><strong>{lang === "bn" ? "যোগাযোগ: " : "Contact: "}</strong>{contact}</p>}
      </section>
    </>
  );
}

export function Privacy() {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const sections: Section[] = bn ? [
    { h: "আমরা কারা", p: ["যুক্তবর্ণ সংঘ (Jukto Borno Organization) বাংলাদেশের একটি স্বেচ্ছাসেবী মানবিক সংগঠন। এই নীতি juktoborno.org, মেম্বার অ্যাপ (app.juktoborno.org) আর অ্যাডমিন অ্যাপ (admin.juktoborno.org)-এর জন্য প্রযোজ্য।"] },
    { h: "কী তথ্য নিই", p: [
      "অ্যাকাউন্ট: নাম, ইমেইল, ফোন নাম্বার, রক্তের গ্রুপ আর আপনি নিজে যা প্রোফাইলে যোগ করেন। Google দিয়ে লগইন করলে Google থেকে শুধু আপনার নাম, ইমেইল আর প্রোফাইল ছবি পাই।",
      "দান: নাম (ঐচ্ছিক), ফোন নাম্বার, টাকার পরিমাণ আর বিকাশ/নগদ ট্রানজেকশন আইডি, যাতে পেমেন্ট মিলিয়ে দেখা যায়।",
      "ফর্ম: যোগাযোগ, যোগদান আর স্বেচ্ছাসেবকের আবেদনে আপনি যা লেখেন।",
      "সদস্যদের ভেতরের কাজ: চ্যাটের মেসেজ, টাস্ক, পয়েন্ট, মিটিংয়ের উপস্থিতি আর ফান্ডের হিসাব।",
    ] },
    { h: "কেন ব্যবহার করি", p: ["সংগঠন চালাতে: সদস্যপদ যাচাই, দান গ্রহণ ও হিসাব রাখা, আবেদনের উত্তর দেওয়া আর সদস্যদের মধ্যে যোগাযোগের জন্য। আমরা কোনো তথ্য বিক্রি করি না, বিজ্ঞাপনের জন্য ব্যবহার করি না।"] },
    { h: "কে দেখতে পায়", p: [
      "ওয়েবসাইটে প্রিন্সিপাল মেম্বারদের নাম, পদ, ছবি, মেম্বার আইডি আর সদস্য নিজে চালু করলে সোশ্যাল লিংক ও ফোন নাম্বার পাবলিক থাকে। দাতাদের তালিকায় শুধু নাম আর টাকার পরিমাণ দেখায়।",
      "বাকি সব তথ্য শুধু সংশ্লিষ্ট সদস্য আর দায়িত্বপ্রাপ্ত অ্যাডমিন বা কর্মকর্তা দেখতে পারেন। চ্যাটের মেসেজ শুধু সেই কথোপকথনের সদস্যরা দেখেন।",
    ] },
    { h: "কোথায় রাখা হয়", p: ["তথ্য Supabase-এর সার্ভারে (মুম্বাই, ভারত) রাখা হয়, আর ওয়েবসাইট চলে Cloudflare-এ। দুটোই নিরাপদ এনক্রিপ্টেড সংযোগ ব্যবহার করে। লগইন থাকার জন্য আপনার ব্রাউজারে একটি ছোট লগইন তথ্য রাখা হয়; বিজ্ঞাপন বা ট্র্যাকিং কুকি নেই।"] },
    { h: "আপনার অধিকার", p: ["আপনি যেকোনো সময় নিজের প্রোফাইল দেখতে ও বদলাতে পারেন। অ্যাকাউন্ট বা তথ্য মুছে ফেলতে চাইলে নিচের ঠিকানায় যোগাযোগ করুন; আর্থিক হিসাবের রেকর্ড স্বচ্ছতার জন্য রাখা হতে পারে।"] },
    { h: "পরিবর্তন", p: ["এই নীতি বদলালে এই পেজে নতুন তারিখসহ জানানো হবে।"] },
  ] : [
    { h: "Who we are", p: ["Jukto Borno Organization (যুক্তবর্ণ সংঘ) is a volunteer humanitarian organization in Bangladesh. This policy covers juktoborno.org, the member app (app.juktoborno.org) and the admin app (admin.juktoborno.org)."] },
    { h: "What we collect", p: [
      "Accounts: your name, email, phone number, blood group and anything you add to your profile. If you sign in with Google, we receive only your name, email address and profile photo from Google.",
      "Donations: your name (optional), phone number, amount and bKash/Nagad transaction ID, so the payment can be matched.",
      "Forms: what you write in the contact, join and volunteer forms.",
      "Members' work: chat messages, tasks, points, meeting attendance and fund records.",
    ] },
    { h: "Why we use it", p: ["To run the organization: verifying members, receiving and accounting for donations, answering requests and letting members talk to each other. We never sell your information or use it for advertising."] },
    { h: "Who can see it", p: [
      "The website shows principal members' names, positions, photos and member IDs, plus social links and phone numbers when the member chooses to show them. The donor list shows only names and amounts.",
      "Everything else is visible only to you and to the admins or officers responsible for it. Chat messages are visible only to the people in that conversation.",
    ] },
    { h: "Where it is stored", p: ["Data is stored with Supabase (servers in Mumbai, India) and the website runs on Cloudflare. Both use encrypted connections. Your browser keeps a small login record so you stay signed in; there are no advertising or tracking cookies."] },
    { h: "Your choices", p: ["You can see and change your profile at any time. To delete your account or information, contact us below; financial records may be kept for transparency."] },
    { h: "Changes", p: ["If this policy changes, the new version will appear on this page with a new date."] },
  ];
  return <Legal title={bn ? "গোপনীয়তা নীতি" : "Privacy policy"} lead={bn ? "আপনার তথ্য আমরা কীভাবে নিই, রাখি আর ব্যবহার করি।" : "How we collect, keep and use your information."} ghost="গোপনীয়তা" sections={sections} />;
}

export function Terms() {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const sections: Section[] = bn ? [
    { h: "ব্যবহার", p: ["juktoborno.org আর এর অ্যাপগুলো যুক্তবর্ণ সংঘের কাজ জানানো, দান গ্রহণ আর সদস্যদের কাজ সমন্বয়ের জন্য। ব্যবহার করলে আপনি এই শর্তগুলো মেনে নিচ্ছেন।"] },
    { h: "অ্যাকাউন্ট", p: ["সঠিক তথ্য দিয়ে অ্যাকাউন্ট খুলুন আর লগইনের তথ্য নিজের কাছে রাখুন। অ্যাডমিন অনুমোদন দিলে সদস্যপদ চালু হয়; নিয়ম ভাঙলে অ্যাডমিন অ্যাকাউন্ট বন্ধ করতে পারেন।"] },
    { h: "দান", p: ["দান স্বেচ্ছায় দেওয়া হয় আর সংগঠনের কাজে খরচ হয়। কোথায় খরচ হলো তা ওয়েবসাইটে প্রকাশ করা হয়। ভুল করে টাকা পাঠালে দ্রুত আমাদের জানান।"] },
    { h: "আচরণ", p: ["চ্যাট আর অ্যাপে সম্মান বজায় রাখুন। হয়রানি, ঘৃণা ছড়ানো, অন্যের ব্যক্তিগত তথ্য প্রকাশ বা প্রতারণা করা যাবে না।"] },
    { h: "লেখা ও ছবি", p: ["ওয়েবসাইটের লেখা, লোগো আর ছবি যুক্তবর্ণ সংঘের। আপনি যা আপলোড করেন তার অধিকার আপনার, তবে সংগঠনের কাজে তা দেখানোর অনুমতি দিচ্ছেন।"] },
    { h: "দায়", p: ["আমরা সেবা চালু রাখতে চেষ্টা করি, কিন্তু সবসময় ত্রুটিমুক্ত বা বিরতিহীন থাকার নিশ্চয়তা দিতে পারি না।"] },
    { h: "পরিবর্তন", p: ["শর্ত বদলালে এই পেজে নতুন তারিখসহ জানানো হবে।"] },
  ] : [
    { h: "Using the service", p: ["juktoborno.org and its apps exist to share Jukto Borno Organization's work, receive donations and coordinate members. By using them you agree to these terms."] },
    { h: "Accounts", p: ["Give accurate information and keep your login to yourself. Membership starts when an admin approves it, and an admin may close an account that breaks these rules."] },
    { h: "Donations", p: ["Donations are voluntary and are spent on the organization's work. How the money is used is published on the website. If you sent money by mistake, tell us quickly."] },
    { h: "Conduct", p: ["Be respectful in chat and in the apps. No harassment, hate, sharing other people's private information, or fraud."] },
    { h: "Content", p: ["The website's text, logo and photos belong to Jukto Borno Organization. You keep the rights to what you upload and allow the organization to show it for its work."] },
    { h: "Liability", p: ["We work to keep the service running but cannot promise it will always be error-free or available."] },
    { h: "Changes", p: ["If these terms change, the new version will appear on this page with a new date."] },
  ];
  return <Legal title={bn ? "ব্যবহারের শর্ত" : "Terms of service"} lead={bn ? "ওয়েবসাইট আর অ্যাপ ব্যবহারের নিয়ম।" : "The rules for using the website and apps."} ghost="শর্ত" sections={sections} />;
}
