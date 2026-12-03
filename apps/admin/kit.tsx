/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState, type ReactNode } from "react";
import { must, supabase } from "@shared/supabase";
import { useData, usePrefs, useToast } from "@shared/core";
import { Avatar, Card, Empty, Failed, Field, Loading, Sheet, shrinkImage } from "@shared/ui";
import { Icon } from "@shared/icons";

export type Row = Record<string, any>;

/* ---------- uploads ---------- */

export async function upload(bucket: string, file: File, folder = "", max = 1800): Promise<string> {
  const blob = await shrinkImage(file, max);
  const ext = blob.type === "image/webp" ? "webp" : (file.name.split(".").pop() || "bin").toLowerCase();
  const path = `${folder ? folder + "/" : ""}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type || file.type });
  if (error) throw new Error(error.message);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/* ---------- shared lookups ---------- */

export interface MemberLite { id: string; full_name: string; member_id: string | null; avatar_url: string | null; position: string; email: string; roles: string[] }
let membersP: Promise<MemberLite[]> | null = null;
export function loadMembers(force = false) {
  if (!membersP || force) {
    membersP = Promise.all([
      must(supabase.from("profiles").select("id,full_name,member_id,avatar_url,position,email").order("full_name")),
      must(supabase.from("user_roles").select("user_id,role")),
    ]).then(([p, r]) => (p as Row[]).map((m) => ({ ...m, full_name: m.full_name || m.email || "—", roles: (r as Row[]).filter((x) => x.user_id === m.id).map((x) => x.role) })) as MemberLite[]);
    membersP.catch(() => { membersP = null; });
  }
  return membersP;
}
export const isActive = (m: MemberLite) => m.roles.some((r) => r !== "pending");
export function useMembers() { return useData(() => loadMembers(), []); }

let programsP: Promise<Row[]> | null = null;
export function loadPrograms(force = false) {
  if (!programsP || force) { programsP = must(supabase.from("programs").select("id,title,slug,type").order("program_date", { ascending: false })) as Promise<Row[]>; programsP.catch(() => { programsP = null; }); }
  return programsP;
}

export function MemberName({ id, members }: { id: string | null; members: MemberLite[] | null }) {
  const m = members?.find((x) => x.id === id);
  return <>{m ? m.full_name : "—"}</>;
}

/* ---------- date helpers ---------- */

export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(+d)) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
export const taka = (n: number | string | null | undefined) => "৳ " + Math.round(Number(n) || 0).toLocaleString("en-IN");
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
export const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

/* ---------- schema-driven form ---------- */

export type FieldType = "text" | "textarea" | "number" | "date" | "datetime" | "bool" | "select" | "image" | "gallery" | "member" | "program" | "bilist" | "url";
export type Label = string | [string, string];
export interface FieldDef { key: string; label: Label; type?: FieldType; options?: [string, string][]; bn?: boolean; bucket?: string; hint?: string; required?: boolean; half?: boolean }

export function FormFields({ fields, value, set }: { fields: FieldDef[]; value: Row; set: (patch: Row) => void }) {
  const { L } = usePrefs();
  const lab = (l: Label) => (Array.isArray(l) ? L(l[0], l[1]) : l);
  return (
    <div className="fgrid">
      {fields.map((f) => {
        const cls = f.half && !f.bn ? "" : "full";
        if (f.bn) {
          const Tag = f.type === "textarea" ? "textarea" : "input";
          return (
            <div key={f.key} className={`bi ${cls}`}>
              <span className="field-label">{lab(f.label)}{f.required && " *"}</span>
              <div className={f.type === "textarea" ? "bi-cols bi-stack" : "bi-cols"}>
                <label><span className="bi-tag">EN</span><Tag value={value[f.key] ?? ""} onChange={(e: any) => set({ [f.key]: e.target.value })} rows={f.type === "textarea" ? 5 : undefined} /></label>
                <label lang="bn"><span className="bi-tag">বাং</span><Tag value={value.bn?.[f.key] ?? ""} onChange={(e: any) => set({ bn: { ...(value.bn ?? {}), [f.key]: e.target.value } })} rows={f.type === "textarea" ? 5 : undefined} /></label>
              </div>
              {f.hint && <span className="field-hint">{f.hint}</span>}
            </div>
          );
        }
        return <div key={f.key} className={cls}><Field label={lab(f.label) + (f.required ? " *" : "")} hint={f.hint}><Input f={f} value={value} set={set} L={L} /></Field></div>;
      })}
    </div>
  );
}

function Input({ f, value, set, L }: { f: FieldDef; value: Row; set: (p: Row) => void; L: (a: string, b: string) => string }) {
  const v = value[f.key];
  const on = (x: unknown) => set({ [f.key]: x });
  switch (f.type) {
    case "textarea": return <textarea value={v ?? ""} onChange={(e) => on(e.target.value)} rows={5} />;
    case "number": return <input type="number" inputMode="decimal" value={v ?? ""} onChange={(e) => on(e.target.value === "" ? null : Number(e.target.value))} />;
    case "date": return <input type="date" value={v ?? ""} onChange={(e) => on(e.target.value || null)} />;
    case "datetime": return <input type="datetime-local" value={toLocalInput(v)} onChange={(e) => on(fromLocalInput(e.target.value))} />;
    case "bool": return <span className="check"><input type="checkbox" checked={!!v} onChange={(e) => on(e.target.checked)} />{L("Yes", "হ্যাঁ")}</span>;
    case "select": return <select value={v ?? ""} onChange={(e) => on(e.target.value)}>{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
    case "url": return <input type="url" inputMode="url" placeholder="https://" value={v ?? ""} onChange={(e) => on(e.target.value)} />;
    case "image": return <ImageInput bucket={f.bucket ?? "site"} value={v} onChange={on} />;
    case "gallery": return <GalleryInput bucket={f.bucket ?? "programs"} value={Array.isArray(v) ? v : []} onChange={on} />;
    case "member": return <MemberSelect value={v} onChange={on} />;
    case "program": return <ProgramSelect value={v} onChange={on} />;
    case "bilist": return <BiList value={Array.isArray(v) ? v : []} onChange={on} />;
    default: return <input value={v ?? ""} onChange={(e) => on(e.target.value)} />;
  }
}

export function ImageInput({ bucket, value, onChange, folder = "" }: { bucket: string; value: string | null; onChange: (url: string | null) => void; folder?: string }) {
  const { L } = usePrefs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <div className="img-in">
      {value ? <img src={value} alt="" /> : <span className="img-ph"><Icon name="image" size={26} /></span>}
      <div className="img-actions">
        <label className="btn btn-ghost btn-sm">
          {busy ? L("Uploading…", "আপলোড হচ্ছে…") : value ? L("Replace", "বদলান") : L("Upload photo", "ছবি দিন")}
          <input type="file" accept="image/*" hidden disabled={busy} onChange={async (e) => {
            const file = e.target.files?.[0]; e.target.value = "";
            if (!file) return;
            setBusy(true);
            try { onChange(await upload(bucket, file, folder)); } catch (err) { toast((err as Error).message, "bad"); }
            setBusy(false);
          }} />
        </label>
        {value && <button type="button" className="linkbtn" onClick={() => onChange(null)}>{L("Remove", "সরান")}</button>}
      </div>
    </div>
  );
}

export function GalleryInput({ bucket, value, onChange, max }: { bucket: string; value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const { L } = usePrefs();
  const toast = useToast();
  const [busy, setBusy] = useState(0);
  const move = (i: number, d: number) => { const x = [...value]; const j = i + d; if (j < 0 || j >= x.length) return; [x[i], x[j]] = [x[j], x[i]]; onChange(x); };
  return (
    <div className="gallery-in">
      {value.map((u, i) => (
        <figure key={u + i}>
          <img src={u} alt="" />
          <div>
            <button type="button" className="icon-btn" onClick={() => move(i, -1)} title={L("Move left", "বাঁয়ে")}><Icon name="back" size={16} /></button>
            <button type="button" className="icon-btn" onClick={() => onChange(value.filter((_, k) => k !== i))} title={L("Remove", "সরান")}><Icon name="trash" size={16} /></button>
          </div>
        </figure>
      ))}
      <label className="gallery-add">
        <Icon name="plus" />
        <span>{busy ? L(`Uploading ${busy}…`, `আপলোড ${busy}…`) : L("Add photos", "ছবি যোগ")}</span>
        <input type="file" accept="image/*" multiple hidden onChange={async (e) => {
          const files = Array.from(e.target.files ?? []); e.target.value = "";
          if (!files.length) return;
          setBusy(files.length);
          const urls: string[] = [];
          for (const f of files) { try { urls.push(await upload(bucket, f, "", max)); } catch (err) { toast((err as Error).message, "bad"); } setBusy((n) => n - 1); }
          onChange([...value, ...urls]);
        }} />
      </label>
    </div>
  );
}

function BiList({ value, onChange }: { value: { en?: string; bn?: string }[]; onChange: (v: { en?: string; bn?: string }[]) => void }) {
  const { L } = usePrefs();
  const set = (i: number, k: "en" | "bn", s: string) => onChange(value.map((x, j) => (j === i ? { ...x, [k]: s } : x)));
  return (
    <div className="bilist">
      {value.map((x, i) => (
        <div key={i} className="bilist-row">
          <input placeholder="English" value={x.en ?? ""} onChange={(e) => set(i, "en", e.target.value)} />
          <input placeholder="বাংলা" lang="bn" value={x.bn ?? ""} onChange={(e) => set(i, "bn", e.target.value)} />
          <button type="button" className="icon-btn" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={L("Remove", "সরান")}><Icon name="x" size={16} /></button>
        </div>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...value, { en: "", bn: "" }])}><Icon name="plus" size={16} />{L("Add line", "লাইন যোগ")}</button>
    </div>
  );
}

export function MemberSelect({ value, onChange, activeOnly = true, placeholder }: { value: string | null; onChange: (id: string | null) => void; activeOnly?: boolean; placeholder?: string }) {
  const { L } = usePrefs();
  const { data } = useMembers();
  const list = (data ?? []).filter((m) => !activeOnly || isActive(m));
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{placeholder ?? L("Choose a member", "সদস্য বাছুন")}</option>
      {list.map((m) => <option key={m.id} value={m.id}>{m.full_name}{m.member_id ? ` · ${m.member_id}` : ""}</option>)}
    </select>
  );
}

function ProgramSelect({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { L } = usePrefs();
  const { data } = useData(() => loadPrograms(), []);
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{L("No program", "কোনো প্রোগ্রাম নয়")}</option>
      {(data ?? []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
    </select>
  );
}

/* ---------- edit sheet: insert / update / delete one row ---------- */

export interface EditProps {
  title: string; table: string; fields: FieldDef[]; row: Row | null; defaults?: Row; pk?: string;
  onClose: () => void; onSaved: () => void; deletable?: boolean;
  transform?: (payload: Row, isNew: boolean) => Row | Promise<Row>;
  children?: (row: Row) => ReactNode;
  wide?: boolean;
}

export function EditSheet({ title, table, fields, row, defaults, pk = "id", onClose, onSaved, deletable = true, transform, children, wide }: EditProps) {
  const { L } = usePrefs();
  const toast = useToast();
  const isNew = !row;
  const [v, setV] = useState<Row>(() => ({ ...(defaults ?? {}), ...(row ?? {}), bn: { ...(defaults?.bn ?? {}), ...(row?.bn ?? {}) } }));
  const [busy, setBusy] = useState(false);
  const set = (p: Row) => setV((x) => ({ ...x, ...p }));

  const save = async () => {
    const missing = fields.find((f) => f.required && (v[f.key] == null || v[f.key] === ""));
    if (missing) { const n = Array.isArray(missing.label) ? L(missing.label[0], missing.label[1]) : missing.label; toast(L(`${n} is required.`, `${n} দিতে হবে।`), "bad"); return; }
    setBusy(true);
    try {
      let payload: Row = {};
      for (const f of fields) payload[f.key] = v[f.key] ?? (f.type === "bool" ? false : f.type === "gallery" || f.type === "bilist" ? [] : ["number", "date", "datetime", "image", "member", "program"].includes(f.type ?? "") ? null : "");
      if (fields.some((f) => f.bn)) payload.bn = v.bn ?? {};
      if (defaults) for (const k of Object.keys(defaults)) if (!(k in payload) && isNew) payload[k] = defaults[k];
      if (transform) payload = await transform(payload, isNew);
      if (isNew) await must(supabase.from(table).insert(payload));
      else await must(supabase.from(table).update(payload).eq(pk, row![pk]));
      toast(L("Saved", "সেভ হয়েছে"));
      onSaved(); onClose();
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  const remove = async () => {
    if (!confirm(L("Delete this permanently? This cannot be undone.", "স্থায়ীভাবে মুছবেন? এটা আর ফেরানো যাবে না।"))) return;
    setBusy(true);
    try { await must(supabase.from(table).delete().eq(pk, row![pk])); toast(L("Deleted", "মুছে ফেলা হয়েছে")); onSaved(); onClose(); }
    catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };

  return (
    <Sheet title={title} onClose={onClose} wide={wide ?? fields.some((f) => f.bn)}>
      <div className="form">
        <FormFields fields={fields} value={v} set={set} />
        {!isNew && children?.(row!)}
        <div className="sheet-actions">
          {!isNew && deletable && <button className="btn btn-danger" onClick={remove} disabled={busy}><Icon name="trash" size={16} />{L("Delete", "মুছুন")}</button>}
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>{L("Cancel", "বাতিল")}</button>
          <button className="btn btn-gold" onClick={save} disabled={busy}>{busy ? L("Saving…", "সেভ হচ্ছে…") : L("Save", "সেভ করুন")}</button>
        </div>
      </div>
    </Sheet>
  );
}

/* ---------- list + edit for a whole table ---------- */

export interface CrudProps {
  table: string; select?: string; order?: [string, boolean]; fields: FieldDef[]; defaults?: Row; pk?: string;
  itemTitle: (r: Row) => ReactNode; itemSub?: (r: Row) => ReactNode; itemSide?: (r: Row) => ReactNode; itemImage?: (r: Row) => string | null | undefined;
  noun: string; nounBn: string; searchKeys?: string[]; deletable?: boolean; intro?: ReactNode;
  filter?: (q: any) => any; transform?: EditProps["transform"]; extra?: EditProps["children"];
  headerExtra?: ReactNode; canAdd?: boolean;
}

export function Crud(p: CrudProps) {
  const { L } = usePrefs();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Row | null | undefined>(undefined);
  const res = useData(async () => {
    let query = supabase.from(p.table).select(p.select ?? "*");
    if (p.filter) query = p.filter(query);
    if (p.order) query = query.order(p.order[0], { ascending: p.order[1], nullsFirst: false });
    return (await must(query.limit(1000))) as unknown as Row[];
  }, [p.table]);
  const rows = useMemo(() => {
    const all = res.data ?? [];
    const s = q.trim().toLowerCase();
    if (!s) return all;
    const keys = p.searchKeys ?? ["title", "name"];
    return all.filter((r) => keys.some((k) => String(r[k] ?? "").toLowerCase().includes(s)));
  }, [res.data, q, p.searchKeys]);

  return (
    <div className="stack">
      {p.intro}
      <div className="toolbar">
        <div className="search"><Icon name="search" /><input placeholder={L("Search", "খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {p.headerExtra}
        {p.canAdd !== false && <button className="btn btn-gold" onClick={() => setEdit(null)}><Icon name="plus" size={18} />{L(`Add ${p.noun}`, `${p.nounBn} যোগ করুন`)}</button>}
      </div>
      <Card>
        {res.loading ? <Loading /> : res.error ? <Failed onRetry={res.reload} /> : !rows.length ? (
          <Empty text={q ? L("Nothing matches your search.", "খোঁজার সাথে কিছু মেলেনি।") : L(`No ${p.noun} yet. Add the first one.`, `এখনো কোনো ${p.nounBn} নেই। প্রথমটি যোগ করুন।`)} />
        ) : (
          <div className="list">
            {rows.map((r) => (
              <button key={r[p.pk ?? "id"]} className="item" onClick={() => setEdit(r)}>
                {p.itemImage && (p.itemImage(r) ? <img className="thumb" src={p.itemImage(r)!} alt="" /> : <span className="thumb thumb-ph"><Icon name="image" size={18} /></span>)}
                <span className="item-main"><span className="item-title">{p.itemTitle(r)}</span>{p.itemSub && <span className="item-sub">{p.itemSub(r)}</span>}</span>
                {p.itemSide?.(r)}
              </button>
            ))}
          </div>
        )}
      </Card>
      {edit !== undefined && (
        <EditSheet title={edit ? L(`Edit ${p.noun}`, `${p.nounBn} এডিট`) : L(`New ${p.noun}`, `নতুন ${p.nounBn}`)} table={p.table} fields={p.fields} row={edit} defaults={p.defaults} pk={p.pk}
          onClose={() => setEdit(undefined)} onSaved={res.reload} deletable={p.deletable} transform={p.transform}>{p.extra}</EditSheet>
      )}
    </div>
  );
}

/* ---------- small pieces ---------- */

export function PersonLine({ m, sub, side }: { m: MemberLite | undefined; sub?: ReactNode; side?: ReactNode }) {
  return (
    <>
      <Avatar name={m?.full_name ?? "?"} src={m?.avatar_url} size={38} />
      <span className="item-main"><span className="item-title">{m?.full_name ?? "—"}</span>{sub && <span className="item-sub">{sub}</span>}</span>
      {side}
    </>
  );
}

export const statusTone = (s: string): "good" | "bad" | "warn" | "gold" | "plain" =>
  ["approved", "paid", "accepted", "replied", "present", "matched"].includes(s) ? "good"
    : ["rejected", "overdue", "absent", "failed"].includes(s) ? "bad"
      : ["pending", "new", "submitted", "late", "unpaid"].includes(s) ? "warn" : "plain";
