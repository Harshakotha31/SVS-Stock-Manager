"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Product } from "@/lib/types";

type Session = { id: string; status: "draft" | "submitted" | "approved" | "rejected"; notes: string | null; created_by: string | null; created_at: string; approved_by?: string | null; };
type CountItem = { id: string; session_id: string; product_id: string; system_quantity: number; counted_quantity: number; system_weight_g: number; counted_weight_g: number; difference_note: string | null; product?: Product };
type DraftLine = { product_id: string; counted_quantity: string; counted_weight_g: string; difference_note: string };
const n = (v: unknown) => Number(v ?? 0);
const fmt = (v: unknown) => n(v).toLocaleString("en-IN", { maximumFractionDigits: 3 });

export default function AdjustmentsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [counts, setCounts] = useState<CountItem[]>([]);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [selected, setSelected] = useState("");
  const [notes, setNotes] = useState("");
  const [role, setRole] = useState("");
  const [userId, setUserId] = useState("");
  const [activeSession, setActiveSession] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState(false);
  const canApprove = role === "owner" || role === "manager";
  const tell = (s: string, bad = false) => { setMessage(s); setErrorMessage(bad); };

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); tell("Supabase is not configured. Check your Vercel environment variables.", true); return; }
    setLoading(true);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { tell("Please sign in again.", true); setLoading(false); return; }
    setUserId(auth.user.id);
    const [{ data: profile, error: profileError }, { data: p, error: pError }, { data: s, error: sError }] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle(),
      supabase.from("products").select("*").order("name"),
      supabase.from("stock_count_sessions").select("*").order("created_at", { ascending: false })
    ]);
    if (profileError) tell(`Could not read your role: ${profileError.message}`, true); else setRole(profile?.role ?? "");
    if (pError) tell(`Could not load products: ${pError.message}`, true); else setProducts((p ?? []) as Product[]);
    if (sError) tell(`Could not load adjustment sessions: ${sError.message}`, true); else setSessions((s ?? []) as Session[]);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function openSession() {
    if (!supabase || !userId) return;
    if (!lines.length) { tell("Add at least one product to count.", true); return; }
    setBusy(true); tell("");
    const { data: session, error } = await supabase.from("stock_count_sessions").insert({ status: "draft", notes: notes.trim() || null, created_by: userId }).select("*").single();
    if (error || !session) { tell(`Could not create count: ${error?.message ?? "Unknown error"}`, true); setBusy(false); return; }
    const payload = lines.map((line) => {
      const p = products.find((x) => x.id === line.product_id)!;
      return { session_id: session.id, product_id: p.id, system_quantity: n(p.quantity), counted_quantity: n(line.counted_quantity), system_weight_g: n(p.net_weight_g), counted_weight_g: n(line.counted_weight_g), difference_note: line.difference_note.trim() || null };
    });
    const { error: itemError } = await supabase.from("stock_count_items").insert(payload);
    if (itemError) { await supabase.from("stock_count_sessions").delete().eq("id", session.id); tell(`Could not save counted products: ${itemError.message}`, true); setBusy(false); return; }
    setActiveSession(session.id); setLines([]); setNotes(""); await load(); tell("Stock count saved as draft."); setBusy(false);
  }

  async function changeStatus(session: Session, status: "submitted" | "rejected") {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.from("stock_count_sessions").update({ status }).eq("id", session.id).eq("status", "draft");
    if (error) tell(`Could not update count: ${error.message}`, true); else { tell(status === "submitted" ? "Count submitted for approval." : "Count rejected."); await load(); }
    setBusy(false);
  }

  async function approve(session: Session) {
    if (!supabase || !canApprove || session.status !== "submitted") return;
    setBusy(true); tell("");
    const { data: rows, error: readError } = await supabase.from("stock_count_items").select("*").eq("session_id", session.id);
    if (readError || !rows?.length) { tell(`Could not load count items: ${readError?.message ?? "No items found"}`, true); setBusy(false); return; }
    // Apply each approved physical count to the product's independent piece and gram balances.
    for (const item of rows as CountItem[]) {
      const product = products.find((p) => p.id === item.product_id);
      if (!product) { tell("A product in this count no longer exists. Approval stopped.", true); setBusy(false); return; }
      const qDelta = n(item.counted_quantity) - n(item.system_quantity);
      const wDelta = n(item.counted_weight_g) - n(item.system_weight_g);
      const { error: updateError } = await supabase.from("products").update({ quantity: n(item.counted_quantity), net_weight_g: n(item.counted_weight_g), updated_at: new Date().toISOString() }).eq("id", item.product_id);
      if (updateError) { tell(`Could not update ${product.name}: ${updateError.message}. Check earlier items before retrying.`, true); setBusy(false); return; }
      if (qDelta !== 0 || wDelta !== 0) {
        const { error: moveError } = await supabase.from("stock_movements").insert({ product_id: item.product_id, movement_type: "adjustment_in", quantity_delta: qDelta, weight_delta_g: wDelta, reference_type: "stock_count", reference_id: session.id, note: item.difference_note || "Approved physical stock count", created_by: userId });
        if (moveError) { tell(`Stock updated for ${product.name}, but movement history failed: ${moveError.message}. Contact the owner before retrying approval.`, true); setBusy(false); return; }
      }
      await supabase.from("audit_logs").insert({ actor_id: userId, action: "stock_count_approved", entity_type: "product", entity_id: item.product_id, before_data: { quantity: item.system_quantity, net_weight_g: item.system_weight_g }, after_data: { quantity: item.counted_quantity, net_weight_g: item.counted_weight_g, session_id: session.id } });
    }
    const { error: approveError } = await supabase.from("stock_count_sessions").update({ status: "approved", approved_by: userId, approved_at: new Date().toISOString() }).eq("id", session.id).eq("status", "submitted");
    if (approveError) tell(`Stock was updated, but approval status failed: ${approveError.message}. Please contact the owner.`, true);
    else tell("Count approved and inventory balances updated.");
    setBusy(false); await load();
  }

  const addLine = () => {
    if (!selected || lines.some((l) => l.product_id === selected)) return;
    const p = products.find((x) => x.id === selected); if (!p) return;
    setLines((old) => [...old, { product_id: selected, counted_quantity: String(p.quantity), counted_weight_g: String(p.net_weight_g), difference_note: "" }]); setSelected("");
  };
  const pending = useMemo(() => sessions.filter((s) => s.status === "submitted").length, [sessions]);

  return <main>
    <div className="page-heading"><div><h1>Stock Adjustments</h1><p>Physical stock count · Pieces and grams · Approval history</p></div><button className="secondary" onClick={() => void load()} disabled={busy}>Refresh</button></div>
    {message && <div className={errorMessage ? "notice error" : "notice"}>{message}</div>}
    {!isSupabaseConfigured && <div className="notice error">Supabase connection is not configured.</div>}
    <div className="stats-grid"><div className="stat-card"><span>Products</span><strong>{products.length}</strong></div><div className="stat-card"><span>Pending approval</span><strong>{pending}</strong></div><div className="stat-card"><span>Your role</span><strong>{role || "—"}</strong></div></div>
    <section className="panel"><div className="panel-heading"><div><h2>New physical stock count</h2><p>Enter the actual pieces and weight. System values are captured automatically.</p></div></div>
      <div className="form-grid"><label>Choose product<select value={selected} onChange={(e) => setSelected(e.target.value)}><option value="">Select product</option>{products.map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select></label><div className="form-action"><button type="button" onClick={addLine} disabled={!selected}>Add product</button></div></div>
      {lines.length > 0 && <div className="table-wrap"><table><thead><tr><th>Product</th><th>System pcs</th><th>Actual pcs</th><th>System g</th><th>Actual g</th><th>Reason / note</th><th></th></tr></thead><tbody>{lines.map((line, i) => { const p = products.find((x) => x.id === line.product_id)!; return <tr key={line.product_id}><td><b>{p.name}</b><small>{p.sku} · {p.purity}</small></td><td>{fmt(p.quantity)}</td><td><input type="number" min="0" step="0.001" value={line.counted_quantity} onChange={(e) => setLines((a) => a.map((x, j) => j === i ? { ...x, counted_quantity: e.target.value } : x))}/><small>Δ {fmt(n(line.counted_quantity) - n(p.quantity))} pcs</small></td><td>{fmt(p.net_weight_g)}</td><td><input type="number" min="0" step="0.001" value={line.counted_weight_g} onChange={(e) => setLines((a) => a.map((x, j) => j === i ? { ...x, counted_weight_g: e.target.value } : x))}/><small>Δ {fmt(n(line.counted_weight_g) - n(p.net_weight_g))} g</small></td><td><input value={line.difference_note} placeholder="Missing, damaged, found..." onChange={(e) => setLines((a) => a.map((x, j) => j === i ? { ...x, difference_note: e.target.value } : x))}/></td><td><button className="danger small" onClick={() => setLines((a) => a.filter((_, j) => j !== i))}>Remove</button></td></tr>; })}</tbody></table></div>}
      <label>Count notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes about this stock count" rows={2}/></label>
      <div className="actions"><button onClick={() => void openSession()} disabled={busy || loading || !lines.length}>{busy ? "Saving…" : "Save stock count"}</button></div>
    </section>
    <section className="panel"><div className="panel-heading"><div><h2>Adjustment history</h2><p>Drafts can be submitted. Only owner or manager can approve or reject.</p></div></div>
      {loading ? <p>Loading stock adjustments…</p> : sessions.length === 0 ? <div className="empty">No stock counts yet.</div> : <div className="table-wrap"><table><thead><tr><th>Date</th><th>Count ID</th><th>Status</th><th>Products</th><th>Actions</th></tr></thead><tbody>{sessions.map((s) => <tr key={s.id}><td>{new Date(s.created_at).toLocaleString("en-IN")}</td><td><code>{s.id.slice(0, 8)}</code></td><td><span className={`status ${s.status}`}>{s.status}</span></td><td><button className="text-button" onClick={async () => { if (!supabase) return; const { data } = await supabase.from("stock_count_items").select("*, products(name,sku)").eq("session_id", s.id); setCounts((data ?? []) as CountItem[]); setActiveSession(s.id); }}>{counts.length && activeSession === s.id ? `${counts.length} loaded` : "View count"}</button></td><td className="actions-inline">{s.status === "draft" && <button className="small" disabled={busy} onClick={() => void changeStatus(s, "submitted")}>Submit</button>}{s.status === "submitted" && canApprove && <><button className="small" disabled={busy} onClick={() => void approve(s)}>Approve & update stock</button><button className="danger small" disabled={busy} onClick={() => void changeStatus(s, "rejected")}>Reject</button></>}{s.status === "submitted" && !canApprove && <span>Awaiting owner/manager</span>}</td></tr>)}</tbody></table></div>}
      {activeSession && counts.length > 0 && <div className="table-wrap detail-table"><h3>Count details · {activeSession.slice(0, 8)}</h3><table><thead><tr><th>Product</th><th>System pcs</th><th>Actual pcs</th><th>Difference</th><th>System g</th><th>Actual g</th><th>Difference</th><th>Note</th></tr></thead><tbody>{counts.map((c) => <tr key={c.id}><td>{(c as any).products?.name ?? products.find(p => p.id === c.product_id)?.name ?? c.product_id.slice(0,8)}</td><td>{fmt(c.system_quantity)}</td><td>{fmt(c.counted_quantity)}</td><td>{fmt(n(c.counted_quantity)-n(c.system_quantity))} pcs</td><td>{fmt(c.system_weight_g)}</td><td>{fmt(c.counted_weight_g)}</td><td>{fmt(n(c.counted_weight_g)-n(c.system_weight_g))} g</td><td>{c.difference_note || "—"}</td></tr>)}</tbody></table></div>}
    </section>
    <p className="muted">Important: approval updates pieces and grams independently. Keep your Supabase policies enabled. Test with sample products before using live stock.</p>
  </main>;
}
