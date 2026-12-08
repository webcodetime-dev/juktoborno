import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useI18n } from "./i18n";
import { Link } from "./router";
import { Cover, Field, Frame, LangSwitch, MemberCard, PageHead, QrFlip, Sent, SocialIcon, profileUrl } from "./components";
import { api, useLoad } from "./lib/api";
import { DEMO, supabase } from "./lib/supabase";
import { fmtDate, paragraphs, pick, relTime } from "./lib/format";
import type { Kind, Member, Post, Program, TeamMember } from "./lib/types";
import logoFull from "./assets/logo-full.webp";
import { Hero } from "./hero";
import { PhotoStrip } from "./photostrip";
import { StoryReel } from "./storyreel";
import coverMember from "./assets/cover-member.webp";

const KIND_LABEL: Record<Kind, { en: string; bn: string }> = {
  winter: { en: "Winter relief", bn: "শীতকালীন সহায়তা" },
  flood: { en: "Flood relief", bn: "বন্যায় ত্রাণ" },
  ramadan: { en: "Ramadan support", bn: "রমজান সহায়তা" },
  other: { en: "Other programs", bn: "অন্যান্য প্রোগ্রাম" },
};

function firstGrapheme(s: string) {
  const seg = new Intl.Segmenter("bn", { granularity: "grapheme" });
  for (const g of seg.segment(s.trim())) return g.segment;
  return "";
}
const monoFor = (m: Member) => firstGrapheme(String(m.bn?.position || m.position || m.full_name || "য"));
const roleBn = (m: Member) => String(m.bn?.position || m.position);
/** The position in the language the visitor chose. */
const roleIn = (m: Member, lang: string) => (lang === "bn" ? roleBn(m) : m.position || roleBn(m));

/* ---------- shared ---------- */

function Status({ loading, error, empty, emptyText, children }: { loading: boolean; error: string | null; empty?: boolean; emptyText?: string; children: ReactNode }) {
  const { t } = useI18n();
  if (loading) return <p className="state" role="status">{t.common.loading}</p>;
  if (error) return <p className="state state-bad" role="alert">{t.common.error}</p>;
  if (empty) return <p className="state">{emptyText}</p>;
  return <>{children}</>;
}

function FundStrip() {
  const { t, money, num, lang, settings } = useI18n();
  const { data } = useLoad(api.fund);
  const manual = ["on", "yes", "true", "1", "হ্যাঁ"].includes(settings.fund_manual.trim().toLowerCase());
  const f = manual
    ? { balance: Number(settings.fund_manual_balance || 0), received: Number(settings.fund_manual_received || 0), spent: Number(settings.fund_manual_spent || 0), supporters_week: data?.supporters_week ?? 0, last_updated: null }
    : data;
  return (
    <section className="fund" aria-busy={!f}>
      <div className="wrap fund-in">
        <div className="fund-main">
          <span className="lbl">{t.fund.balance}</span>
          <strong><i className="live" aria-hidden="true" />{f ? money(f.balance) : "৳ —"}</strong>
        </div>
        <dl className="fund-list">
          <div><dt>{t.fund.received}</dt><dd>{f ? money(f.received) : "—"}</dd></div>
          <div><dt>{t.fund.spent}</dt><dd>{f ? money(f.spent) : "—"}</dd></div>
          <div><dt>{t.fund.week}</dt><dd>{f ? num(f.supporters_week) : "—"}</dd></div>
        </dl>
        {f?.last_updated && <span className="fund-date">{fmtDate(f.last_updated, lang)}</span>}
      </div>
    </section>
  );
}

function ProgramCard({ p }: { p: Program }) {
  const { t, lang, num } = useI18n();
  return (
    <Link to={`program-${p.slug}`} className="pcard">
      <Cover kind={p.kind} label={fmtDate(p.program_date, lang)} src={p.cover_image} alt={pick(p, "title", lang)} />
      <div className="pcard-body">
        <span className="pcard-kind">{KIND_LABEL[p.kind][lang]}</span>
        <h3>{pick(p, "title", lang)}</h3>
        <p>{pick(p, "subtitle", lang)}</p>
        {p.people_reached > 0 && <span className="pcard-meta"><strong>{num(p.people_reached)}</strong> {t.programs.reached}</span>}
      </div>
    </Link>
  );
}

function DateBox({ iso }: { iso: string | null }) {
  const { lang } = useI18n();
  if (!iso) return null;
  return (
    <div className="datebox">
      <strong>{fmtDate(iso, lang, { day: "numeric" })}</strong>
      <span>{fmtDate(iso, lang, { month: "short", year: "numeric" })}</span>
    </div>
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

function useSubmit(fn: () => Promise<unknown>) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState("sending");
    try { await fn(); setState("sent"); } catch { setState("failed"); }
  };
  return { state, submit };
}

function SubmitRow({ state, label, sentText }: { state: string; label: string; sentText: string }) {
  const { t } = useI18n();
  return (
    <>
      <button className="btn btn-gold" type="submit" disabled={state === "sending" || state === "sent"}>{state === "sending" ? t.common.sending : label}</button>
      {state === "sent" && <Sent text={sentText} />}
      {state === "failed" && <p className="notice bad" role="alert">{t.common.failed}</p>}
    </>
  );
}

/* ---------- Home ---------- */

function PostPopup({ posts }: { posts: Post[] }) {
  const { lang } = useI18n();
  const p = posts.find((x) => x.popup_enabled && (!x.popup_expires_at || new Date(x.popup_expires_at).getTime() > Date.now()));
  const [open, setOpen] = useState(() => {
    if (!p) return false;
    try { return localStorage.getItem("jb-popup") !== p.id; } catch { return true; }
  });
  if (!p || !open) return null;
  const close = () => { setOpen(false); try { localStorage.setItem("jb-popup", p.id); } catch { /* ignore */ } };
  return (
    <div className="popup" role="dialog" aria-modal="true" aria-label={pick(p, "title", lang)}>
      <div className="popup-card">
        {p.image_url && <img src={p.image_url} alt="" />}
        <h2 className="h3">{pick(p, "title", lang)}</h2>
        <p>{pick(p, "description", lang)}</p>
        <div className="btns">
          {p.facebook_url && <a href={p.facebook_url} target="_blank" rel="noopener noreferrer" className="btn btn-gold" onClick={close}>{lang === "bn" ? "বিস্তারিত দেখুন" : "Read more"}</a>}
          <button className="btn btn-line" onClick={close}>{lang === "bn" ? "বন্ধ করুন" : "Close"}</button>
        </div>
      </div>
    </div>
  );
}

export function Home() {
  const { t, lang } = useI18n();
  const programs = useLoad(() => api.programs("completed"));
  const upcoming = useLoad(() => api.programs("upcoming"));
  const stories = useLoad(api.stories);
  const posts = useLoad(api.posts);
  const doors = [
    ["programs", "প্রোগ্রাম", t.home.doors.programs],
    ["members", "সদস্য", t.home.doors.members],
    ["upcoming", "আসছে", t.home.doors.upcoming],
    ["donate", "দান", t.home.doors.donate],
  ] as const;
  const next = upcoming.data?.[0];
  return (
    <>
      <Hero />
      <PhotoStrip />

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

      {stories.data && stories.data.stories.some((s) => stories.data!.groups.find((g) => g.id === s.group_id)?.placement !== "about") && (
        <section className="sec sreel-sec">
          <h2 className="h2 wrap">{t.home.ourStory}</h2>
          <StoryReel stories={[...stories.data.groups.filter((g) => g.placement !== "about").map((g) => g.id), ""].flatMap((gid) => stories.data!.stories.filter((s) => (s.group_id ?? "") === gid))} />
        </section>
      )}

      <section className="sec wrap">
        <div className="sec-head">
          <h2 className="h2">{t.home.latest}</h2>
          <Link to="programs" className="tlink">{t.home.allPrograms}</Link>
        </div>
        <Status loading={programs.loading} error={programs.error} empty={!programs.data?.length} emptyText={t.common.noPrograms}>
          <div className="pgrid">{programs.data?.slice(0, 3).map((p) => <ProgramCard key={p.slug} p={p} />)}</div>
        </Status>
      </section>

      {next && (
        <section className="sec wrap">
          <div className="next">
            <DateBox iso={next.program_date} />
            <div className="next-copy">
              <span className="kicker">{t.home.next}</span>
              <h2 className="h2">{pick(next, "title", lang)}</h2>
              <p>{pick(next, "subtitle", lang)}</p>
            </div>
            <Link to="upcoming" className="btn btn-gold">{t.upcoming.volunteer}</Link>
          </div>
        </section>
      )}

      <JoinBand />
      {posts.data && <PostPopup posts={posts.data} />}
    </>
  );
}

/* ---------- About ---------- */

export function About() {
  const { t, num, lang } = useI18n();
  const programs = useLoad(() => api.programs("completed"));
  const kinds: Kind[] = ["flood", "winter", "ramadan"];
  const count = (k: Kind) => programs.data?.filter((p) => p.kind === k).length ?? 0;
  const stories = useLoad(api.stories);
  const aboutGroups = (stories.data?.groups ?? []).filter((g) => g.placement === "about")
    .map((g) => ({ g, list: stories.data!.stories.filter((s) => s.group_id === g.id) }))
    .filter((x) => x.list.length > 0);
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

      {aboutGroups.map(({ g, list }) => (
        <section key={g.id} className="sec wrap about-cards">
          <h2 className="h2">{pick(g, "title", lang)}</h2>
          {g.subtitle && <p className="lead">{pick(g, "subtitle", lang)}</p>}
          <div className="pgrid">
            {list.map((s) => (
              <Link key={s.id} to={`story-${s.id}`} className="pcard">
                {s.image_url ? <div className="cover cover-photo"><img src={s.image_url} alt="" loading="lazy" /></div> : <Cover kind="other" />}
                <div className="pcard-body"><h3>{pick(s, "title", lang)}</h3><p>{pick(s, "subtitle", lang)}</p></div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="sec wrap">
        <h2 className="h2">{t.about.workTitle}</h2>
        <div className="kinds">
          {kinds.map((k) => (
            <Link key={k} to="programs" className="kind">
              <Cover kind={k} />
              <h3>{KIND_LABEL[k][lang]}</h3>
              {programs.data && <span className="muted">{num(count(k))} {t.nav.programs.toLowerCase()}</span>}
            </Link>
          ))}
        </div>
      </section>

      <section className="sec wrap two">
        <div>
          <h2 className="h2">{t.about.milestonesTitle}</h2>
          <ol className="journey">
            {t.about.milestones.map(([d, e]) => (
              <li key={d + e}><span className="journey-date">{d}</span><span>{e}</span></li>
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
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<Kind | "all">("all");
  const programs = useLoad(() => api.programs("completed"));
  const list = (programs.data ?? []).filter((p) => filter === "all" || p.kind === filter);
  const kinds = (["flood", "winter", "ramadan", "other"] as Kind[]).filter((k) => programs.data?.some((p) => p.kind === k));
  return (
    <>
      <PageHead title={t.programs.title} lead={t.programs.lead} ghost="প্রোগ্রাম" />
      <section className="sec wrap">
        <Status loading={programs.loading} error={programs.error} empty={!programs.data?.length} emptyText={t.common.noPrograms}>
          {kinds.length > 1 && (
            <div className="chips" role="group">
              {(["all", ...kinds] as const).map((k) => (
                <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                  {k === "all" ? t.programs.all : KIND_LABEL[k][lang]}
                </button>
              ))}
            </div>
          )}
          <div className="pgrid">{list.map((p) => <ProgramCard key={p.slug} p={p} />)}</div>
        </Status>
      </section>
    </>
  );
}

export function ProgramDetail({ slug }: { slug: string }) {
  const { t, num, money, lang } = useI18n();
  const res = useLoad(() => api.program(slug), [slug]);
  const p = res.data?.program;
  if (!res.loading && !res.error && !p) return <NotFound />;
  if (!p) return <section className="sec wrap"><Status loading={res.loading} error={res.error}>{null}</Status></section>;
  const expenses = res.data!.expenses;
  const pct = p.budget_goal > 0 ? Math.min(100, Math.round((p.fund_raised / p.budget_goal) * 100)) : 0;
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const story = paragraphs(pick(p, "description", lang));
  return (
    <>
      <section className="pd-hero">
        <div className="wrap">
          <Link to={p.type === "upcoming" ? "upcoming" : "programs"} className="crumb-link">{p.type === "upcoming" ? t.upcoming.title : t.programs.back}</Link>
          <div className="pd-grid">
            <Cover kind={p.kind} className="pd-cover" src={p.cover_image} alt={pick(p, "title", lang)} />
            <div>
              <span className="kicker">{KIND_LABEL[p.kind][lang]}</span>
              <h1 className="h1">{pick(p, "title", lang)}</h1>
              <p className="lead">{pick(p, "subtitle", lang)}</p>
              <dl className="facts">
                {p.program_date && <div><dt>{t.programs.facts.date}</dt><dd>{fmtDate(p.program_date, lang, { day: "numeric", month: "long", year: "numeric" })}</dd></div>}
                {p.location && <div><dt>{t.programs.facts.place}</dt><dd>{pick(p, "location", lang)}</dd></div>}
                {p.people_reached > 0 && <div><dt>{t.programs.facts.reached}</dt><dd>{num(p.people_reached)}</dd></div>}
                {p.volunteers_count > 0 && <div><dt>{t.programs.facts.volunteers}</dt><dd>{num(p.volunteers_count)}</dd></div>}
              </dl>
              {p.budget_goal > 0 && (
                <div className="meter">
                  <div className="meter-top"><span>{t.programs.funding}</span><span>{money(p.fund_raised)} {t.programs.raised} {money(p.budget_goal)} {t.programs.goal}</span></div>
                  <div className="meter-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
                </div>
              )}
              {(p.facebook_url || p.instagram_url) && (
                <div className="pf-links">
                  {p.facebook_url && <a href={p.facebook_url} target="_blank" rel="noopener noreferrer">Facebook</a>}
                  {p.instagram_url && <a href={p.instagram_url} target="_blank" rel="noopener noreferrer">Instagram</a>}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {(story.length > 0 || p.timeline.length > 0) && (
        <section className="sec wrap two">
          {story.length > 0 && (
            <div className="prose">
              <h2 className="h3">{t.programs.story}</h2>
              {story.map((s, i) => <p key={i}>{s}</p>)}
            </div>
          )}
          {p.timeline.length > 0 && (
            <div>
              <h2 className="h3">{t.programs.steps}</h2>
              <ol className="steps">
                {p.timeline.map((s, i) => <li key={i}><span className="n">{num(i + 1)}</span>{(lang === "bn" && s.bn) || s.en || s.bn}</li>)}
              </ol>
            </div>
          )}
        </section>
      )}

      {p.gallery.length > 0 && (
        <section className="sec wrap">
          <h2 className="h3">{t.programs.gallery}</h2>
          <div className="gallery">
            {p.gallery.map((src, i) => <a key={i} href={src} target="_blank" rel="noopener noreferrer" className="ph"><img src={src} alt={`${t.programs.photo} ${num(i + 1)}`} loading="lazy" /></a>)}
          </div>
        </section>
      )}

      {expenses.length > 0 && (
        <section className="sec wrap">
          <h2 className="h3">{t.programs.accounts}</h2>
          <table className="tbl">
            <thead><tr><th>{t.programs.item}</th><th className="r">{t.programs.amount}</th></tr></thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td>{pick(e, "title", lang)}{e.photo_url && <> <a className="receipt" href={e.photo_url} target="_blank" rel="noopener noreferrer">{lang === "bn" ? "রসিদ" : "Receipt"}</a></>}</td>
                  <td className="r">{money(e.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td>{t.programs.total}</td><td className="r">{money(total)}</td></tr></tfoot>
          </table>
          <p className="muted small">{t.programs.receipts}</p>
        </section>
      )}
      {p.type === "upcoming" && <VolunteerForm programs={[p]} />}
    </>
  );
}

/* ---------- Members ---------- */

/** The working teams, with leaders and members linked to their profiles. */
function Teams({ members }: { members: Member[] }) {
  const { t, lang, num } = useI18n();
  const teams = useLoad(api.teams);
  if (!teams.data?.length) return null;
  const byCode = new Map(members.filter((m) => m.member_id).map((m) => [m.member_id as string, m]));
  const person = (p: TeamMember) => {
    const m = p.member_code ? byCode.get(p.member_code) : undefined;
    const name = m ? pick(m, "full_name", lang) : p.name;
    const face = m?.avatar_url ? <img src={m.avatar_url} alt="" loading="lazy" /> : <span lang="bn">{(name || "?").trim().charAt(0)}</span>;
    const inner = <><span className="tm-face">{face}</span><span className="tm-pname">{name}</span></>;
    return <li key={p.id}>{m ? <Link to={`member-${m.slug}`} className="tm-chip">{inner}</Link> : <span className="tm-chip">{inner}</span>}</li>;
  };
  return (
    <section className="sec wrap" id="teams">
      <div className="sec-head team-head">
        <h2 className="h2">{t.members.teams.title}</h2>
        <span className="team-count">{num(teams.data.length)} {lang === "bn" ? "টি দল" : "teams"}</span>
      </div>
      <p className="lead tm-lead">{t.members.teams.lead}</p>
      <div className="tm-grid">
        {teams.data.map((team) => {
          const leads = team.team_members.filter((p) => p.is_lead);
          const rest = team.team_members.filter((p) => !p.is_lead);
          return (
            <article key={team.id} className="tm-card">
              <h3 className="tm-name">{team.name}</h3>
              <p className="tm-purpose" lang={lang}>{pick(team, "purpose", lang)}</p>
              <div className="tm-row tm-leads">
                <span className="tm-label">{leads.length > 1 ? t.members.teams.leadN : t.members.teams.lead1}</span>
                <ul className="tm-people">{leads.map(person)}</ul>
              </div>
              <div className="tm-row">
                <span className="tm-label">{t.members.teams.members} · {t.members.teams.count.replace("{n}", num(rest.length))}</span>
                <ul className="tm-people">{rest.map(person)}</ul>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function Members() {
  const { t, lang, num, settings } = useI18n();
  const members = useLoad(api.members);
  const list = members.data ?? [];
  const teamPhoto = settings.team_photo || "/media/team.webp";
  return (
    <>
      <PageHead title={t.members.title} lead={t.members.lead} ghost="সদস্য" />
      <section className="wrap team">
        <figure className="team-fig">
          <img src={teamPhoto} alt={t.members.teamCaption} width={2000} height={1172} />
          <figcaption>
            <span className="team-mark" lang="bn" aria-hidden="true">যুক্তবর্ণ</span>
            <span>{t.members.teamCaption}</span>
          </figcaption>
        </figure>
      </section>
      <section className="sec wrap">
        <div className="sec-head team-head">
          <h2 className="h2">{t.members.teamTitle}</h2>
          {list.length > 0 && <span className="team-count">{t.members.count.replace("{n}", num(list.length))}</span>}
        </div>
        <Status loading={members.loading} error={members.error} empty={!list.length} emptyText={t.common.noMembers}>
          <ul className="pmgrid">
            {list.map((m) => {
              const name = pick(m, "full_name", lang);
              return (
                <li key={m.slug}>
                  <Link to={`member-${m.slug}`} className="pmcard">
                    <span className="pmcard-cover" style={{ backgroundImage: `url(${m.landscape_image || coverMember})` }} />
                    <span className="pmcard-body">
                      <span className="pmcard-avatar">
                        {m.avatar_url ? <img src={m.avatar_url} alt="" loading="lazy" /> : <span lang="bn">{monoFor(m)}</span>}
                      </span>
                      <span className="pmcard-role" lang={lang}>{roleIn(m, lang)}</span>
                      <span className="pmcard-name">{name}</span>
                      {m.member_id && <span className="pmpmcard-id idtext">{m.member_id}</span>}
                    </span>
                    <span className="pmcard-foot">
                      <span className="tlink">{t.members.view}</span>
                      <QrFlip value={profileUrl(m.slug)} label={`${t.members.share}: ${name}`} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Status>
        <p className="verify-cta"><Link to="verify" className="tlink">{t.members.verifyCta}</Link></p>
      </section>
      <Teams members={list} />
    </>
  );
}

export function MemberDetail({ slug }: { slug: string }) {
  const { t, lang, num } = useI18n();
  const members = useLoad(api.members);
  const m = members.data?.find((x) => x.slug === slug);
  const events = useLoad(() => (m?.member_id ? api.memberEvents(m.member_id) : Promise.resolve([])), [m?.member_id]);
  const teams = useLoad(api.teams);
  const myTeams = (teams.data ?? []).map((tm) => ({ tm, me: tm.team_members.find((p) => p.member_code && p.member_code === m?.member_id) })).filter((x) => x.me);
  const [zoom, setZoom] = useState<string | null>(null);
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);
  if (!members.loading && !members.error && !m) return <NotFound />;
  if (!m) return <section className="sec wrap"><Status loading={members.loading} error={members.error}>{null}</Status></section>;
  const name = pick(m, "full_name", lang);
  const since = fmtDate(m.membership_date, lang);
  const phone = (m.phone || "").trim();
  const waNum = phone.replace(/\D/g, "").replace(/^0/, "880");
  const social: ["whatsapp" | "facebook" | "instagram", string, string][] = [
    ["whatsapp", "WhatsApp", m.whatsapp_url || (waNum.length >= 12 ? `https://wa.me/${waNum}` : "")],
    ["facebook", "Facebook", m.facebook_url],
    ["instagram", "Instagram", m.instagram_url],
  ];
  return (
    <>
      <section className="pf-cover" style={{ backgroundImage: `url(${m.landscape_image || coverMember})` }}>
        <div className="wrap"><Link to="members" className="crumb-link on-cover">{t.members.back}</Link></div>
      </section>
      <section className="wrap pf-head">
        <Frame src={m.avatar_url ?? undefined} alt={name} mono={monoFor(m)} className="frame-profile" />
        <div className="pf-id">
          <span className="badge"><i aria-hidden="true" />{t.members.verified}</span>
          <h1 className="pf-name">{name}</h1>
          <p className="pf-role"><span lang={lang} className="role-bn">{roleIn(m, lang)}</span></p>
          {(since || (events.data?.length ?? 0) > 0) && (
            <p className="pf-journey">
              {since && <span>{t.members.withUs.replace("{d}", since)}</span>}
              {(events.data?.length ?? 0) > 0 && <span>{t.members.eventsCount.replace("{n}", num(events.data!.length))}</span>}
            </p>
          )}
          {social.some(([, , u]) => u) && (
            <div className="pf-social">
              {social.filter(([, , u]) => u).map(([k, l, u]) => <a key={k} className={`pf-btn pf-${k}`} href={u} target="_blank" rel="noopener noreferrer"><SocialIcon name={k} />{l}</a>)}
            </div>
          )}
        </div>
      </section>
      <section className="sec wrap pf-body">
        <div>
          {m.bio && (<><h2 className="h3">{t.members.about}</h2><p className="lead">{pick(m, "bio", lang)}</p></>)}
          {myTeams.length > 0 && (
            <div className="pf-teams">
              <h2 className="h3">{t.members.teams.mine}</h2>
              <ul>{myTeams.map(({ tm, me }) => (
                <li key={tm.id}><Link to="members" className="pf-team">{tm.name}</Link>{me!.is_lead && <span className="pf-team-lead">{t.members.teams.leads}</span>}</li>
              ))}</ul>
            </div>
          )}
          {(events.data?.length ?? 0) > 0 && (
            <div className="pf-events">
              <h2 className="h3">{t.members.eventsTitle}</h2>
              {events.data!.map((e) => {
                const title = e.title ? pick(e, "title", lang) : e.program ? pick(e.program, "title", lang) : "";
                const note = pick(e, "note", lang);
                return (
                  <article key={e.id} className="pf-event">
                    <header>
                      <h3>{e.program ? <Link to={`program-${e.program.slug}`}>{title}</Link> : title}</h3>
                      {e.event_date && <span className="muted">{fmtDate(e.event_date, lang)}</span>}
                    </header>
                    {note && <p>{note}</p>}
                    {e.photos?.length > 0 && (
                      <div className="pf-photos">
                        {e.photos.map((u) => (
                          <button key={u} type="button" onClick={() => setZoom(u)} aria-label={title}>
                            <img src={u} alt="" loading="lazy" />
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          <dl className="info">
            <div><dt>{t.members.info.role}</dt><dd>{roleIn(m, lang)}</dd></div>
            {m.member_id && <div><dt>{t.members.info.id}</dt><dd className="mono-id">{m.member_id}</dd></div>}
            {since && <div><dt>{t.members.info.joined}</dt><dd>{since}</dd></div>}
            {m.blood_group && <div><dt>{t.members.info.blood}</dt><dd>{m.blood_group}</dd></div>}
            {phone && <div><dt>{t.members.info.phone}</dt><dd><a href={`tel:${phone}`} className="info-link">{phone}</a></dd></div>}
            {m.public_email && <div><dt>{t.members.info.email}</dt><dd><a href={`mailto:${m.public_email}`} className="info-link">{m.public_email}</a></dd></div>}
            {m.address && <div><dt>{t.members.info.address}</dt><dd className="info-addr">{m.address}</dd></div>}
          </dl>
        </div>
        <aside className="pf-side">
          <h2 className="h4">{t.members.card}</h2>
          <MemberCard name={name} role={roleIn(m, lang)} id={m.member_id ?? ""} since={since} mono={monoFor(m)} photo={m.avatar_url} qr={profileUrl(m.slug)} />
        </aside>
      </section>
      {zoom && (
        <div className="pf-zoom" role="dialog" aria-modal="true" onClick={() => setZoom(null)}>
          <img src={zoom} alt="" />
          <button type="button" className="pf-zoom-x" aria-label={lang === "bn" ? "বন্ধ করুন" : "Close"} onClick={() => setZoom(null)}>×</button>
        </div>
      )}
    </>
  );
}

/* ---------- Upcoming ---------- */

function VolunteerForm({ programs, picked }: { programs: Program[]; picked?: string }) {
  const { t, lang } = useI18n();
  const [sel, setSel] = useState(picked ?? programs[0]?.id ?? "");
  useEffect(() => { if (picked) setSel(picked); }, [picked]);
  const [v, setV] = useState({ name: "", phone: "", work_hours: "" });
  const { state, submit } = useSubmit(() => api.volunteer({ program_id: DEMO ? null : sel || null, ...v }));
  return (
    <section className="sec wrap">
      <form id="vform" className="form panel" onSubmit={submit}>
        <h2 className="h3">{t.upcoming.formTitle}</h2>
        <div className="form-grid">
          {programs.length > 1 && (
            <Field label={t.upcoming.program}>
              <select value={sel} onChange={(e) => setSel(e.target.value)}>
                {programs.map((u) => <option key={u.id} value={u.id}>{pick(u, "title", lang)}</option>)}
              </select>
            </Field>
          )}
          <Field label={t.upcoming.name}><input required maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label={t.upcoming.phone}><input required inputMode="tel" minLength={6} maxLength={20} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
          <Field label={t.upcoming.hours}><input maxLength={60} value={v.work_hours} onChange={(e) => setV({ ...v, work_hours: e.target.value })} /></Field>
        </div>
        <SubmitRow state={state} label={t.upcoming.send} sentText={t.upcoming.sent} />
      </form>
    </section>
  );
}

export function Upcoming() {
  const { t, lang, num } = useI18n();
  const list = useLoad(() => api.programs("upcoming"));
  const [picked, setPicked] = useState<string | undefined>();
  return (
    <>
      <PageHead title={t.upcoming.title} lead={t.upcoming.lead} ghost="আসছে" />
      <section className="sec wrap">
        <Status loading={list.loading} error={list.error} empty={!list.data?.length} emptyText={t.common.noUpcoming}>
          <ul className="ulist">
            {list.data?.map((u) => (
              <li key={u.id} className="uitem">
                <DateBox iso={u.program_date} />
                <div>
                  <span className="kicker">{KIND_LABEL[u.kind][lang]}</span>
                  <h2 className="h3"><Link to={`program-${u.slug}`}>{pick(u, "title", lang)}</Link></h2>
                  <p>{pick(u, "subtitle", lang)}</p>
                  <p className="muted">{pick(u, "location", lang)}{u.volunteers_needed > 0 && <> — {num(u.volunteers_needed)} {t.upcoming.needed}</>}</p>
                </div>
                <a href="#vform" className="btn btn-gold" onClick={(e) => { e.preventDefault(); setPicked(u.id); document.getElementById("vform")?.scrollIntoView({ behavior: "smooth" }); }}>{t.upcoming.volunteer}</a>
              </li>
            ))}
          </ul>
        </Status>
      </section>
      {list.data && list.data.length > 0 && <VolunteerForm programs={list.data} picked={picked} />}
    </>
  );
}

/* ---------- Story ---------- */

export function StoryPage({ id }: { id: string }) {
  const { t, lang } = useI18n();
  const s = useLoad(() => api.story(id), [id]);
  if (!s.loading && !s.error && !s.data) return <NotFound />;
  return (
    <>
      <PageHead title={s.data ? pick(s.data, "title", lang) : t.common.loading} lead={s.data ? pick(s.data, "subtitle", lang) : undefined} ghost="গল্প" crumb={<Link to="home" className="crumb-link">{t.common.backHome}</Link>} />
      {s.data && (
        <section className="sec wrap two">
          <div className="prose">{paragraphs(pick(s.data, "description", lang)).map((p, i) => <p key={i}>{p}</p>)}</div>
          {s.data.image_url && <img className="story-img" src={s.data.image_url} alt="" />}
        </section>
      )}
    </>
  );
}

/* ---------- Donate ---------- */

export function Donate() {
  const { t, num, money, lang, settings } = useI18n();
  const donors = useLoad(api.donors);
  const spend = useLoad(api.fundExpenses);
  const [copied, setCopied] = useState("");
  const [v, setV] = useState({ amount: "500", transaction_id: "", phone: "", donor_name: "" });
  const { state, submit } = useSubmit(() => api.donate({ ...v, amount: Number(v.amount) }));
  const numbers = ([["bKash", settings.bkash], ["Nagad", settings.nagad], ["Rocket", settings.rocket]] as const).filter(([, n]) => n);
  const copy = async (n: string) => {
    try { await navigator.clipboard.writeText(n); setCopied(n); setTimeout(() => setCopied(""), 1800); } catch { /* blocked */ }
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
          {(numbers.length > 0 || settings.qr_image) && (
            <div className="bkash">
              <div className="bkash-numbers">
                {numbers.map(([label, n]) => (
                  <div key={label}>
                    <span className="lbl">{label}</span>
                    <strong className="bkash-no">{n}</strong>
                    <button className="btn btn-line btn-sm" onClick={() => copy(n)}>{copied === n ? t.donate.copied : t.donate.copy}</button>
                  </div>
                ))}
              </div>
              {settings.qr_image ? <img className="qr-img" src={settings.qr_image} alt={t.donate.qr} /> : <div className="qr"><span>{t.donate.qr}</span></div>}
            </div>
          )}
          <form className="form panel" onSubmit={submit}>
            <h2 className="h3">{t.donate.form}</h2>
            <div className="amounts" role="group">
              {["200", "500", "1000", "2000"].map((a) => (
                <button type="button" key={a} aria-pressed={v.amount === a} onClick={() => setV({ ...v, amount: a })}>{money(Number(a))}</button>
              ))}
            </div>
            <div className="form-grid">
              <Field label={t.donate.amount}><input value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value.replace(/[^\d]/g, "") })} inputMode="numeric" required /></Field>
              <Field label={t.donate.trx}><input required minLength={4} maxLength={40} autoCapitalize="characters" value={v.transaction_id} onChange={(e) => setV({ ...v, transaction_id: e.target.value.trim() })} /></Field>
              <Field label={t.donate.phone}><input required inputMode="tel" minLength={6} maxLength={20} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
              <Field label={t.donate.name}><input maxLength={120} value={v.donor_name} onChange={(e) => setV({ ...v, donor_name: e.target.value })} /></Field>
            </div>
            <SubmitRow state={state} label={t.donate.submit} sentText={t.donate.submitted} />
          </form>
        </div>
        <aside className="donate-side">
          {(donors.data?.length ?? 0) > 0 && (
            <div className="panel">
              <h2 className="h4">{t.donate.recent}</h2>
              <ul className="rows">
                {donors.data!.map((d, i) => <li key={i}><span>{d.donor_name}<small>{relTime(d.approved_at, lang)}</small></span><strong>{money(Number(d.amount))}</strong></li>)}
              </ul>
            </div>
          )}
          {(spend.data?.length ?? 0) > 0 && (
            <div className="panel">
              <h2 className="h4">{t.donate.where}</h2>
              <ul className="rows">
                {spend.data!.map((e) => <li key={e.id}><span>{pick(e, "name", lang)}<small>{fmtDate(e.expense_date, lang)}</small></span><strong>{money(Number(e.amount))}</strong></li>)}
              </ul>
              <Link to="programs" className="tlink">{t.home.allPrograms}</Link>
            </div>
          )}
        </aside>
      </section>
    </>
  );
}

/* ---------- Contact ---------- */

export function Contact({ focusJoin = false }: { focusJoin?: boolean }) {
  const { t, settings } = useI18n();
  useEffect(() => {
    if (focusJoin) requestAnimationFrame(() => document.getElementById("join")?.scrollIntoView({ block: "start" }));
  }, [focusJoin]);
  const [v, setV] = useState({ name: "", phone: "", email: "", subject: "", message: "" });
  const { state, submit } = useSubmit(() => api.contact(v));
  const channels: [string, string, string][] = [
    ["Phone", settings.phone, settings.phone ? `tel:${settings.phone}` : ""],
    ["Email", settings.email, settings.email ? `mailto:${settings.email}` : ""],
    ["Facebook", settings.facebook ? "Facebook" : "", settings.facebook],
    ["WhatsApp", settings.whatsapp ? "WhatsApp" : "", settings.whatsapp],
    ["YouTube", settings.youtube ? "YouTube" : "", settings.youtube],
    ["Address", settings.address, ""],
  ];
  return (
    <>
      <PageHead title={t.contact.title} lead={t.contact.lead} ghost="যোগাযোগ" />
      <section className="sec wrap contact">
        <div>
          <h2 className="h3">{t.contact.channels}</h2>
          <ul className="channels">
            {channels.filter(([, text]) => text).map(([label, text, href]) => (
              <li key={label}><span>{label}</span>{href ? <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">{text}</a> : <strong>{text}</strong>}</li>
            ))}
          </ul>
          {settings.map_embed && !DEMO && <iframe className="map" title={t.contact.map} src={settings.map_embed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />}
        </div>
        <form className="form panel" onSubmit={submit}>
          <h2 className="h3">{t.contact.form}</h2>
          <div className="form-grid">
            <Field label={t.contact.name}><input required maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
            <Field label={t.contact.phone}><input inputMode="tel" maxLength={20} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
          </div>
          <Field label={t.contact.subject}><input maxLength={200} value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} /></Field>
          <Field label={t.contact.message}><textarea rows={5} required maxLength={5000} value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} /></Field>
          <SubmitRow state={state} label={t.contact.send} sentText={t.contact.sent} />
        </form>
      </section>
      <section id="join" className="sec wrap narrow join-sec">
        <h2 className="h2">{t.join.title}</h2>
        <p className="lead">{t.join.lead}</p>
        <JoinForm />
      </section>
    </>
  );
}

/* ---------- Verify ---------- */

export function Verify() {
  const { t, lang } = useI18n();
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get("id") ?? "");
  const [res, setRes] = useState<null | "none" | Member>(null);
  const [busy, setBusy] = useState(false);
  const run = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    try { setRes((await api.verify(q)) ?? "none"); } catch { setRes("none"); } finally { setBusy(false); }
  };
  // Links like /verify?id=JBOPM01 (from the member card QR) verify straight away
  useEffect(() => { if (q) void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHead title={t.verify.title} lead={t.verify.lead} ghost="যাচাই" />
      <section className="sec wrap narrow">
        <form className="vsearch" onSubmit={run}>
          <label htmlFor="vid" className="sr-only">{t.verify.placeholder}</label>
          <input id="vid" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.verify.placeholder} autoCapitalize="characters" maxLength={20} />
          <button className="btn btn-gold" type="submit" disabled={busy}>{busy ? t.common.loading : t.verify.btn}</button>
        </form>
        {res === "none" && <p className="notice bad" role="status">{t.verify.notFound}</p>}
        {res && res !== "none" && (
          <div className="vresult" role="status">
            <p className="notice good">{t.verify.found}</p>
            <Link to={`member-${res.slug}`} className="vcard-link">
              <MemberCard name={pick(res, "full_name", lang)} role={lang === "bn" ? roleBn(res) : res.position} id={res.member_id ?? ""} since={fmtDate(res.membership_date, lang)} mono={monoFor(res)} photo={res.avatar_url} />
            </Link>
          </div>
        )}
      </section>
    </>
  );
}

/* ---------- Join ---------- */

function JoinForm() {
  const { t } = useI18n();
  const [v, setV] = useState({ name: "", phone: "", email: "", area: "", hours_per_week: "", why: "" });
  const [picked, setPicked] = useState<string[]>([]);
  const { state, submit } = useSubmit(() => api.join({ ...v, interests: picked }));
  const toggle = (r: string) => setPicked((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]));
  return (
        <form className="form panel" onSubmit={submit}>
          <div className="form-grid">
            <Field label={t.join.name}><input required maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
            <Field label={t.join.phone}><input required inputMode="tel" minLength={6} maxLength={20} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
            <Field label={t.join.email}><input type="email" maxLength={200} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
            <Field label={t.join.area}><input maxLength={200} value={v.area} onChange={(e) => setV({ ...v, area: e.target.value })} /></Field>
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
            <Field label={t.join.hours}><input inputMode="numeric" maxLength={20} value={v.hours_per_week} onChange={(e) => setV({ ...v, hours_per_week: e.target.value })} /></Field>
          </div>
          <Field label={t.join.why}><textarea rows={4} maxLength={3000} value={v.why} onChange={(e) => setV({ ...v, why: e.target.value })} /></Field>
          <SubmitRow state={state} label={t.join.send} sentText={t.join.sent} />
        </form>
  );
}

/* ---------- Settings ---------- */

function Chevron() {
  return <svg className="set-go" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>;
}

export function Settings() {
  const { t } = useI18n();
  return (
    <>
      <PageHead title={t.settings.title} lead={t.settings.lead} ghost="সেটিংস" />
      <section className="sec wrap narrow">
        <ul className="settings">
          <li>
            <Link to="login" className="set-row">
              <span className="set-text"><strong>{t.nav.login}</strong><span>{t.settings.login}</span></span>
              <Chevron />
            </Link>
          </li>
          <li>
            <Link to="verify" className="set-row">
              <span className="set-text"><strong>{t.nav.verify}</strong><span>{t.settings.verify}</span></span>
              <Chevron />
            </Link>
          </li>
          <li>
            <div className="set-row">
              <span className="set-text"><strong>{t.settings.lang}</strong><span>{t.settings.langDesc}</span></span>
              <LangSwitch />
            </div>
          </li>
        </ul>
      </section>
    </>
  );
}

/* ---------- Login / sign up ---------- */

const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const APP_URL = "https://app.juktoborno.org";

function useGoogleEnabled() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (DEMO) return;
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } })
      .then((r) => r.json()).then((x) => setOn(!!x?.external?.google)).catch(() => {});
  }, []);
  return on;
}

export function Login() {
  const { t } = useI18n();
  const google = useGoogleEnabled();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [v, setV] = useState({ email: "", password: "", full_name: "", phone: "", blood_group: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<{ email: string; pending: boolean } | null>(null);

  const loadSession = async () => {
    if (DEMO) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) { setSession(null); return; }
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
    setSession({ email: data.user.email ?? "", pending: !roles?.length || roles.every((r) => r.role === "pending") });
  };
  useEffect(() => { void loadSession(); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (DEMO) return;
    setBusy(true); setMsg(null);
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password });
      if (error) setMsg({ ok: false, text: t.login.wrong }); else await loadSession();
    } else {
      const { error } = await supabase.auth.signUp({
        email: v.email, password: v.password,
        options: { data: { full_name: v.full_name, phone: v.phone, blood_group: v.blood_group }, emailRedirectTo: APP_URL + "/" },
      });
      setMsg(error ? { ok: false, text: error.message } : { ok: true, text: t.login.created });
    }
    setBusy(false);
  };
  const reset = async () => {
    if (DEMO || !v.email) return;
    await supabase.auth.resetPasswordForEmail(v.email, { redirectTo: APP_URL + "/reset" });
    setMsg({ ok: true, text: t.login.resetSent });
  };

  return (
    <>
      <PageHead title={mode === "login" ? t.login.title : t.login.signup} lead={t.login.lead} ghost="প্রবেশ" />
      <section className="sec wrap narrow">
        {session ? (
          <div className="panel login">
            <p>{t.login.signedIn} <strong>{session.email}</strong></p>
            {session.pending && <p className="notice">{t.login.pending}</p>}
            <p className="muted">{t.login.app}</p>
            <a className="btn btn-gold" href={APP_URL}>{t.login.openApp}</a>
            <button className="btn btn-line" onClick={async () => { await supabase.auth.signOut(); setSession(null); }}>{t.login.signOut}</button>
          </div>
        ) : (
          <form className="form panel login" onSubmit={submit}>
            {google && (
              <>
                <button type="button" className="btn btn-google" onClick={() => supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: APP_URL + "/", queryParams: { prompt: "select_account" } } })}>
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
                  {t.login.google}
                </button>
                <div className="or"><span>{t.login.orEmail}</span></div>
              </>
            )}
            {mode === "signup" && (
              <>
                <Field label={t.login.name}><input required maxLength={120} value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} /></Field>
                <Field label={t.login.phone}><input required inputMode="tel" maxLength={20} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
                <Field label={t.login.blood}>
                  <select value={v.blood_group} onChange={(e) => setV({ ...v, blood_group: e.target.value })}>
                    <option value="">—</option>
                    {BLOOD.map((b) => <option key={b}>{b}</option>)}
                  </select>
                </Field>
              </>
            )}
            <Field label={t.login.email}><input type="email" required autoComplete="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
            <Field label={t.login.password}><input type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} /></Field>
            <button className="btn btn-gold" type="submit" disabled={busy}>{busy ? t.common.loading : mode === "login" ? t.login.btn : t.login.create}</button>
            {msg && <p className={`notice ${msg.ok ? "good" : "bad"}`} role="status">{msg.text}</p>}
            <div className="login-links">
              {mode === "login" && <button type="button" className="linkbtn" onClick={reset}>{t.login.forgot}</button>}
              <button type="button" className="linkbtn" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMsg(null); }}>{mode === "login" ? t.login.signup : t.login.haveAccount}</button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}

/* ---------- Not found ---------- */

export function NotFound() {
  const { t } = useI18n();
  return <PageHead title="404" lead={t.common.notFound} ghost="?" crumb={<Link to="home" className="crumb-link">{t.common.backHome}</Link>} />;
}
