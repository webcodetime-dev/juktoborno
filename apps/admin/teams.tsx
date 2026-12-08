import { useState } from "react";
import { useData, usePrefs, useToast } from "@shared/core";
import { supabase, must } from "@shared/supabase";
import { Avatar, Badge, Card, Empty, Failed, Field, Loading, Sheet } from "@shared/ui";
import { Icon } from "@shared/icons";

type Person = { member_id: string; name: string; avatar: string | null };
type TM = { id: string; team_id: string; member_code: string | null; name: string; is_lead: boolean; position: number };
type Team = { id: string; name: string; purpose: string; bn: { purpose?: string }; position: number; team_members: TM[] };

async function load() {
  const [teams, profiles, imports] = await Promise.all([
    must(supabase.from("teams").select("id,name,purpose,bn,position,team_members(id,team_id,member_code,name,is_lead,position)").order("position")),
    must(supabase.from("profiles").select("full_name,member_id,avatar_url").not("member_id", "is", null)),
    must(supabase.from("member_imports").select("member_id,data,claimed_by").is("claimed_by", null)),
  ]);
  const seen = new Set<string>();
  const people: Person[] = [];
  for (const p of profiles as { full_name: string; member_id: string; avatar_url: string | null }[]) { seen.add(p.member_id); people.push({ member_id: p.member_id, name: p.full_name || p.member_id, avatar: p.avatar_url }); }
  for (const i of imports as { member_id: string | null; data: { full_name?: string; avatar_url?: string } }[]) {
    if (i.member_id && !seen.has(i.member_id)) { seen.add(i.member_id); people.push({ member_id: i.member_id, name: i.data?.full_name || i.member_id, avatar: i.data?.avatar_url ?? null }); }
  }
  people.sort((a, b) => a.member_id.localeCompare(b.member_id));
  const list = teams as Team[];
  for (const t of list) t.team_members.sort((a, b) => Number(b.is_lead) - Number(a.is_lead) || a.position - b.position);
  return { teams: list, people };
}

/** Admin: the working teams shown on the website's Principal members page and on each profile. */
export function TeamsAdmin() {
  const { L } = usePrefs();
  const toast = useToast();
  const res = useData(load, []);
  const [edit, setEdit] = useState<Partial<Team> | null>(null);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast(ok); res.reload(); } catch (e) { toast((e as Error).message, "bad"); }
  };

  if (res.loading && !res.data) return <Loading />;
  if (res.error) return <Failed onRetry={res.reload} />;
  const { teams, people } = res.data!;
  const byCode = new Map(people.map((p) => [p.member_id, p]));

  const addPerson = (team: Team, lead: boolean, code: string) => {
    let row: Partial<TM>;
    if (code === "__name") {
      const name = prompt(L("Name of the person (not yet a member with an ID)", "মানুষটির নাম (যাঁর এখনো মেম্বার আইডি নেই)"))?.trim();
      if (!name) return;
      row = { member_code: null, name };
    } else {
      if (team.team_members.some((m) => m.member_code === code)) { toast(L("Already in this team", "আগে থেকেই এই দলে আছেন"), "bad"); return; }
      row = { member_code: code, name: byCode.get(code)?.name ?? "" };
    }
    const pos = Math.max(0, ...team.team_members.filter((m) => m.is_lead === lead).map((m) => m.position)) + 1;
    void run(() => must(supabase.from("team_members").insert({ ...row, team_id: team.id, is_lead: lead, position: pos })));
  };

  const picker = (team: Team, lead: boolean) => (
    <select className="mini-select" value="" onChange={(e) => { if (e.target.value) addPerson(team, lead, e.target.value); }}>
      <option value="">{lead ? L("+ Add a leader", "+ লিডার যোগ করুন") : L("+ Add a member", "+ সদস্য যোগ করুন")}</option>
      {people.filter((p) => !team.team_members.some((m) => m.member_code === p.member_id)).map((p) => <option key={p.member_id} value={p.member_id}>{p.name} · {p.member_id}</option>)}
      <option value="__name">{L("Someone without a member ID…", "মেম্বার আইডি নেই এমন কেউ…")}</option>
    </select>
  );

  const row = (team: Team, m: TM) => {
    const p = m.member_code ? byCode.get(m.member_code) : undefined;
    return (
      <div key={m.id} className="item">
        <Avatar name={p?.name ?? m.name} src={p?.avatar} size={34} />
        <span className="item-main">
          <span className="item-title">{p?.name ?? m.name}</span>
          <span className="item-sub">{m.member_code ?? L("no member ID: shown without a profile link", "মেম্বার আইডি নেই: প্রোফাইল লিংক ছাড়া দেখাবে")}</span>
        </span>
        <button className="btn btn-ghost btn-sm" onClick={() => run(() => must(supabase.from("team_members").update({ is_lead: !m.is_lead }).eq("id", m.id)))}>
          {m.is_lead ? L("Make member", "সদস্য করুন") : L("Make leader", "লিডার করুন")}
        </button>
        <button className="icon-btn" title={L("Remove from team", "দল থেকে বাদ দিন")} onClick={() => { if (confirm(L(`Remove ${p?.name ?? m.name} from ${team.name}?`, `${p?.name ?? m.name}-কে ${team.name} থেকে বাদ দেবেন?`))) void run(() => must(supabase.from("team_members").delete().eq("id", m.id))); }}>
          <Icon name="x" size={18} />
        </button>
      </div>
    );
  };

  const save = async () => {
    if (!edit?.name?.trim()) { toast(L("Give the team a name", "দলের নাম দিন"), "bad"); return; }
    const data = { name: edit.name.trim(), purpose: (edit.purpose ?? "").trim(), bn: { ...(edit.bn ?? {}), purpose: (edit.bn?.purpose ?? "").trim() } };
    await run(() => edit.id ? must(supabase.from("teams").update(data).eq("id", edit.id)) : must(supabase.from("teams").insert({ ...data, position: teams.length + 1 })), L("Saved", "সেভ হয়েছে"));
    setEdit(null);
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted">{L("These teams show on the website's Principal members page and on each member's profile.", "এই দলগুলো ওয়েবসাইটের প্রিন্সিপাল মেম্বার পেজে আর প্রত্যেকের প্রোফাইলে দেখায়।")}</p>
        <button className="btn btn-gold" onClick={() => setEdit({ name: "", purpose: "", bn: {} })}><Icon name="plus" />{L("New team", "নতুন দল")}</button>
      </div>
      {!teams.length && <Empty icon="group" text={L("No teams yet.", "এখনো কোনো দল নেই।")} />}
      {teams.map((team, i) => {
        const leads = team.team_members.filter((m) => m.is_lead), rest = team.team_members.filter((m) => !m.is_lead);
        return (
          <Card key={team.id} title={team.name} action={
            <div className="pill-row">
              <button className="icon-btn" disabled={i === 0} title={L("Move up", "ওপরে")} onClick={() => run(async () => { const o = teams[i - 1]; await must(supabase.from("teams").update({ position: o.position }).eq("id", team.id)); await must(supabase.from("teams").update({ position: team.position }).eq("id", o.id)); })}><span aria-hidden="true">▲</span></button>
              <button className="btn btn-ghost btn-sm" onClick={() => setEdit(team)}>{L("Edit", "এডিট")}</button>
              <button className="icon-btn" title={L("Delete team", "দল মুছুন")} onClick={() => { if (confirm(L(`Delete ${team.name}? Its member list goes too.`, `${team.name} মুছে ফেলবেন? দলের সদস্য তালিকাও মুছে যাবে।`))) void run(() => must(supabase.from("teams").delete().eq("id", team.id)), L("Deleted", "মুছে ফেলা হয়েছে")); }}><Icon name="trash" size={18} /></button>
            </div>}>
            <div className="stack">
              {(team.bn?.purpose || team.purpose) && <p className="muted">{team.bn?.purpose || team.purpose}</p>}
              <div className="toolbar"><strong>{L("Leaders", "লিডার")} <Badge tone="gold">{leads.length}</Badge></strong>{picker(team, true)}</div>
              <div className="list">{leads.map((m) => row(team, m))}</div>
              <div className="toolbar"><strong>{L("Members", "সদস্য")} <Badge>{rest.length}</Badge></strong>{picker(team, false)}</div>
              <div className="list">{rest.map((m) => row(team, m))}</div>
            </div>
          </Card>
        );
      })}

      {edit && (
        <Sheet title={edit.id ? L("Edit team", "দল এডিট") : L("New team", "নতুন দল")} onClose={() => setEdit(null)}>
          <div className="stack">
            <Field label={L("Team name", "দলের নাম")}><input value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label={L("What the team does (Bangla)", "দলের কাজ (বাংলায়)")}><textarea rows={3} value={edit.bn?.purpose ?? ""} onChange={(e) => setEdit({ ...edit, bn: { ...(edit.bn ?? {}), purpose: e.target.value } })} /></Field>
            <Field label={L("What the team does (English)", "দলের কাজ (ইংরেজিতে)")} hint={L("Shown when the website is in English.", "ওয়েবসাইট ইংরেজিতে থাকলে এটা দেখায়।")}><textarea rows={3} value={edit.purpose ?? ""} onChange={(e) => setEdit({ ...edit, purpose: e.target.value })} /></Field>
            <button className="btn btn-gold" onClick={save}>{L("Save", "সেভ করুন")}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
