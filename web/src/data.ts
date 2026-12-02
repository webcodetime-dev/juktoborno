// Sample content for the design preview. Replaced by database data later.
export type Bi = { en: string; bn: string };
export type Kind = "winter" | "flood" | "ramadan";

export const KIND_WORD: Record<Kind, string> = { winter: "শীত", flood: "বন্যা", ramadan: "রমজান" };
export const KIND_LABEL: Record<Kind, Bi> = {
  winter: { en: "Winter relief", bn: "শীতকালীন সহায়তা" },
  flood: { en: "Flood relief", bn: "বন্যায় ত্রাণ" },
  ramadan: { en: "Ramadan support", bn: "রমজান সহায়তা" },
};

export interface Program {
  slug: string;
  kind: Kind;
  title: Bi;
  date: Bi;
  place: Bi;
  reached: number;
  volunteers: number;
  budget: number;
  raised: number;
  summary: Bi;
}

export const PROGRAMS: Program[] = [
  { slug: "winter-blankets-2026", kind: "winter", title: { en: "Winter blankets, first round", bn: "শীতের কম্বল, প্রথম ধাপ" }, date: { en: "14 Nov 2026", bn: "১৪ নভেম্বর ২০২৬" }, place: { en: "Location name", bn: "জায়গার নাম" }, reached: 140, volunteers: 21, budget: 50000, raised: 46750, summary: { en: "140 blankets handed out door to door before the first cold wave.", bn: "প্রথম শৈত্যপ্রবাহের আগেই ঘরে ঘরে ১৪০টি কম্বল পৌঁছে দেওয়া হয়েছে।" } },
  { slug: "flood-relief-2026", kind: "flood", title: { en: "Flood relief packs", bn: "বন্যার ত্রাণ প্যাক" }, date: { en: "2 Sep 2026", bn: "২ সেপ্টেম্বর ২০২৬" }, place: { en: "Location name", bn: "জায়গার নাম" }, reached: 210, volunteers: 26, budget: 80000, raised: 81200, summary: { en: "Dry food, water purification tablets and medicine for families cut off by water.", bn: "পানিবন্দি পরিবারের জন্য শুকনো খাবার, পানি বিশুদ্ধকরণ ট্যাবলেট আর ওষুধ।" } },
  { slug: "eid-food-2026", kind: "ramadan", title: { en: "Eid food for families", bn: "পরিবারের জন্য ঈদের খাবার" }, date: { en: "29 Mar 2026", bn: "২৯ মার্চ ২০২৬" }, place: { en: "Location name", bn: "জায়গার নাম" }, reached: 60, volunteers: 12, budget: 30000, raised: 30500, summary: { en: "Rice, oil, semai and sugar so sixty families could cook on Eid morning.", bn: "চাল, তেল, সেমাই আর চিনি, যাতে ষাটটি পরিবার ঈদের সকালে রান্না করতে পারে।" } },
  { slug: "iftar-packs-2026", kind: "ramadan", title: { en: "Ramadan iftar packs", bn: "রমজানের ইফতার প্যাক" }, date: { en: "18 Mar 2026", bn: "১৮ মার্চ ২০২৬" }, place: { en: "Location name", bn: "জায়গার নাম" }, reached: 95, volunteers: 15, budget: 25000, raised: 24100, summary: { en: "Iftar packs for day labourers and rickshaw pullers, handed out before sunset.", bn: "দিনমজুর আর রিকশাচালকদের জন্য ইফতার প্যাক, সূর্যাস্তের আগে বিতরণ।" } },
  { slug: "winter-clothes-2025", kind: "winter", title: { en: "Warm clothes for children", bn: "শিশুদের জন্য গরম কাপড়" }, date: { en: "22 Dec 2025", bn: "২২ ডিসেম্বর ২০২৫" }, place: { en: "Location name", bn: "জায়গার নাম" }, reached: 120, volunteers: 18, budget: 36000, raised: 36000, summary: { en: "Sweaters, caps and socks for children in families that could not buy them.", bn: "যে পরিবারগুলো কিনতে পারেনি, তাদের শিশুদের জন্য সোয়েটার, টুপি আর মোজা।" } },
  { slug: "flood-relief-2024", kind: "flood", title: { en: "Our first flood response", bn: "আমাদের প্রথম বন্যা সহায়তা" }, date: { en: "12 Sep 2024", bn: "১২ সেপ্টেম্বর ২০২৪" }, place: { en: "Location name", bn: "জায়গার নাম" }, reached: 85, volunteers: 9, budget: 20000, raised: 21400, summary: { en: "Eleven days after we started, the floods came. This was our first program.", bn: "সংগঠন শুরুর এগারো দিন পর বন্যা এল। এটাই ছিল আমাদের প্রথম প্রোগ্রাম।" } },
];

export const STORY: Record<Kind, Bi[]> = {
  winter: [
    { en: "We counted households a week ahead, so every blanket went to a name on a list and nobody had to queue in the cold.", bn: "এক সপ্তাহ আগে আমরা ঘরগুলো গুনে তালিকা করেছি, যাতে প্রতিটি কম্বল তালিকার একজন মানুষের কাছে যায় আর কাউকে শীতে লাইনে দাঁড়াতে না হয়।" },
    { en: "Volunteers split into four teams, one per area, and finished the distribution in a single evening.", bn: "ভলান্টিয়াররা চারটি দলে ভাগ হয়ে, প্রতিটি এলাকায় একটি দল, এক সন্ধ্যাতেই বিতরণ শেষ করেছে।" },
  ],
  flood: [
    { en: "Roads were under water, so packs went by boat. Each pack fed a family of five for about four days.", bn: "রাস্তা পানির নিচে ছিল, তাই প্যাকগুলো নৌকায় পৌঁছানো হয়েছে। প্রতিটি প্যাকে পাঁচজনের একটি পরিবারের প্রায় চার দিনের খাবার ছিল।" },
    { en: "A local pharmacy helped us choose the medicine: oral saline, fever tablets and wound dressing.", bn: "স্থানীয় একটি ফার্মেসি ওষুধ বাছাইয়ে সাহায্য করেছে: খাবার স্যালাইন, জ্বরের ট্যাবলেট আর ক্ষতের ব্যান্ডেজ।" },
  ],
  ramadan: [
    { en: "Packs were made the night before and handed out an hour before iftar, so food arrived fresh.", bn: "প্যাকগুলো আগের রাতে তৈরি করে ইফতারের এক ঘণ্টা আগে বিতরণ করা হয়েছে, যাতে খাবার টাটকা থাকে।" },
    { en: "Members gave part of their monthly fund, and neighbours added the rest through bKash.", bn: "সদস্যরা মাসিক ফান্ডের একটি অংশ দিয়েছেন, বাকিটা প্রতিবেশীরা বিকাশে পাঠিয়েছেন।" },
  ],
};

export const TIMELINE: Bi[] = [
  { en: "Need found and families listed", bn: "প্রয়োজন খুঁজে পরিবারগুলোর তালিকা" },
  { en: "Budget agreed and fund raised", bn: "বাজেট ঠিক করে ফান্ড সংগ্রহ" },
  { en: "Goods bought and packed", bn: "জিনিস কেনা ও প্যাকিং" },
  { en: "Distribution day", bn: "বিতরণের দিন" },
  { en: "Accounts and photos published", bn: "হিসাব আর ছবি প্রকাশ" },
];

export const EXPENSES: { what: Bi; amount: number }[] = [
  { what: { en: "Main goods", bn: "মূল জিনিসপত্র" }, amount: 38400 },
  { what: { en: "Transport", bn: "পরিবহন" }, amount: 3500 },
  { what: { en: "Packing material", bn: "প্যাকিং সামগ্রী" }, amount: 1250 },
  { what: { en: "Volunteer food and water", bn: "ভলান্টিয়ারদের খাবার ও পানি" }, amount: 1800 },
];

export interface Member {
  slug: string;
  id: string;
  name: Bi;
  role: Bi;
  mono: string;
  joined: Bi;
  blood: string;
  bio: Bi;
}

const placeholderName: Bi = { en: "Member name", bn: "সদস্যের নাম" };
export const MEMBERS: Member[] = [
  { slug: "mohammad-emran", id: "JBOPM01", name: { en: "Mohammad Emran", bn: "মোহাম্মদ ইমরান" }, role: { en: "President", bn: "সভাপতি" }, mono: "ম", joined: { en: "1 Sep 2024", bn: "১ সেপ্টেম্বর ২০২৪" }, blood: "—", bio: { en: "Founded Jukto Borno in September 2024. Leads planning, partnerships and the organization's website and systems.", bn: "২০২৪ সালের সেপ্টেম্বরে যুক্তবর্ণ প্রতিষ্ঠা করেন। পরিকল্পনা, অংশীদারিত্ব আর সংগঠনের ওয়েবসাইট ও সিস্টেম দেখাশোনা করেন।" } },
  { slug: "vice-president", id: "JBOPM02", name: placeholderName, role: { en: "Vice President", bn: "সহ-সভাপতি" }, mono: "স", joined: { en: "1 Sep 2024", bn: "১ সেপ্টেম্বর ২০২৪" }, blood: "—", bio: { en: "Short bio of the member goes here.", bn: "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।" } },
  { slug: "general-secretary", id: "JBOPM03", name: placeholderName, role: { en: "General Secretary", bn: "সাধারণ সম্পাদক" }, mono: "সা", joined: { en: "1 Sep 2024", bn: "১ সেপ্টেম্বর ২০২৪" }, blood: "—", bio: { en: "Short bio of the member goes here.", bn: "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।" } },
  { slug: "finance-secretary", id: "JBOPM04", name: placeholderName, role: { en: "Finance Secretary", bn: "অর্থ সম্পাদক" }, mono: "অ", joined: { en: "1 Sep 2024", bn: "১ সেপ্টেম্বর ২০২৪" }, blood: "—", bio: { en: "Short bio of the member goes here.", bn: "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।" } },
  { slug: "deputy-finance-secretary", id: "JBOPM05", name: placeholderName, role: { en: "Deputy Finance Secretary", bn: "উপ-অর্থ সম্পাদক" }, mono: "উ", joined: { en: "1 Oct 2024", bn: "১ অক্টোবর ২০২৪" }, blood: "—", bio: { en: "Short bio of the member goes here.", bn: "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।" } },
  { slug: "it-web-secretary", id: "JBOPM06", name: placeholderName, role: { en: "IT & Web Secretary", bn: "আইটি ও ওয়েব সম্পাদক" }, mono: "আ", joined: { en: "1 Oct 2024", bn: "১ অক্টোবর ২০২৪" }, blood: "—", bio: { en: "Short bio of the member goes here.", bn: "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।" } },
  { slug: "writer", id: "JBOPM07", name: placeholderName, role: { en: "Writer", bn: "লেখক" }, mono: "লে", joined: { en: "1 Jan 2025", bn: "১ জানুয়ারি ২০২৫" }, blood: "—", bio: { en: "Short bio of the member goes here.", bn: "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।" } },
  { slug: "dos", id: "JBOPM08", name: placeholderName, role: { en: "DOS", bn: "ডিওএস" }, mono: "ডি", joined: { en: "1 Jan 2025", bn: "১ জানুয়ারি ২০২৫" }, blood: "—", bio: { en: "Short bio of the member goes here.", bn: "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।" } },
];

export const UPCOMING = [
  { slug: "winter-blanket-drive", kind: "winter" as Kind, day: 20, month: { en: "Dec", bn: "ডিসে" }, year: 2026, title: { en: "Winter blanket drive, second round", bn: "শীতের কম্বল, দ্বিতীয় ধাপ" }, place: { en: "Place to be announced", bn: "জায়গা পরে জানানো হবে" }, needed: 18, body: { en: "Packing on the evening of the 19th, distribution on the 20th. We need people for packing, transport and handing out.", bn: "১৯ তারিখ সন্ধ্যায় প্যাকিং, ২০ তারিখ বিতরণ। প্যাকিং, পরিবহন আর বিতরণের জন্য মানুষ দরকার।" } },
  { slug: "ramadan-2027", kind: "ramadan" as Kind, day: 15, month: { en: "Feb", bn: "ফেব্রু" }, year: 2027, title: { en: "Ramadan iftar packs 2027", bn: "রমজানের ইফতার প্যাক ২০২৭" }, place: { en: "Place to be announced", bn: "জায়গা পরে জানানো হবে" }, needed: 12, body: { en: "Daily iftar packs during the first ten days of Ramadan.", bn: "রমজানের প্রথম দশ দিন প্রতিদিন ইফতার প্যাক।" } },
];

export const POSTS = [
  { date: { en: "28 Nov 2026", bn: "২৮ নভেম্বর ২০২৬" }, title: { en: "Blanket drive: funds for 140 raised, 60 more needed", bn: "কম্বল কর্মসূচি: ১৪০টির টাকা উঠেছে, আরও ৬০টি দরকার" }, body: { en: "Thank you to everyone who sent money this week. We will buy the second batch on the 18th.", bn: "এই সপ্তাহে যাঁরা টাকা পাঠিয়েছেন, সবাইকে ধন্যবাদ। ১৮ তারিখে দ্বিতীয় দফার কম্বল কেনা হবে।" } },
  { date: { en: "15 Nov 2026", bn: "১৫ নভেম্বর ২০২৬" }, title: { en: "Photos and accounts from the first winter round", bn: "শীতের প্রথম ধাপের ছবি আর হিসাব" }, body: { en: "Every receipt from the first round is now on the program page.", bn: "প্রথম ধাপের সব রসিদ এখন প্রোগ্রামের পেজে আছে।" } },
  { date: { en: "1 Sep 2026", bn: "১ সেপ্টেম্বর ২০২৬" }, title: { en: "Two years of Jukto Borno", bn: "যুক্তবর্ণের দুই বছর" }, body: { en: "Twenty programs, two years, and the same idea we started with.", bn: "দুই বছর, বিশটি প্রোগ্রাম, আর শুরুর সেই একই ভাবনা।" } },
];

export const DONORS = [
  { name: { en: "Anonymous", bn: "নাম প্রকাশে অনিচ্ছুক" }, amount: 500, when: { en: "2 hours ago", bn: "২ ঘণ্টা আগে" } },
  { name: { en: "Donor name", bn: "দাতার নাম" }, amount: 1000, when: { en: "Today", bn: "আজ" } },
  { name: { en: "Donor name", bn: "দাতার নাম" }, amount: 200, when: { en: "Yesterday", bn: "গতকাল" } },
  { name: { en: "Anonymous", bn: "নাম প্রকাশে অনিচ্ছুক" }, amount: 2500, when: { en: "Yesterday", bn: "গতকাল" } },
];

export const FUND = { balance: 48250, received: 312400, spent: 264150, week: 37 };
export const BKASH = "01XXXXXXXXX";

export const DUTIES: Record<string, Bi[]> = {
  "mohammad-emran": [
    { en: "Chairs the monthly meeting", bn: "মাসিক মিটিংয়ে সভাপতিত্ব" },
    { en: "Approves programs and budgets", bn: "প্রোগ্রাম ও বাজেট অনুমোদন" },
    { en: "Represents the organization outside", bn: "বাইরে সংগঠনের প্রতিনিধিত্ব" },
  ],
  "vice-president": [
    { en: "Stands in for the President", bn: "সভাপতির অনুপস্থিতিতে দায়িত্ব পালন" },
    { en: "Leads field teams on distribution days", bn: "বিতরণের দিন মাঠের দল পরিচালনা" },
  ],
  "general-secretary": [
    { en: "Keeps meeting minutes and notices", bn: "মিটিংয়ের কার্যবিবরণী ও নোটিস" },
    { en: "Coordinates every program from start to report", bn: "শুরু থেকে রিপোর্ট পর্যন্ত প্রতিটি প্রোগ্রাম সমন্বয়" },
  ],
  "finance-secretary": [
    { en: "Collects the monthly fund", bn: "মাসিক ফান্ড সংগ্রহ" },
    { en: "Approves payments and publishes accounts", bn: "পেমেন্ট অনুমোদন ও হিসাব প্রকাশ" },
  ],
  "deputy-finance-secretary": [
    { en: "Checks transaction IDs against bKash", bn: "বিকাশের সাথে ট্রানজেকশন আইডি মিলিয়ে দেখা" },
    { en: "Keeps receipts for every expense", bn: "প্রতিটি খরচের রসিদ সংরক্ষণ" },
  ],
  "it-web-secretary": [
    { en: "Runs the website and member app", bn: "ওয়েবসাইট ও মেম্বার অ্যাপ পরিচালনা" },
    { en: "Records points for members", bn: "সদস্যদের পয়েন্ট হিসাব রাখা" },
  ],
  writer: [
    { en: "Writes program reports and posts", bn: "প্রোগ্রাম রিপোর্ট ও পোস্ট লেখা" },
    { en: "Edits photos for the website", bn: "ওয়েবসাইটের জন্য ছবি এডিট" },
  ],
  dos: [
    { en: "Publishes notices", bn: "নোটিস প্রকাশ" },
    { en: "Organizes meetings and attendance", bn: "মিটিং ও হাজিরা পরিচালনা" },
  ],
};
