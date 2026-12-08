import { useEffect, useState } from "react";
import { DEMO, supabase } from "./supabase";
import * as demo from "./demo";
import type { Team, ContentRow, Donor, Duty, Expense, Fund, FundExpense, Member, MemberEvent, Post, Program, Story, StoryGroup } from "./types";

const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 60));

async function rows<T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

const PROGRAM_COLS = "id,slug,type,kind,title,subtitle,description,location,program_date,cover_image,gallery,timeline,people_reached,volunteers_count,volunteers_needed,budget_goal,fund_raised,facebook_url,instagram_url,bn";

export const api = {
  content: (): Promise<ContentRow[]> =>
    DEMO ? wait(demo.demoContent) : rows<ContentRow>(supabase.from("site_content").select("key,en,bn")),

  /** Photos for the home page strip: the admin's list, else covers and galleries of completed programs. */
  photoStrip: async (): Promise<string[]> => {
    if (!DEMO) {
      const { data } = await supabase.from("site_content").select("en").eq("key", "photos.strip").maybeSingle();
      try {
        const list = JSON.parse((data as { en?: string } | null)?.en || "[]");
        if (Array.isArray(list) && list.length) return list.filter((u) => typeof u === "string" && u);
      } catch { /* fall back below */ }
    }
    const progs = await api.programs("completed");
    return progs.flatMap((p) => [p.cover_image, ...(Array.isArray(p.gallery) ? p.gallery : [])]).filter((u): u is string => !!u);
  },

  programs: (type?: "completed" | "upcoming"): Promise<Program[]> => {
    if (DEMO) return wait(demo.demoPrograms.filter((p) => !type || p.type === type));
    let q = supabase.from("programs").select(PROGRAM_COLS).order("program_date", { ascending: type === "upcoming", nullsFirst: false }).order("position");
    if (type) q = q.eq("type", type);
    return rows<Program>(q);
  },

  program: async (slug: string): Promise<{ program: Program | null; expenses: Expense[] }> => {
    if (DEMO) return wait({ program: demo.demoPrograms.find((p) => p.slug === slug) ?? null, expenses: demo.demoExpenses });
    const { data, error } = await supabase.from("programs").select(PROGRAM_COLS).eq("slug", slug).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return { program: null, expenses: [] };
    const expenses = await rows<Expense>(supabase.from("program_expenses").select("id,program_id,title,amount,photo_url,bn").eq("program_id", data.id).order("expense_date"));
    return { program: data as Program, expenses };
  },

  /** Working teams with their leaders and members, in display order. */
  teams: async (): Promise<Team[]> => {
    if (DEMO) return wait([]);
    const list = await rows<Team>(supabase.from("teams").select("id,name,purpose,bn,position,team_members(id,member_code,name,is_lead,position)").order("position"));
    for (const t of list) t.team_members.sort((a, b) => Number(b.is_lead) - Number(a.is_lead) || a.position - b.position);
    return list;
  },

  members: (): Promise<Member[]> => (DEMO ? wait(demo.demoMembers) : rows<Member>(supabase.rpc("get_public_members"))),

  /** Events a member took part in, newest first, with the program they belong to. */
  memberEvents: (code: string): Promise<MemberEvent[]> =>
    rows<MemberEvent>(supabase.from("member_events").select("id,title,bn,event_date,note,photos,position,program:programs(slug,title,bn)").eq("member_code", code).order("event_date", { ascending: false, nullsFirst: false }).order("position")),

  // A member's duties: the ones written for them (by member ID), the ones for their whole position, then the ones for everyone.
  duties: (position: string, memberCode?: string | null): Promise<Duty[]> =>
    DEMO
      ? wait(demo.demoDuties.filter((d) => d.position === position))
      : rows<Duty>(supabase.from("principal_duties").select("id,position,title,bn,group_order,member_code").is("member_id", null)
          .or(`${memberCode ? `member_code.eq.${JSON.stringify(memberCode)},` : ""}and(member_code.is.null,holder_name.is.null,position.in.(${JSON.stringify(position)},"All principal members"))`).order("group_order"))
          .then((d) => [...d.filter((x) => x.position !== "All principal members"), ...d.filter((x) => x.position === "All principal members")]),

  posts: (): Promise<Post[]> =>
    DEMO ? wait(demo.demoPosts) : rows<Post>(supabase.from("posts").select("id,title,description,image_url,facebook_url,instagram_url,posted_at,popup_enabled,popup_expires_at,bn").order("posted_at", { ascending: false })),

  stories: async (): Promise<{ groups: StoryGroup[]; stories: Story[] }> => {
    if (DEMO) return wait({ groups: demo.demoGroups, stories: demo.demoStories });
    const [groups, stories] = await Promise.all([
      rows<StoryGroup>(supabase.from("section_groups").select("id,title,subtitle,bn,position,placement").order("position")),
      rows<Story>(supabase.from("sections").select("id,group_id,title,subtitle,description,image_url,bn,position").order("position")),
    ]);
    return { groups, stories };
  },

  story: async (id: string): Promise<Story | null> => {
    if (DEMO) return wait(demo.demoStories.find((s) => s.id === id) ?? null);
    const { data, error } = await supabase.from("sections").select("id,group_id,title,subtitle,description,image_url,bn,position").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data as Story | null;
  },

  fund: async (): Promise<Fund> => {
    if (DEMO) return wait(demo.demoFund);
    const r = await rows<Fund>(supabase.rpc("get_fund_summary"));
    const f = r[0];
    return { received: Number(f?.received ?? 0), spent: Number(f?.spent ?? 0), balance: Number(f?.balance ?? 0), supporters_week: Number(f?.supporters_week ?? 0), last_updated: f?.last_updated ?? null };
  },

  donors: (): Promise<Donor[]> => (DEMO ? wait(demo.demoDonors) : rows<Donor>(supabase.rpc("get_recent_donors"))),

  fundExpenses: (): Promise<FundExpense[]> =>
    DEMO ? wait(demo.demoFundExpenses) : rows<FundExpense>(supabase.from("fund_expenses").select("id,name,amount,expense_date,bn").order("expense_date", { ascending: false }).limit(5)),

  verify: async (memberId: string) => {
    if (DEMO) return wait(demo.demoMembers.find((m) => m.member_id === memberId.trim().toUpperCase()) ?? null);
    const r = await rows<Member>(supabase.rpc("verify_member", { _member_id: memberId }));
    return r[0] ?? null;
  },

  // Public forms
  donate: (v: { donor_name: string; phone: string; amount: number; transaction_id: string }) => insert("donations", { ...v, donor_name: v.donor_name || "Anonymous" }),
  volunteer: (v: { program_id: string | null; name: string; phone: string; work_hours: string }) => insert("volunteer_requests", v),
  contact: (v: { name: string; phone: string; email: string; subject: string; message: string }) => insert("contact_messages", v),
  join: (v: { name: string; phone: string; email: string; area: string; interests: string[]; hours_per_week: string; why: string }) => insert("join_applications", v),
};

async function insert(table: string, values: Record<string, unknown>) {
  if (DEMO) return wait(undefined);
  const { error } = await supabase.from(table).insert(values);
  if (error) throw new Error(error.message);
}

/** Load data for a page. Returns data, error and loading state. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (e: Error) => alive && setState({ data: null, error: e.message, loading: false }),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
