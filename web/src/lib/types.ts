export type Lang = "en" | "bn";
export type Kind = "flood" | "winter" | "ramadan" | "other";
export type BnFields = Record<string, unknown>;
export type BiText = { en?: string; bn?: string };

export interface Program {
  id: string;
  slug: string;
  type: "completed" | "upcoming";
  kind: Kind;
  title: string;
  subtitle: string;
  description: string;
  location: string;
  program_date: string | null;
  cover_image: string | null;
  gallery: string[];
  timeline: BiText[];
  people_reached: number;
  volunteers_count: number;
  volunteers_needed: number;
  budget_goal: number;
  fund_raised: number;
  facebook_url: string;
  instagram_url: string;
  bn: BnFields;
}

export interface Expense { id: string; program_id: string; title: string; amount: number; photo_url: string | null; bn: BnFields }

export interface Member {
  slug: string;
  full_name: string;
  position: string;
  bio: string;
  bn: BnFields;
  avatar_url: string | null;
  landscape_image: string | null;
  member_id: string | null;
  membership_date: string | null;
  blood_group: string;
  facebook_url: string;
  instagram_url: string;
  whatsapp_url: string;
  phone: string;
  public_email: string;
  role: string | null;
  address?: string;
}

export interface TeamMember { id: string; member_code: string | null; name: string; is_lead: boolean; position: number }
export interface Team { id: string; name: string; purpose: string; bn: BnFields; position: number; team_members: TeamMember[] }

export interface Duty { id: string; position: string; title: string; bn: BnFields; group_order: number }

export interface Post {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  facebook_url: string;
  instagram_url: string;
  posted_at: string;
  popup_enabled: boolean;
  popup_expires_at: string | null;
  bn: BnFields;
}

export interface Story { id: string; group_id: string | null; title: string; subtitle: string; description: string; image_url: string | null; bn: BnFields; position: number }
export interface StoryGroup { id: string; title: string; subtitle: string; bn: BnFields; position: number; placement?: "home" | "about" }

export interface Fund { received: number; spent: number; balance: number; supporters_week: number; last_updated: string | null }
export interface Donor { donor_name: string; amount: number; approved_at: string }
export interface FundExpense { id: string; name: string; amount: number; expense_date: string; bn: BnFields }
export interface ContentRow { key: string; en: string; bn: string }

export interface MemberEvent { id: string; title: string; bn: BnFields; event_date: string | null; note: string; photos: string[]; position: number; program: { slug: string; title: string; bn: BnFields } | null }
