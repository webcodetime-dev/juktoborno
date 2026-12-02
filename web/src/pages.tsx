import { useState, type FormEvent } from "react";
import { useI18n } from "./i18n";
import { Link } from "./router";
import { Cover, Field, Frame, MemberCard, PageHead, Sent } from "./components";
import { BKASH, DONORS, DUTIES, EXPENSES, FUND, KIND_LABEL, MEMBERS, POSTS, PROGRAMS, STORY, TIMELINE, UPCOMING, type Kind, type Program } from "./data";
import logoFull from "./assets/logo-full.webp";
import coverMember from "./assets/cover-member.webp";

/* ---------- shared bits ---------- */

function FundStrip() {
  const { t, money, num } = useI18n();
  return (
    <section className="fund">
      <div className="wrap fund-in">
        <div className="fund-main">
          <span className="lbl">{t.fund.balance}</span>
          <strong><i className="live" aria-hidden="true" />{money(FUND.balance)}</strong>
        </div>
        <dl className="fund-list">
          <div><dt>{t.fund.received}</dt><dd>{money(FUND.received)}</dd></div>
          <div><dt>{t.fund.spent}</dt><dd>{money(FUND.spent)}</dd></div>
          <div><dt>{t.fund.week}</dt><dd>{num(FUND.week)}</dd></div>
        </dl>
        <span className="fund-date">{t.fund.updated}</span>
      </div>
    </section>
  );
}

function ProgramCard({ p }: { p: Program }) {
  const { t, b, num } = useI18n();
  return (
    <Link to={`program-${p.slug}`} className="pcard">
      <Cover kind={p.kind} label={b(p.date)} />
      <div className="pcard-body">
        <span className="pcard-kind">{b(KIND_LABEL[p.kind])}</span>
        <h3>{b(p.title)}</h3>
        <p>{b(p.summary)}</p>
        <span className="pcard-meta"><strong>{num(p.reached)}</strong> {t.programs.reached}</span>
      </div>
    </Link>
  );
}

/* ---------- Home ---------- */

export function Home() {
  const { t, b, num } = useI18n();
  const doors = [
    ["programs", "প্রোগ্রাম", t.home.doors.programs],
    ["members", "সদস্য", t.home.doors.members],
    ["upcoming", "আসছে", t.home.doors.upcoming],
    ["donate", "দান", t.home.doors.donate],
  ] as const;
  const next = UPCOMING[0];
  return (
    <>
      <section className="hero">
        <div className="wrap hero-in">
          <div className="hero-logo">
            <span className="sunglow" aria-hidden="true" />
            <img src={logoFull} alt={t.org} width={907} height={1160} />
          </div>
          <div className="hero-copy">
            <h1>{t.home.title}</h1>
            <p className="lead">{t.home.body}</p>
            <div className="btns">
              <Link to="donate" className="btn btn-gold">{t.home.donate}</Link>
              <Link to="join" className="btn btn-line">{t.home.join}</Link>
            </div>
            <p className="meaning"><span lang="bn">ক + ত = ক্ত</span>{t.home.meaning}</p>
          </div>
        </div>
      </section>

      <FundStrip />

      <section className="sec wrap">
        <h2 className="h2">{t.home.explore}</h2>
        <div className="doors">
          {doors.map(([to, word, d]) => (
            <Link key={to} to={to} className={`door door-${to}`}>
              <span className="door-word" lang="bn" aria-hidden="true">{word}</span>
              <span className="door-text">
                <span className="door-title">{d.t}</span>
                <span className="door-desc">{d.d}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="sec wrap">
        <div className="sec-head">
          <h2 className="h2">{t.home.latest}</h2>
          <Link to="programs" className="tlink">{t.home.allPrograms}</Link>
        </div>
        <div className="pgrid">
          {PROGRAMS.slice(0, 3).map((p) => <ProgramCard key={p.slug} p={p} />)}
        </div>
      </section>

      <section className="sec wrap">
        <div className="next">
          <div className="datebox"><strong>{num(next.day)}</strong><span>{b(next.month)} {num(next.year)}</span></div>
          <div className="next-copy">
            <span className="kicker">{t.home.next}</span>
            <h2 className="h2">{b(next.title)}</h2>
            <p>{b(next.body)}</p>
            <p className="muted">{b(next.place)} — {num(next.needed)} {t.upcoming.needed}</p>
          </div>
          <Link to="upcoming" className="btn btn-gold">{t.upcoming.volunteer}</Link>
        </div>
      </section>

      <JoinBand />
    </>
  );
}

function JoinBand() {
  const { t } = useI18n();
  return (
    <section className="joinband">
      <div className="wrap joinband-in">
        <h2>{t.join.lead}</h2>
        <Link to="join" className="btn btn-black">{t.home.join}</Link>
      </div>
    </section>
  );
}

/* ---------- About ---------- */

export function About() {
  const { t, b, num } = useI18n();
  const kinds: Kind[] = ["flood", "winter", "ramadan"];
  const counts: Record<Kind, number> = { flood: 7, winter: 9, ramadan: 6 };
  return (
    <>
      <PageHead title={t.about.title} lead={t.about.lead} ghost="আমরা" />
      <section className="sec wrap about-grid">
        <div className="prose">
          <h2 className="h3">{t.about.storyTitle}</h2>
          {t.about.story.map((s, i) => <p key={i}>{s}</p>)}
          <h2 className="h3">{t.about.nameTitle}</h2>
          <p>{t.about.name}</p>
        </div>
        <figure className="about-logo">
          <img src={logoFull} alt={t.org} width={907} height={1160} />
        </figure>
      </section>

      <section className="sec wrap">
        <h2 className="h2">{t.about.workTitle}</h2>
        <div className="kinds">
          {kinds.map((k) => (
            <Link key={k} to="programs" className="kind">
              <Cover kind={k} />
              <h3>{b(KIND_LABEL[k])}</h3>
              <span className="muted">{num(counts[k])} {t.nav.programs.toLowerCase()}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="sec wrap two">
        <div>
          <h2 className="h2">{t.about.milestonesTitle}</h2>
          <ol className="journey">
            {t.about.milestones.map(([d, e]) => (
              <li key={d}><span className="journey-date">{d}</span><span>{e}</span></li>
            ))}
          </ol>
        </div>
        <div>
          <h2 className="h2">{t.about.valuesTitle}</h2>
          <ul className="values">
            {t.about.values.map(([h, p]) => (
              <li key={h}><h3>{h}</h3><p>{p}</p></li>
            ))}
          </ul>
        </div>
      </section>
      <JoinBand />
    </>
  );
}

/* ---------- Programs ---------- */

export function Programs() {
  const { t, b } = useI18n();
  const [filter, setFilter] = useState<Kind | "all">("all");
  const list = PROGRAMS.filter((p) => filter === "all" || p.kind === filter);
  return (
    <>
      <PageHead title={t.programs.title} lead={t.programs.lead} ghost="প্রোগ্রাম" />
      <section className="sec wrap">
        <div className="chips" role="group">
          {(["all", "flood", "winter", "ramadan"] as const).map((k) => (
            <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {k === "all" ? t.programs.all : b(KIND_LABEL[k])}
            </button>
          ))}
        </div>
        <div className="pgrid">
          {list.map((p) => <ProgramCard key={p.slug} p={p} />)}
        </div>
      </section>
    </>
  );
}

export function ProgramDetail({ slug }: { slug: string }) {
  const { t, b, num, money } = useI18n();
  const p = PROGRAMS.find((x) => x.slug === slug) ?? PROGRAMS[0];
  const pct = Math.min(100, Math.round((p.raised / p.budget) * 100));
  const total = EXPENSES.reduce((s, e) => s + e.amount, 0);
  return (
    <>
      <section className="pd-hero">
        <div className="wrap">
          <Link to="programs" className="crumb-link">{t.programs.back}</Link>
          <div className="pd-grid">
            <Cover kind={p.kind} className="pd-cover" />
            <div>
              <span className="kicker">{b(KIND_LABEL[p.kind])}</span>
              <h1 className="h1">{b(p.title)}</h1>
              <p className="lead">{b(p.summary)}</p>
              <dl className="facts">
                <div><dt>{t.programs.facts.date}</dt><dd>{b(p.date)}</dd></div>
                <div><dt>{t.programs.facts.place}</dt><dd>{b(p.place)}</dd></div>
                <div><dt>{t.programs.facts.reached}</dt><dd>{num(p.reached)}</dd></div>
                <div><dt>{t.programs.facts.volunteers}</dt><dd>{num(p.volunteers)}</dd></div>
              </dl>
              <div className="meter">
                <div className="meter-top"><span>{t.programs.funding}</span><span>{money(p.raised)} {t.programs.raised} {money(p.budget)} {t.programs.goal}</span></div>
                <div className="meter-bar"><span style={{ width: `${pct}%` }} /></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec wrap two">
        <div className="prose">
          <h2 className="h3">{t.programs.story}</h2>
          {STORY[p.kind].map((s, i) => <p key={i}>{b(s)}</p>)}
        </div>
        <div>
          <h2 className="h3">{t.programs.steps}</h2>
          <ol className="steps">
            {TIMELINE.map((s, i) => <li key={i}><span className="n">{num(i + 1)}</span>{b(s)}</li>)}
          </ol>
        </div>
      </section>

      <section className="sec wrap">
        <h2 className="h3">{t.programs.gallery}</h2>
        <div className="gallery">
          {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="ph"><span>{t.programs.photo} {num(i)}</span></div>)}
        </div>
      </section>

      <section className="sec wrap">
        <h2 className="h3">{t.programs.accounts}</h2>
        <table className="tbl">
          <thead><tr><th>{t.programs.item}</th><th className="r">{t.programs.amount}</th></tr></thead>
          <tbody>
            {EXPENSES.map((e) => <tr key={e.what.en}><td>{b(e.what)}</td><td className="r">{money(e.amount)}</td></tr>)}
          </tbody>
          <tfoot><tr><td>{t.programs.total}</td><td className="r">{money(total)}</td></tr></tfoot>
        </table>
        <p className="muted small">{t.programs.receipts}</p>
      </section>
    </>
  );
}

/* ---------- Members ---------- */

export function Members() {
  const { t, b, lang } = useI18n();
  const [lead, ...rest] = MEMBERS;
  return (
    <>
      <PageHead title={t.members.title} lead={t.members.lead} ghost="সদস্য" />
      <section className="sec wrap">
        <Link to={`member-${lead.slug}`} className="roster-lead">
          <Frame alt={b(lead.name)} mono={lead.mono} className="frame-lead" />
          <div className="roster-lead-copy">
            <span className="role-bn" lang="bn">{lead.role.bn}</span>
            <h2 className="roster-lead-name">{b(lead.name)}</h2>
            <p className="roster-lead-role">{lang === "en" && b(lead.role)}<span className="idtext">{lead.id}</span></p>
            <p className="lead">{b(lead.bio)}</p>
            <span className="tlink">{t.members.open}</span>
          </div>
        </Link>
        <ul className="roster">
          {rest.map((m) => (
            <li key={m.slug}>
              <Link to={`member-${m.slug}`} className="rcard">
                <Frame alt={b(m.name)} mono={m.mono} />
                <span className="rcard-role-bn" lang="bn">{m.role.bn}</span>
                <span className="rcard-name">{b(m.name)}</span>
                <span className="rcard-role">{lang === "en" && b(m.role)}<span className="idtext">{m.id}</span></span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="verify-cta"><Link to="verify" className="tlink">{t.members.verifyCta}</Link></p>
      </section>
    </>
  );
}

export function MemberDetail({ slug }: { slug: string }) {
  const { t, b, num } = useI18n();
  const m = MEMBERS.find((x) => x.slug === slug) ?? MEMBERS[0];
  const duties = DUTIES[m.slug] ?? [];
  return (
    <>
      <section className="pf-cover" style={{ backgroundImage: `url(${coverMember})` }}>
        <div className="wrap"><Link to="members" className="crumb-link on-cover">{t.members.back}</Link></div>
      </section>
      <section className="wrap pf-head">
        <Frame alt={b(m.name)} mono={m.mono} className="frame-profile" />
        <div className="pf-id">
          <span className="badge"><i aria-hidden="true" />{t.members.verified}</span>
          <h1 className="pf-name">{b(m.name)}</h1>
          <p className="pf-role"><span lang="bn" className="role-bn">{m.role.bn}</span><span>{m.role.en}</span></p>
          <div className="pf-links">
            <a href="#contact">Facebook</a>
            <a href="#contact">WhatsApp</a>
            <a href="#contact">{t.members.call}</a>
          </div>
        </div>
      </section>
      <section className="sec wrap pf-body">
        <div>
          <h2 className="h3">{t.members.about}</h2>
          <p className="lead">{b(m.bio)}</p>
          {duties.length > 0 && (
            <>
              <h2 className="h3 pf-sub">{t.members.duties}</h2>
              <ol className="duties">
                {duties.map((d, i) => <li key={i}><span className="n">{num(i + 1)}</span>{b(d)}</li>)}
              </ol>
            </>
          )}
          <dl className="info">
            <div><dt>{t.members.info.role}</dt><dd>{b(m.role)}</dd></div>
            <div><dt>{t.members.info.id}</dt><dd className="mono-id">{m.id}</dd></div>
            <div><dt>{t.members.info.joined}</dt><dd>{b(m.joined)}</dd></div>
            <div><dt>{t.members.info.blood}</dt><dd>{m.blood}</dd></div>
          </dl>
        </div>
        <aside className="pf-side">
          <h2 className="h4">{t.members.card}</h2>
          <MemberCard name={b(m.name)} role={b(m.role)} id={m.id} since={b(m.joined)} mono={m.mono} />
          <p className="muted small">{t.members.share}</p>
        </aside>
      </section>
    </>
  );
}

/* ---------- Upcoming ---------- */

export function Upcoming() {
  const { t, b, num } = useI18n();
  const [pick, setPick] = useState(UPCOMING[0].slug);
  const [sent, setSent] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); setSent(true); };
  return (
    <>
      <PageHead title={t.upcoming.title} lead={t.upcoming.lead} ghost="আসছে" />
      <section className="sec wrap">
        <ul className="ulist">
          {UPCOMING.map((u) => (
            <li key={u.slug} className="uitem">
              <div className="datebox"><strong>{num(u.day)}</strong><span>{b(u.month)} {num(u.year)}</span></div>
              <div>
                <span className="kicker">{b(KIND_LABEL[u.kind])}</span>
                <h2 className="h3">{b(u.title)}</h2>
                <p>{b(u.body)}</p>
                <p className="muted">{b(u.place)} — {num(u.needed)} {t.upcoming.needed}</p>
              </div>
              <a href="#upcoming" className="btn btn-gold" onClick={(e) => { e.preventDefault(); setPick(u.slug); document.getElementById("vform")?.scrollIntoView({ behavior: "smooth" }); }}>{t.upcoming.volunteer}</a>
            </li>
          ))}
        </ul>
      </section>
      <section className="sec wrap">
        <form id="vform" className="form panel" onSubmit={submit}>
          <h2 className="h3">{t.upcoming.formTitle}</h2>
          <div className="form-grid">
            <Field label={t.upcoming.program}>
              <select value={pick} onChange={(e) => setPick(e.target.value)}>
                {UPCOMING.map((u) => <option key={u.slug} value={u.slug}>{b(u.title)}</option>)}
              </select>
            </Field>
            <Field label={t.upcoming.name}><input required /></Field>
            <Field label={t.upcoming.phone}><input required inputMode="tel" /></Field>
            <Field label={t.upcoming.hours}><input inputMode="numeric" /></Field>
          </div>
          <button className="btn btn-gold" type="submit">{t.upcoming.send}</button>
          {sent && <Sent text={t.upcoming.sent} />}
        </form>
      </section>
    </>
  );
}

/* ---------- Posts ---------- */

export function Posts() {
  const { t, b } = useI18n();
  return (
    <>
      <PageHead title={t.posts.title} lead={t.posts.lead} ghost="খবর" />
      <section className="sec wrap">
        <ul className="posts">
          {POSTS.map((p) => (
            <li key={p.title.en}>
              <time>{b(p.date)}</time>
              <div>
                <h2 className="h3">{b(p.title)}</h2>
                <p>{b(p.body)}</p>
                <span className="post-links"><a href="#posts">{t.posts.fb}</a><a href="#posts">{t.posts.ig}</a></span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/* ---------- Donate ---------- */

export function Donate() {
  const { t, b, num, money } = useI18n();
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState(false);
  const [amount, setAmount] = useState("500");
  const copy = async () => {
    try { await navigator.clipboard.writeText(BKASH); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ }
  };
  return (
    <>
      <PageHead title={t.donate.title} lead={t.donate.lead} ghost="দান" />
      <FundStrip />
      <section className="sec wrap donate">
        <div>
          <h2 className="h3">{t.donate.how}</h2>
          <ol className="steps">
            {t.donate.steps.map((s, i) => <li key={i}><span className="n">{num(i + 1)}</span>{s}</li>)}
          </ol>
          <div className="bkash">
            <div>
              <span className="lbl">{t.donate.number}</span>
              <strong className="bkash-no">{BKASH}</strong>
              <button className="btn btn-line btn-sm" onClick={copy}>{copied ? t.donate.copied : t.donate.copy}</button>
            </div>
            <div className="qr"><span>{t.donate.qr}</span></div>
          </div>
          <form className="form panel" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
            <h2 className="h3">{t.donate.form}</h2>
            <div className="amounts" role="group">
              {["200", "500", "1000", "2000"].map((a) => (
                <button type="button" key={a} aria-pressed={amount === a} onClick={() => setAmount(a)}>{money(Number(a))}</button>
              ))}
            </div>
            <div className="form-grid">
              <Field label={t.donate.amount}><input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" required /></Field>
              <Field label={t.donate.trx}><input required autoCapitalize="characters" /></Field>
              <Field label={t.donate.phone}><input required inputMode="tel" /></Field>
              <Field label={t.donate.name}><input /></Field>
            </div>
            <button className="btn btn-gold" type="submit">{t.donate.submit}</button>
            {sent && <Sent text={t.donate.submitted} />}
          </form>
        </div>
        <aside className="donate-side">
          <div className="panel">
            <h2 className="h4">{t.donate.recent}</h2>
            <ul className="rows">
              {DONORS.map((d, i) => <li key={i}><span>{b(d.name)}<small>{b(d.when)}</small></span><strong>{money(d.amount)}</strong></li>)}
            </ul>
          </div>
          <div className="panel">
            <h2 className="h4">{t.donate.where}</h2>
            <ul className="rows">
              {EXPENSES.slice(0, 3).map((e) => <li key={e.what.en}><span>{b(e.what)}</span><strong>{money(e.amount)}</strong></li>)}
            </ul>
            <Link to={`program-${PROGRAMS[0].slug}`} className="tlink">{b(PROGRAMS[0].title)}</Link>
          </div>
        </aside>
      </section>
    </>
  );
}

/* ---------- Contact ---------- */

export function Contact() {
  const { t } = useI18n();
  const [sent, setSent] = useState(false);
  return (
    <>
      <PageHead title={t.contact.title} lead={t.contact.lead} ghost="যোগাযোগ" />
      <section className="sec wrap contact">
        <div>
          <h2 className="h3">{t.contact.channels}</h2>
          <ul className="channels">
            <li><span>Phone</span><strong>01XXXXXXXXX</strong></li>
            <li><span>Email</span><strong>info@juktoborno.org</strong></li>
            <li><span>Facebook</span><a href="#contact">facebook.com/juktoborno</a></li>
            <li><span>WhatsApp</span><a href="#contact">01XXXXXXXXX</a></li>
          </ul>
          <div className="ph map"><span>{t.contact.map}</span></div>
        </div>
        <form className="form panel" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
          <h2 className="h3">{t.contact.form}</h2>
          <div className="form-grid">
            <Field label={t.contact.name}><input required /></Field>
            <Field label={t.contact.phone}><input inputMode="tel" /></Field>
          </div>
          <Field label={t.contact.subject}><input /></Field>
          <Field label={t.contact.message}><textarea rows={5} required /></Field>
          <button className="btn btn-gold" type="submit">{t.contact.send}</button>
          {sent && <Sent text={t.contact.sent} />}
        </form>
      </section>
    </>
  );
}

/* ---------- Verify ---------- */

export function Verify() {
  const { t, b } = useI18n();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<null | "none" | (typeof MEMBERS)[number]>(null);
  const run = (e: FormEvent) => {
    e.preventDefault();
    const m = MEMBERS.find((x) => x.id === q.trim().toUpperCase());
    setRes(m ?? "none");
  };
  return (
    <>
      <PageHead title={t.verify.title} lead={t.verify.lead} ghost="যাচাই" />
      <section className="sec wrap narrow">
        <form className="vsearch" onSubmit={run}>
          <label htmlFor="vid" className="sr-only">{t.verify.placeholder}</label>
          <input id="vid" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.verify.placeholder} autoCapitalize="characters" />
          <button className="btn btn-gold" type="submit">{t.verify.btn}</button>
        </form>
        {res === "none" && <p className="notice bad" role="status">{t.verify.notFound}</p>}
        {res && res !== "none" && (
          <div className="vresult" role="status">
            <p className="notice good">{t.verify.found}</p>
            <Link to={`member-${res.slug}`} className="vcard-link">
              <MemberCard name={b(res.name)} role={b(res.role)} id={res.id} since={b(res.joined)} mono={res.mono} />
            </Link>
          </div>
        )}
      </section>
    </>
  );
}

/* ---------- Join ---------- */

export function Join() {
  const { t } = useI18n();
  const [picked, setPicked] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const toggle = (r: string) => setPicked((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]));
  return (
    <>
      <PageHead title={t.join.title} lead={t.join.lead} ghost="যোগ দিন" />
      <section className="sec wrap narrow">
        <form className="form panel" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
          <div className="form-grid">
            <Field label={t.join.name}><input required /></Field>
            <Field label={t.join.phone}><input required inputMode="tel" /></Field>
            <Field label={t.join.email}><input type="email" /></Field>
            <Field label={t.join.area}><input /></Field>
          </div>
          <fieldset className="pick">
            <legend>{t.join.interests}</legend>
            <div className="chips">
              {t.join.roles.map((r) => (
                <button type="button" key={r} aria-pressed={picked.includes(r)} onClick={() => toggle(r)}>{r}</button>
              ))}
            </div>
          </fieldset>
          <div className="form-grid">
            <Field label={t.join.hours}><input inputMode="numeric" /></Field>
          </div>
          <Field label={t.join.why}><textarea rows={4} /></Field>
          <button className="btn btn-gold" type="submit">{t.join.send}</button>
          {sent && <Sent text={t.join.sent} />}
        </form>
      </section>
    </>
  );
}

/* ---------- Login ---------- */

export function Login() {
  const { t } = useI18n();
  return (
    <>
      <PageHead title={t.login.title} lead={t.login.lead} ghost="প্রবেশ" />
      <section className="sec wrap narrow">
        <form className="form panel login" onSubmit={(e) => e.preventDefault()}>
          <Field label={t.login.email}><input type="email" autoComplete="email" /></Field>
          <Field label={t.login.password}><input type="password" autoComplete="current-password" /></Field>
          <button className="btn btn-gold" type="submit">{t.login.btn}</button>
          <div className="login-links"><a href="#login">{t.login.forgot}</a><Link to="join">{t.login.signup}</Link></div>
        </form>
      </section>
    </>
  );
}
