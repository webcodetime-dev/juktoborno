import { useAuth, useData, usePrefs } from "@shared/core";
import { supabase, must } from "@shared/supabase";
import { Avatar, Badge, Card, Empty, Failed, Loading } from "@shared/ui";
import { fmtNum } from "@shared/format";
import { loadDirectory } from "./chat";

type TM = { id: string; member_code: string | null; name: string; is_lead: boolean; position: number };
type Team = { id: string; name: string; purpose: string; bn: { purpose?: string }; position: number; team_members: TM[] };

/** The working teams: only principal members and admins can see them. Your own teams come first. */
export function Teams() {
  const { L, lang } = usePrefs();
  const { profile } = useAuth();
  const res = useData(async () => {
    const [teams, dir] = await Promise.all([
      must(supabase.from("teams").select("id,name,purpose,bn,position,team_members(id,member_code,name,is_lead,position)").order("position")) as Promise<Team[]>,
      loadDirectory().catch(() => []),
    ]);
    for (const t of teams) t.team_members.sort((a, b) => Number(b.is_lead) - Number(a.is_lead) || a.position - b.position);
    return { teams, dir };
  }, []);
  if (res.loading && !res.data) return <Loading />;
  if (res.error) return <Failed onRetry={res.reload} />;
  const { teams, dir } = res.data!;
  if (!teams.length) return <Empty icon="group" text={L("No teams yet.", "এখনো কোনো দল নেই।")} />;

  const me = profile?.member_id ?? null;
  const byCode = new Map(dir.filter((d) => d.member_id).map((d) => [d.member_id as string, d]));
  const mine = (t: Team) => !!me && t.team_members.some((m) => m.member_code === me);
  const sorted = [...teams.filter(mine), ...teams.filter((t) => !mine(t))];

  const person = (m: TM) => {
    const d = m.member_code ? byCode.get(m.member_code) : undefined;
    const name = d?.full_name || m.name;
    return (
      <div key={m.id} className={`tm-person${m.member_code && m.member_code === me ? " is-me" : ""}`}>
        <Avatar name={name} src={d?.avatar_url} size={30} />
        <span>{name}{m.member_code && m.member_code === me ? ` (${L("you", "আপনি")})` : ""}</span>
      </div>
    );
  };

  return (
    <div className="stack">
      <p className="muted">{L("Every principal member works in one or more teams. The leaders make sure everyone in their team does their part.",
        "প্রত্যেক প্রিন্সিপাল মেম্বার এক বা একাধিক দলে কাজ করেন। দলের লিডার খেয়াল রাখেন দলের সবাই ঠিকমতো কাজ করছেন কি না।")}</p>
      {sorted.map((t) => {
        const leads = t.team_members.filter((m) => m.is_lead), rest = t.team_members.filter((m) => !m.is_lead);
        const meLead = !!me && leads.some((m) => m.member_code === me);
        return (
          <Card key={t.id} className={mine(t) ? "tm-mine" : ""} title={<>{t.name} {mine(t) && <Badge tone="gold">{meLead ? L("You lead this team", "আপনি এই দলের লিডার") : L("Your team", "আপনার দল")}</Badge>}</>}>
            <div className="stack">
              <p>{(lang === "bn" && t.bn?.purpose) || t.purpose}</p>
              <div className="tm-group">
                <span className="muted small">{L("Leader", "লিডার")}</span>
                <div className="tm-people tm-leads">{leads.map(person)}</div>
              </div>
              <div className="tm-group">
                <span className="muted small">{L("Members", "সদস্য")} · {fmtNum(rest.length, lang)} {L("people", "জন")}</span>
                <div className="tm-people">{rest.map(person)}</div>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
