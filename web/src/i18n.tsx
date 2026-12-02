import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toBnDigits } from "./lib/format";
import { api } from "./lib/api";
type Bi = { en: string; bn: string };

export type Lang = "en" | "bn";

const en = {
  sample: "Design sample. Photos, names and numbers are placeholders until your real data is loaded.",
  common: { loading: "Loading…", error: "Could not load this right now. Check your connection and try again.", retry: "Try again", noPrograms: "No programs have been published yet.", noUpcoming: "No upcoming programs right now. Check back soon.", noMembers: "Member profiles will appear here soon.", noPosts: "No updates yet.", notFound: "This page does not exist.", backHome: "Back to home", stories: "Stories", sending: "Sending…", failed: "Could not send. Check the details and try again." },
  org: "Jukto Borno Organization",
  nav: { home: "Home", about: "About", programs: "Programs", members: "Principal members", upcoming: "Upcoming", posts: "Updates", donate: "Donate", contact: "Contact", verify: "Verify a member", join: "Join us", login: "Member login", menu: "Menu", close: "Close" },
  home: {
    title: "Many hands, written as one.",
    body: "A volunteer humanitarian organization in Bangladesh. Since September 2024 we have run 22 programs for flood relief, winter warmth and Ramadan food, paid for by our members and people like you.",
    donate: "Donate now",
    join: "Join the team",
    meaning: "Jukto borno is Bangla for a conjunct letter: two letters joined into one.",
    explore: "Find your way around",
    doors: {
      programs: { t: "Our programs", d: "Every program we have run, with photos and full accounts." },
      members: { t: "Principal members", d: "The people who run the organization, each with a public profile." },
      upcoming: { t: "What comes next", d: "Programs that need volunteers and funds right now." },
      donate: { t: "Give through bKash", d: "Send money, enter the transaction ID, and see where it goes." },
    },
    latest: "Latest programs",
    allPrograms: "See all programs",
    next: "Next program",
  },
  fund: { balance: "In the fund today", received: "Received so far", spent: "Spent on programs", week: "Supporters this week", updated: "Updated 2 Dec 2026" },
  about: {
    title: "About us",
    lead: "We are students and young people who decided not to wait for someone else to help.",
    storyTitle: "How it started",
    story: [
      "Jukto Borno began on 1 September 2024 with a small group of friends and a shared monthly fund. Eleven days later the floods came, and that became our first program.",
      "Since then every member pays a monthly contribution, every program is planned in a meeting, and every taka spent is posted with a receipt.",
    ],
    nameTitle: "Why the name",
    name: "In Bangla, a jukto borno is a conjunct letter: two letters written as one, making a sound neither could make alone. That is the idea behind the organization.",
    workTitle: "What we do",
    milestonesTitle: "Our journey so far",
    milestones: [
      ["Sep 2024", "Organization founded, first flood response"],
      ["Dec 2024", "First winter blanket distribution"],
      ["Mar 2025", "First Ramadan iftar program"],
      ["Sep 2026", "Two years, 20 programs"],
      ["Dec 2026", "22 programs and counting"],
    ] as [string, string][],
    valuesTitle: "How we work",
    values: [
      ["Every taka is shown", "Money in and money out are published, with receipts."],
      ["Lists before handouts", "We visit and list families before a distribution, so help reaches the right people."],
      ["Members pay first", "Every principal member pays a monthly contribution before asking anyone else."],
    ] as [string, string][],
  },
  programs: {
    title: "Programs",
    lead: "Every program we have run, with what we did, who it reached and how the money was spent.",
    all: "All",
    reached: "people reached",
    open: "Open program",
    back: "All programs",
    facts: { date: "Date", place: "Place", reached: "People reached", volunteers: "Volunteers" },
    funding: "Funding",
    raised: "raised of",
    goal: "goal",
    story: "What we did",
    steps: "How it was done",
    gallery: "Photos",
    photo: "Photo",
    accounts: "Where the money went",
    item: "Item",
    amount: "Amount",
    total: "Total",
    receipts: "Receipt photos are attached to each expense.",
  },
  members: {
    title: "Principal members",
    lead: "The people who run Jukto Borno. Every member has a verified ID you can check.",
    view: "View profile",
    back: "All members",
    verified: "Verified member",
    info: { role: "Position", id: "Member ID", joined: "Member since", blood: "Blood group" },
    contact: "Contact",
    call: "Call",
    share: "Scan to share this profile",
    verifyCta: "Got a member ID? Check it here.",
    duties: "Responsibilities",
    about: "About",
    card: "Member card",
    cardType: "Principal member",
    since: "Since",
    open: "View profile",
    photo: "Photo",
  },
  upcoming: {
    title: "Upcoming programs",
    lead: "Programs being planned now. Give a few hours or help fund them.",
    needed: "volunteers needed",
    volunteer: "Volunteer for this",
    formTitle: "Volunteer form",
    name: "Your name",
    phone: "Phone number",
    hours: "Hours you can give",
    program: "Program",
    send: "Send request",
    sent: "Request sent. We will call you before the program.",
  },
  posts: { title: "Updates", lead: "News, thank-you notes and accounts, as they happen.", fb: "Facebook", ig: "Instagram" },
  donate: {
    title: "Donate",
    lead: "All donations go into one fund, and every expense is published.",
    how: "How to give",
    steps: ["Send money to our bKash number.", "Copy the transaction ID from the SMS.", "Fill in the form below. We match it automatically."],
    number: "bKash number",
    copy: "Copy number",
    copied: "Copied",
    qr: "Official QR code",
    form: "Tell us about your donation",
    name: "Your name (optional)",
    phone: "Phone number used",
    amount: "Amount (৳)",
    trx: "Transaction ID",
    submit: "Submit donation",
    submitted: "Thank you. We will confirm your donation once the payment is matched.",
    recent: "Recent supporters",
    where: "Recent spending",
  },
  contact: {
    title: "Contact",
    lead: "Questions, suggestions, or want to work with us? Write to us.",
    channels: "Reach us",
    form: "Send a message",
    name: "Name",
    phone: "Phone",
    subject: "Subject",
    message: "Message",
    send: "Send message",
    sent: "Message sent. We reply within two days.",
    map: "Map",
  },
  verify: {
    title: "Verify a member",
    lead: "Someone says they are from Jukto Borno? Enter their member ID to see their verified profile.",
    placeholder: "Member ID, for example JBOPM01",
    btn: "Verify",
    found: "This is a verified member of Jukto Borno Organization.",
    notFound: "No member has this ID. Check the ID and try again, or contact us.",
  },
  join: {
    title: "Join us",
    lead: "Give your time and skills. Tell us what you can do and we will get back to you.",
    name: "Full name",
    phone: "Phone number",
    email: "Email",
    area: "Where you live",
    interests: "What would you like to do?",
    roles: ["Field work", "Photo and video editing", "Design", "Accounts", "Writing", "Social media"],
    why: "Why do you want to join?",
    hours: "Hours per week",
    send: "Send application",
    sent: "Application sent. An admin will review it and contact you.",
  },
  login: { title: "Member login", lead: "For principal members and team. Your account is activated after an admin approves it.", email: "Email", password: "Password", btn: "Log in", forgot: "Forgot password?", signup: "Create an account", haveAccount: "Already have an account? Log in", name: "Full name", phone: "Phone number", blood: "Blood group", create: "Create account", created: "Account created. Check your email to confirm it, then an admin will approve your membership.", wrong: "Email or password is incorrect.", resetSent: "If this email has an account, a reset link is on its way.", signedIn: "You are logged in as", pending: "Your account is waiting for admin approval.", app: "The member app with your dashboard, tasks and chat is coming next.", signOut: "Log out" },
  footer: { tagline: "A volunteer humanitarian organization in Bangladesh, since 1 September 2024.", explore: "Explore", get: "Get involved", lang: "Language" },
};

type Dict = typeof en;

const bn: Dict = {
  sample: "ডিজাইন নমুনা। আসল তথ্য না দেওয়া পর্যন্ত ছবি, নাম আর সংখ্যাগুলো বসানো আছে।",
  common: { loading: "লোড হচ্ছে…", error: "এখন লোড করা যাচ্ছে না। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।", retry: "আবার চেষ্টা করুন", noPrograms: "এখনো কোনো প্রোগ্রাম প্রকাশ করা হয়নি।", noUpcoming: "এই মুহূর্তে কোনো আসন্ন প্রোগ্রাম নেই। কিছুদিন পর আবার দেখুন।", noMembers: "সদস্যদের প্রোফাইল শিগগিরই এখানে আসবে।", noPosts: "এখনো কোনো আপডেট নেই।", notFound: "এই পেজটি নেই।", backHome: "হোমে ফিরুন", stories: "গল্প", sending: "পাঠানো হচ্ছে…", failed: "পাঠানো যায়নি। তথ্যগুলো দেখে আবার চেষ্টা করুন।" },
  org: "যুক্তবর্ণ সংঘ",
  nav: { home: "হোম", about: "আমাদের কথা", programs: "প্রোগ্রাম", members: "প্রিন্সিপাল মেম্বার", upcoming: "আসন্ন", posts: "আপডেট", donate: "দান করুন", contact: "যোগাযোগ", verify: "সদস্য যাচাই", join: "যোগ দিন", login: "মেম্বার লগইন", menu: "মেনু", close: "বন্ধ" },
  home: {
    title: "বর্ণ মিলে যুক্তবর্ণ, মানুষ মিলে আমরা।",
    body: "বাংলাদেশের একটি স্বেচ্ছাসেবী মানবিক সংগঠন। ২০২৪ সালের সেপ্টেম্বর থেকে বন্যায় ত্রাণ, শীতে উষ্ণতা আর রমজানে খাবারের জন্য আমরা ২২টি প্রোগ্রাম করেছি। খরচ দিয়েছেন আমাদের সদস্য আর আপনাদের মতো মানুষ।",
    donate: "এখনই দান করুন",
    join: "টিমে যোগ দিন",
    meaning: "যুক্তবর্ণ মানে দুটি বর্ণ মিলে একটি বর্ণ।",
    explore: "কোথায় কী আছে",
    doors: {
      programs: { t: "আমাদের প্রোগ্রাম", d: "আমাদের সব প্রোগ্রাম, ছবি আর পুরো হিসাবসহ।" },
      members: { t: "প্রিন্সিপাল মেম্বার", d: "যাঁরা সংগঠন চালান, প্রত্যেকের আলাদা প্রোফাইল।" },
      upcoming: { t: "সামনে যা আসছে", d: "যে প্রোগ্রামগুলোতে এখন ভলান্টিয়ার আর ফান্ড দরকার।" },
      donate: { t: "বিকাশে দান", d: "টাকা পাঠান, ট্রানজেকশন আইডি দিন, আর দেখুন টাকা কোথায় যায়।" },
    },
    latest: "সাম্প্রতিক প্রোগ্রাম",
    allPrograms: "সব প্রোগ্রাম দেখুন",
    next: "পরের প্রোগ্রাম",
  },
  fund: { balance: "আজ ফান্ডে আছে", received: "এ পর্যন্ত এসেছে", spent: "প্রোগ্রামে খরচ", week: "এই সপ্তাহের সহায়তাকারী", updated: "হালনাগাদ ২ ডিসেম্বর ২০২৬" },
  about: {
    title: "আমাদের কথা",
    lead: "আমরা কয়েকজন ছাত্র আর তরুণ, যারা ঠিক করেছি অন্য কারো অপেক্ষায় না থেকে নিজেরাই সাহায্য করব।",
    storyTitle: "যেভাবে শুরু",
    story: [
      "২০২৪ সালের ১ সেপ্টেম্বর কয়েকজন বন্ধু আর একটি মাসিক ফান্ড নিয়ে যুক্তবর্ণের শুরু। এগারো দিন পর বন্যা এল, আর সেটাই হলো আমাদের প্রথম প্রোগ্রাম।",
      "তখন থেকে প্রত্যেক সদস্য মাসিক চাঁদা দেন, প্রতিটি প্রোগ্রাম মিটিংয়ে পরিকল্পনা হয়, আর খরচ করা প্রতিটি টাকা রসিদসহ প্রকাশ করা হয়।",
    ],
    nameTitle: "নাম কেন যুক্তবর্ণ",
    name: "যুক্তবর্ণ মানে দুটি বর্ণ মিলে একটি বর্ণ, যা এমন একটি ধ্বনি তৈরি করে যা কোনোটি একা পারে না। সংগঠনের ভাবনাও এটাই।",
    workTitle: "আমরা যা করি",
    milestonesTitle: "এ পর্যন্ত আমাদের পথ",
    milestones: [
      ["সেপ্টে ২০২৪", "সংগঠন প্রতিষ্ঠা, প্রথম বন্যা সহায়তা"],
      ["ডিসে ২০২৪", "প্রথম শীতের কম্বল বিতরণ"],
      ["মার্চ ২০২৫", "প্রথম রমজান ইফতার প্রোগ্রাম"],
      ["সেপ্টে ২০২৬", "দুই বছর, ২০টি প্রোগ্রাম"],
      ["ডিসে ২০২৬", "২২টি প্রোগ্রাম, এবং চলছে"],
    ],
    valuesTitle: "আমরা যেভাবে কাজ করি",
    values: [
      ["প্রতিটি টাকার হিসাব", "যত টাকা আসে আর যত খরচ হয়, সব রসিদসহ প্রকাশ করা হয়।"],
      ["আগে তালিকা, পরে বিতরণ", "বিতরণের আগে আমরা ঘুরে ঘুরে পরিবারের তালিকা করি, যাতে সাহায্য ঠিক মানুষের কাছে যায়।"],
      ["আগে সদস্যরা দেন", "অন্য কারো কাছে চাওয়ার আগে প্রত্যেক প্রিন্সিপাল মেম্বার মাসিক চাঁদা দেন।"],
    ],
  },
  programs: {
    title: "প্রোগ্রাম",
    lead: "আমাদের সব প্রোগ্রাম: কী করেছি, কারা উপকার পেয়েছেন, আর টাকা কীভাবে খরচ হয়েছে।",
    all: "সব",
    reached: "জন উপকৃত",
    open: "প্রোগ্রাম দেখুন",
    back: "সব প্রোগ্রাম",
    facts: { date: "তারিখ", place: "জায়গা", reached: "উপকৃত মানুষ", volunteers: "ভলান্টিয়ার" },
    funding: "ফান্ড",
    raised: "উঠেছে, লক্ষ্য",
    goal: "",
    story: "আমরা যা করেছি",
    steps: "যেভাবে কাজটা হয়েছে",
    gallery: "ছবি",
    photo: "ছবি",
    accounts: "টাকা কোথায় খরচ হলো",
    item: "খাত",
    amount: "পরিমাণ",
    total: "মোট",
    receipts: "প্রতিটি খরচের সাথে রসিদের ছবি যুক্ত আছে।",
  },
  members: {
    title: "প্রিন্সিপাল মেম্বার",
    lead: "যাঁরা যুক্তবর্ণ চালান। প্রত্যেক সদস্যের একটি ভেরিফাইড আইডি আছে, যা আপনি যাচাই করতে পারেন।",
    view: "প্রোফাইল দেখুন",
    back: "সব সদস্য",
    verified: "ভেরিফাইড সদস্য",
    info: { role: "পদ", id: "মেম্বার আইডি", joined: "সদস্য হয়েছেন", blood: "রক্তের গ্রুপ" },
    contact: "যোগাযোগ",
    call: "কল করুন",
    share: "স্ক্যান করে প্রোফাইল শেয়ার করুন",
    verifyCta: "কারো মেম্বার আইডি আছে? এখানে যাচাই করুন।",
    duties: "দায়িত্ব",
    about: "পরিচয়",
    card: "মেম্বার কার্ড",
    cardType: "প্রিন্সিপাল মেম্বার",
    since: "সদস্য",
    open: "প্রোফাইল দেখুন",
    photo: "ছবি",
  },
  upcoming: {
    title: "আসন্ন প্রোগ্রাম",
    lead: "যে প্রোগ্রামগুলোর পরিকল্পনা চলছে। কয়েক ঘণ্টা সময় দিন, অথবা ফান্ডে সাহায্য করুন।",
    needed: "জন ভলান্টিয়ার দরকার",
    volunteer: "ভলান্টিয়ার হিসেবে নাম দিন",
    formTitle: "ভলান্টিয়ার ফর্ম",
    name: "আপনার নাম",
    phone: "ফোন নাম্বার",
    hours: "কত ঘণ্টা দিতে পারবেন",
    program: "প্রোগ্রাম",
    send: "আবেদন পাঠান",
    sent: "আবেদন পাঠানো হয়েছে। প্রোগ্রামের আগে আমরা আপনাকে কল করব।",
  },
  posts: { title: "আপডেট", lead: "খবর, ধন্যবাদ আর হিসাব, যখন যা ঘটে।", fb: "ফেসবুক", ig: "ইনস্টাগ্রাম" },
  donate: {
    title: "দান করুন",
    lead: "সব দান একটি ফান্ডে জমা হয়, আর প্রতিটি খরচ প্রকাশ করা হয়।",
    how: "যেভাবে দেবেন",
    steps: ["আমাদের বিকাশ নাম্বারে সেন্ড মানি করুন।", "SMS থেকে ট্রানজেকশন আইডি কপি করুন।", "নিচের ফর্মটি পূরণ করুন। আমরা নিজে থেকেই মিলিয়ে নেব।"],
    number: "বিকাশ নাম্বার",
    copy: "নাম্বার কপি করুন",
    copied: "কপি হয়েছে",
    qr: "অফিসিয়াল QR কোড",
    form: "আপনার দানের তথ্য দিন",
    name: "আপনার নাম (ঐচ্ছিক)",
    phone: "যে নাম্বার থেকে পাঠিয়েছেন",
    amount: "পরিমাণ (৳)",
    trx: "ট্রানজেকশন আইডি",
    submit: "দানের তথ্য জমা দিন",
    submitted: "ধন্যবাদ। পেমেন্ট মিলে গেলে আমরা আপনার দান নিশ্চিত করব।",
    recent: "সাম্প্রতিক দাতা",
    where: "সাম্প্রতিক খরচ",
  },
  contact: {
    title: "যোগাযোগ",
    lead: "প্রশ্ন, পরামর্শ, বা একসাথে কাজ করতে চান? আমাদের লিখুন।",
    channels: "যেভাবে পাবেন",
    form: "মেসেজ পাঠান",
    name: "নাম",
    phone: "ফোন",
    subject: "বিষয়",
    message: "মেসেজ",
    send: "মেসেজ পাঠান",
    sent: "মেসেজ পাঠানো হয়েছে। দুই দিনের মধ্যে উত্তর দেব।",
    map: "ম্যাপ",
  },
  verify: {
    title: "সদস্য যাচাই",
    lead: "কেউ নিজেকে যুক্তবর্ণের সদস্য বলছেন? তাঁর মেম্বার আইডি দিয়ে ভেরিফাইড প্রোফাইল দেখুন।",
    placeholder: "মেম্বার আইডি, যেমন JBOPM01",
    btn: "যাচাই করুন",
    found: "ইনি যুক্তবর্ণ সংঘের একজন ভেরিফাইড সদস্য।",
    notFound: "এই আইডির কোনো সদস্য নেই। আইডিটি আবার দেখে চেষ্টা করুন, অথবা আমাদের সাথে যোগাযোগ করুন।",
  },
  join: {
    title: "যোগ দিন",
    lead: "আপনার সময় আর দক্ষতা দিন। আপনি কী পারেন জানান, আমরা যোগাযোগ করব।",
    name: "পুরো নাম",
    phone: "ফোন নাম্বার",
    email: "ইমেইল",
    area: "কোথায় থাকেন",
    interests: "কী কাজ করতে চান?",
    roles: ["মাঠের কাজ", "ছবি ও ভিডিও এডিটিং", "ডিজাইন", "হিসাব", "লেখালেখি", "সোশ্যাল মিডিয়া"],
    why: "কেন যোগ দিতে চান?",
    hours: "সপ্তাহে কত ঘণ্টা",
    send: "আবেদন পাঠান",
    sent: "আবেদন পাঠানো হয়েছে। একজন অ্যাডমিন দেখে আপনার সাথে যোগাযোগ করবেন।",
  },
  login: { title: "মেম্বার লগইন", lead: "প্রিন্সিপাল মেম্বার আর টিমের জন্য। অ্যাডমিন অনুমোদন দিলে অ্যাকাউন্ট চালু হবে।", email: "ইমেইল", password: "পাসওয়ার্ড", btn: "লগইন", forgot: "পাসওয়ার্ড ভুলে গেছেন?", signup: "অ্যাকাউন্ট খুলুন", haveAccount: "অ্যাকাউন্ট আছে? লগইন করুন", name: "পুরো নাম", phone: "ফোন নাম্বার", blood: "রক্তের গ্রুপ", create: "অ্যাকাউন্ট খুলুন", created: "অ্যাকাউন্ট খোলা হয়েছে। ইমেইল থেকে নিশ্চিত করুন, তারপর অ্যাডমিন আপনার সদস্যপদ অনুমোদন করবেন।", wrong: "ইমেইল বা পাসওয়ার্ড ভুল।", resetSent: "এই ইমেইলে অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হয়েছে।", signedIn: "আপনি লগইন করেছেন:", pending: "আপনার অ্যাকাউন্ট অ্যাডমিনের অনুমোদনের অপেক্ষায়।", app: "আপনার ড্যাশবোর্ড, টাস্ক আর চ্যাটসহ মেম্বার অ্যাপ আসছে।", signOut: "লগআউট" },
  footer: { tagline: "বাংলাদেশের একটি স্বেচ্ছাসেবী মানবিক সংগঠন, ১ সেপ্টেম্বর ২০২৪ থেকে।", explore: "ঘুরে দেখুন", get: "যুক্ত হোন", lang: "ভাষা" },
};

export { toBnDigits };

/** Global settings editable from the admin app (same in both languages). */
export const defaultSettings = {
  bkash: "", nagad: "", rocket: "", qr_image: "", phone: "", email: "", address: "", map_embed: "",
  facebook: "", instagram: "", youtube: "", whatsapp: "", linkedin: "",
  fund_manual: "", fund_manual_balance: "", fund_manual_received: "", fund_manual_spent: "",
};
export type Settings = typeof defaultSettings;


// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setPath(obj: any, path: string[], value: string) {
  let o = obj;
  for (let i = 0; i < path.length - 1; i++) {
    if (o[path[i]] == null || typeof o[path[i]] !== "object") return;
    o = o[path[i]];
  }
  const last = path[path.length - 1];
  if (!(last in o)) return;
  if (Array.isArray(o[last])) {
    try { const v = JSON.parse(value); if (Array.isArray(v)) o[last] = v; } catch { /* ignore bad list */ }
  } else if (typeof o[last] === "string") o[last] = value;
}

interface Ctx {
  lang: Lang;
  t: Dict;
  settings: Settings;
  setLang: (l: Lang) => void;
  num: (v: string | number) => string;
  money: (n: number) => string;
  b: (v: Bi) => string;
}
const I18nContext = createContext<Ctx | null>(null);

function readStoredLang(): Lang {
  try {
    return localStorage.getItem("jb-lang") === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readStoredLang);
  const [merged, setMerged] = useState<{ en: Dict; bn: Dict; settings: Settings }>({ en, bn, settings: defaultSettings });
  useEffect(() => {
    api.content().then((rows) => {
      const e = structuredClone(en), b2 = structuredClone(bn), st = { ...defaultSettings };
      for (const r of rows) {
        const path = r.key.split(".");
        if (path[0] === "settings") {
          if (path[1] in st && r.en) st[path[1] as keyof Settings] = r.en;
          continue;
        }
        if (r.en) setPath(e, path, r.en);
        if (r.bn || r.en) setPath(b2, path, r.bn || r.en);
      }
      setMerged({ en: e, bn: b2, settings: st });
    }).catch(() => { /* keep built-in text */ });
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("jb-lang", l); } catch { /* storage unavailable */ }
  };
  const num = (v: string | number) => (lang === "bn" ? toBnDigits(v) : String(v));
  const money = (n: number) => "৳ " + num(Math.round(n).toLocaleString("en-IN"));
  const b = (v: Bi) => v[lang];
  return <I18nContext.Provider value={{ lang, t: merged[lang], settings: merged.settings, setLang, num, money, b }}>{children}</I18nContext.Provider>;
}

/** Built-in English and Bangla text: the admin app lists these keys and saves overrides to site_content. */
export const defaultText = { en, bn };

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n outside provider");
  return ctx;
}
