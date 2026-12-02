// Sample content used only by the design preview (VITE_DEMO=1). The live site reads the database.
import type { ContentRow, Donor, Duty, Expense, Fund, FundExpense, Member, Post, Program, Story, StoryGroup } from "./types";

const steps = [
  { en: "Need found and families listed", bn: "প্রয়োজন খুঁজে পরিবারগুলোর তালিকা" },
  { en: "Budget agreed and fund raised", bn: "বাজেট ঠিক করে ফান্ড সংগ্রহ" },
  { en: "Goods bought and packed", bn: "জিনিস কেনা ও প্যাকিং" },
  { en: "Distribution day", bn: "বিতরণের দিন" },
  { en: "Accounts and photos published", bn: "হিসাব আর ছবি প্রকাশ" },
];
const story = {
  winter: ["We counted households a week ahead, so every blanket went to a name on a list and nobody had to queue in the cold.\n\nVolunteers split into four teams, one per area, and finished the distribution in a single evening.",
    "এক সপ্তাহ আগে আমরা ঘরগুলো গুনে তালিকা করেছি, যাতে প্রতিটি কম্বল তালিকার একজন মানুষের কাছে যায় আর কাউকে শীতে লাইনে দাঁড়াতে না হয়।\n\nভলান্টিয়াররা চারটি দলে ভাগ হয়ে এক সন্ধ্যাতেই বিতরণ শেষ করেছে।"],
  flood: ["Roads were under water, so packs went by boat. Each pack fed a family of five for about four days.\n\nA local pharmacy helped us choose the medicine: oral saline, fever tablets and wound dressing.",
    "রাস্তা পানির নিচে ছিল, তাই প্যাকগুলো নৌকায় পৌঁছানো হয়েছে। প্রতিটি প্যাকে পাঁচজনের পরিবারের প্রায় চার দিনের খাবার ছিল।\n\nস্থানীয় একটি ফার্মেসি ওষুধ বাছাইয়ে সাহায্য করেছে: খাবার স্যালাইন, জ্বরের ট্যাবলেট আর ব্যান্ডেজ।"],
  ramadan: ["Packs were made the night before and handed out an hour before iftar, so food arrived fresh.\n\nMembers gave part of their monthly fund, and neighbours added the rest through bKash.",
    "প্যাকগুলো আগের রাতে তৈরি করে ইফতারের এক ঘণ্টা আগে বিতরণ করা হয়েছে, যাতে খাবার টাটকা থাকে।\n\nসদস্যরা মাসিক ফান্ডের একটি অংশ দিয়েছেন, বাকিটা প্রতিবেশীরা বিকাশে পাঠিয়েছেন।"],
};

function prog(slug: string, kind: "winter" | "flood" | "ramadan", type: "completed" | "upcoming", date: string, title: string, titleBn: string, summary: string, summaryBn: string, reached: number, vol: number, budget: number, raised: number, needed = 0): Program {
  return {
    id: slug, slug, type, kind, title, subtitle: summary, description: story[kind][0], location: "Location name", program_date: date,
    cover_image: null, gallery: [], timeline: steps, people_reached: reached, volunteers_count: vol, volunteers_needed: needed,
    budget_goal: budget, fund_raised: raised, facebook_url: "", instagram_url: "",
    bn: { title: titleBn, subtitle: summaryBn, description: story[kind][1], location: "জায়গার নাম" },
  };
}

export const demoPrograms: Program[] = [
  prog("winter-blankets-2026", "winter", "completed", "2026-11-14", "Winter blankets, first round", "শীতের কম্বল, প্রথম ধাপ", "140 blankets handed out door to door before the first cold wave.", "প্রথম শৈত্যপ্রবাহের আগেই ঘরে ঘরে ১৪০টি কম্বল পৌঁছে দেওয়া হয়েছে।", 140, 21, 50000, 46750),
  prog("flood-relief-2026", "flood", "completed", "2026-09-02", "Flood relief packs", "বন্যার ত্রাণ প্যাক", "Dry food, water purification tablets and medicine for families cut off by water.", "পানিবন্দি পরিবারের জন্য শুকনো খাবার, পানি বিশুদ্ধকরণ ট্যাবলেট আর ওষুধ।", 210, 26, 80000, 81200),
  prog("eid-food-2026", "ramadan", "completed", "2026-03-29", "Eid food for families", "পরিবারের জন্য ঈদের খাবার", "Rice, oil, semai and sugar so sixty families could cook on Eid morning.", "চাল, তেল, সেমাই আর চিনি, যাতে ষাটটি পরিবার ঈদের সকালে রান্না করতে পারে।", 60, 12, 30000, 30500),
  prog("iftar-packs-2026", "ramadan", "completed", "2026-03-18", "Ramadan iftar packs", "রমজানের ইফতার প্যাক", "Iftar packs for day labourers and rickshaw pullers, handed out before sunset.", "দিনমজুর আর রিকশাচালকদের জন্য ইফতার প্যাক, সূর্যাস্তের আগে বিতরণ।", 95, 15, 25000, 24100),
  prog("winter-clothes-2025", "winter", "completed", "2025-12-22", "Warm clothes for children", "শিশুদের জন্য গরম কাপড়", "Sweaters, caps and socks for children in families that could not buy them.", "যে পরিবারগুলো কিনতে পারেনি, তাদের শিশুদের জন্য সোয়েটার, টুপি আর মোজা।", 120, 18, 36000, 36000),
  prog("flood-relief-2024", "flood", "completed", "2024-09-12", "Our first flood response", "আমাদের প্রথম বন্যা সহায়তা", "Eleven days after we started, the floods came. This was our first program.", "সংগঠন শুরুর এগারো দিন পর বন্যা এল। এটাই ছিল আমাদের প্রথম প্রোগ্রাম।", 85, 9, 20000, 21400),
  prog("winter-blanket-drive", "winter", "upcoming", "2026-12-20", "Winter blanket drive, second round", "শীতের কম্বল, দ্বিতীয় ধাপ", "Packing on the evening of the 19th, distribution on the 20th. We need people for packing, transport and handing out.", "১৯ তারিখ সন্ধ্যায় প্যাকিং, ২০ তারিখ বিতরণ। প্যাকিং, পরিবহন আর বিতরণের জন্য মানুষ দরকার।", 0, 0, 30000, 12000, 18),
  prog("ramadan-2027", "ramadan", "upcoming", "2027-02-15", "Ramadan iftar packs 2027", "রমজানের ইফতার প্যাক ২০২৭", "Daily iftar packs during the first ten days of Ramadan.", "রমজানের প্রথম দশ দিন প্রতিদিন ইফতার প্যাক।", 0, 0, 40000, 0, 12),
];
for (const p of demoPrograms) if (p.type === "upcoming") { p.location = "Place to be announced"; p.bn.location = "জায়গা পরে জানানো হবে"; }

export const demoExpenses: Expense[] = [
  { id: "e1", program_id: "*", title: "Main goods", amount: 38400, photo_url: null, bn: { title: "মূল জিনিসপত্র" } },
  { id: "e2", program_id: "*", title: "Transport", amount: 3500, photo_url: null, bn: { title: "পরিবহন" } },
  { id: "e3", program_id: "*", title: "Packing material", amount: 1250, photo_url: null, bn: { title: "প্যাকিং সামগ্রী" } },
  { id: "e4", program_id: "*", title: "Volunteer food and water", amount: 1800, photo_url: null, bn: { title: "ভলান্টিয়ারদের খাবার ও পানি" } },
];

function mem(slug: string, id: string, name: string, nameBn: string, pos: string, posBn: string, joined: string, bio = "Short bio of the member goes here.", bioBn = "সদস্যের সংক্ষিপ্ত পরিচয় এখানে থাকবে।"): Member {
  return { slug, full_name: name, position: pos, bio, bn: { full_name: nameBn, position: posBn, bio: bioBn }, avatar_url: null, landscape_image: null, member_id: id,
    membership_date: joined, blood_group: "", facebook_url: "#", instagram_url: "", whatsapp_url: "#", phone: "", public_email: "", role: "principal_member" };
}
export const demoMembers: Member[] = [
  mem("mohammad-emran", "JBOPM01", "Mohammad Emran", "মোহাম্মদ ইমরান", "President", "সভাপতি", "2024-09-01",
    "Founded Jukto Borno in September 2024. Leads planning, partnerships and the organization's website and systems.",
    "২০২৪ সালের সেপ্টেম্বরে যুক্তবর্ণ প্রতিষ্ঠা করেন। পরিকল্পনা, অংশীদারিত্ব আর সংগঠনের ওয়েবসাইট ও সিস্টেম দেখাশোনা করেন।"),
  mem("vice-president", "JBOPM02", "Member name", "সদস্যের নাম", "Vice President", "সহ-সভাপতি", "2024-09-01"),
  mem("general-secretary", "JBOPM03", "Member name", "সদস্যের নাম", "General Secretary", "সাধারণ সম্পাদক", "2024-09-01"),
  mem("finance-secretary", "JBOPM04", "Member name", "সদস্যের নাম", "Finance Secretary", "অর্থ সম্পাদক", "2024-09-01"),
  mem("deputy-finance-secretary", "JBOPM05", "Member name", "সদস্যের নাম", "Deputy Finance Secretary", "উপ-অর্থ সম্পাদক", "2024-10-01"),
  mem("it-web-secretary", "JBOPM06", "Member name", "সদস্যের নাম", "IT & Web Secretary", "আইটি ও ওয়েব সম্পাদক", "2024-10-01"),
  mem("writer", "JBOPM07", "Member name", "সদস্যের নাম", "Writer", "লেখক", "2025-01-01"),
  mem("dos", "JBOPM08", "Member name", "সদস্যের নাম", "DOS", "ডিওএস", "2025-01-01"),
];

const d = (position: string, title: string, titleBn: string, i: number): Duty => ({ id: position + i, position, title, bn: { title: titleBn }, group_order: i });
export const demoDuties: Duty[] = [
  d("President", "Chairs the monthly meeting", "মাসিক মিটিংয়ে সভাপতিত্ব", 1),
  d("President", "Approves programs and budgets", "প্রোগ্রাম ও বাজেট অনুমোদন", 2),
  d("President", "Represents the organization outside", "বাইরে সংগঠনের প্রতিনিধিত্ব", 3),
  d("Vice President", "Stands in for the President", "সভাপতির অনুপস্থিতিতে দায়িত্ব পালন", 1),
  d("Vice President", "Leads field teams on distribution days", "বিতরণের দিন মাঠের দল পরিচালনা", 2),
  d("General Secretary", "Keeps meeting minutes and notices", "মিটিংয়ের কার্যবিবরণী ও নোটিস", 1),
  d("General Secretary", "Coordinates every program from start to report", "শুরু থেকে রিপোর্ট পর্যন্ত প্রতিটি প্রোগ্রাম সমন্বয়", 2),
  d("Finance Secretary", "Collects the monthly fund", "মাসিক ফান্ড সংগ্রহ", 1),
  d("Finance Secretary", "Approves payments and publishes accounts", "পেমেন্ট অনুমোদন ও হিসাব প্রকাশ", 2),
  d("Deputy Finance Secretary", "Checks transaction IDs against bKash", "বিকাশের সাথে ট্রানজেকশন আইডি মিলিয়ে দেখা", 1),
  d("IT & Web Secretary", "Runs the website and member app", "ওয়েবসাইট ও মেম্বার অ্যাপ পরিচালনা", 1),
  d("IT & Web Secretary", "Records points for members", "সদস্যদের পয়েন্ট হিসাব রাখা", 2),
  d("Writer", "Writes program reports and posts", "প্রোগ্রাম রিপোর্ট ও পোস্ট লেখা", 1),
  d("DOS", "Publishes notices", "নোটিস প্রকাশ", 1),
  d("DOS", "Organizes meetings and attendance", "মিটিং ও হাজিরা পরিচালনা", 2),
];

export const demoPosts: Post[] = [
  { id: "p1", title: "Blanket drive: funds for 140 raised, 60 more needed", description: "Thank you to everyone who sent money this week. We will buy the second batch on the 18th.", image_url: null, facebook_url: "#", instagram_url: "#", posted_at: "2026-11-28T10:00:00Z", popup_enabled: false, popup_expires_at: null, bn: { title: "কম্বল কর্মসূচি: ১৪০টির টাকা উঠেছে, আরও ৬০টি দরকার", description: "এই সপ্তাহে যাঁরা টাকা পাঠিয়েছেন, সবাইকে ধন্যবাদ। ১৮ তারিখে দ্বিতীয় দফার কম্বল কেনা হবে।" } },
  { id: "p2", title: "Photos and accounts from the first winter round", description: "Every receipt from the first round is now on the program page.", image_url: null, facebook_url: "#", instagram_url: "", posted_at: "2026-11-15T10:00:00Z", popup_enabled: false, popup_expires_at: null, bn: { title: "শীতের প্রথম ধাপের ছবি আর হিসাব", description: "প্রথম ধাপের সব রসিদ এখন প্রোগ্রামের পেজে আছে।" } },
  { id: "p3", title: "Two years of Jukto Borno", description: "Twenty programs, two years, and the same idea we started with.", image_url: null, facebook_url: "#", instagram_url: "", posted_at: "2026-09-01T10:00:00Z", popup_enabled: false, popup_expires_at: null, bn: { title: "যুক্তবর্ণের দুই বছর", description: "দুই বছর, বিশটি প্রোগ্রাম, আর শুরুর সেই একই ভাবনা।" } },
];

export const demoGroups: StoryGroup[] = [];
export const demoStories: Story[] = [];

export const demoFund: Fund = { received: 312400, spent: 264150, balance: 48250, supporters_week: 37, last_updated: "2026-12-02T09:00:00Z" };
export const demoDonors: Donor[] = [
  { donor_name: "Anonymous", amount: 500, approved_at: new Date(Date.now() - 2 * 3600e3).toISOString() },
  { donor_name: "Donor name", amount: 1000, approved_at: new Date(Date.now() - 5 * 3600e3).toISOString() },
  { donor_name: "Donor name", amount: 200, approved_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
  { donor_name: "Anonymous", amount: 2500, approved_at: new Date(Date.now() - 30 * 3600e3).toISOString() },
];
export const demoFundExpenses: FundExpense[] = [
  { id: "f1", name: "Blankets, 140 pieces", amount: 42000, expense_date: "2026-11-12", bn: { name: "কম্বল, ১৪০টি" } },
  { id: "f2", name: "Truck rent for distribution", amount: 3500, expense_date: "2026-11-14", bn: { name: "বিতরণের ট্রাক ভাড়া" } },
  { id: "f3", name: "Packing bags and tape", amount: 1250, expense_date: "2026-11-11", bn: { name: "প্যাকিং ব্যাগ ও টেপ" } },
];

export const demoContent: ContentRow[] = [
  { key: "settings.bkash", en: "01XXXXXXXXX", bn: "" },
  { key: "settings.phone", en: "01XXXXXXXXX", bn: "" },
  { key: "settings.email", en: "info@juktoborno.org", bn: "" },
  { key: "settings.facebook", en: "#", bn: "" },
  { key: "settings.whatsapp", en: "#", bn: "" },
  { key: "settings.youtube", en: "#", bn: "" },
];
