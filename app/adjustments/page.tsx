"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = { id: string; sku: string; name: string; quantity: number; net_weight_g: number; tracking_mode: "pieces" | "weight" | "both" };
type Session = { id: string; status: string; notes: string | null; created_by: string | null; created_at: string; submitted_at?: string | null; reviewed_by?: string | null; review_note?: string | null; approved_at?: string | null };
type CountItem = { id: string; session_id: string; product_id: string; system_quantity: number; counted_quantity: number; system_weight_g: number; counted_weight_g: number; difference_note: string | null; product?: Product };
type Profile = { role: string; full_name: string | null };
type Movement = { id: string; product_id: string; movement_type: string; quantity_delta: number; weight_delta_g: number; note: string | null; created_at: string; created_by: string | null; product?: Product };

const fmt = (v: number) => Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
const date = (v: string) => new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function AdjustmentsPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [items, setItems] = useState<CountItem[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [role, setRole] = useState("sales");
  const [notes, setNotes] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const notify = (s: string, isError = false) => { setMessage(s); setError(isError); };
  const load = useCallback(async (sessionId?: string) => {
    if (!supabase) { setLoading(false); notify("Supabase is not configured. Check your Vercel environment variables.", true); return; }
    setLoading(true);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setLoading(false); notify("Please sign in again.", true); return; }
    const [{ data: profile, error: profileError }, { data: productRows, error: productError }, { data: sessionRows, error: sessionError }, { data: movementRows, error: movementError }] = await Promise.all([
      supabase.from("profiles").select("role,full_name").eq("id", auth.user.id).maybeSingle(),
      supabase.from("products").select("id,sku,name,quantity,net_weight_g,tracking_mode").order("name"),
      supabase.from("stock_count_sessions").select("id,status,notes,created_by,created_at,submitted_at,reviewed_by,review_note,approved_at").order("created_at", { ascending: false }).limit(50),
      supabase.from("stock_movements").select("id,product_id,movement_type,quantity_delta,weight_delta_g,note,created_at,created_by").order("created_at", { ascending: false }).limit(100)
    ]);
    if (profileError) notify(`Could not read your staff role: ${profileError.message}`, true);
    else setRole((profile as Profile | null)?.role ?? "sales");
    if (productError) notify(`Could not load products: ${productError.message}`, true); else setProducts((productRows ?? []) as Product[]);
    if (sessionError) notify(`Could not load count sessions: ${sessionError.message}`, true); else setSessions((sessionRows ?? []) as Session[]);
    if (movementError) notify(`Could not load movement history: ${movementError.message}`, true);
    else { const productMap = new Map((productRows ?? []).map((p: any) => [p.id, p as Product])); setMovements(((movementRows ?? []) as Movement[]).map((m) => ({ ...m, product: productMap.get(m.product_id) }))); }
    const activeId = sessionId || selected || sessionRows?.[0]?.id || "";
    setSelected(activeId);
    if (activeId) {
      const { data: itemRows, error: itemError } = await supabase.from("stock_count_items").select("*").eq("session_id", activeId).order("product_id");
      if (itemError) notify(`Could not load count items: ${itemError.message}`, true);
      else {
        const rows = (itemRows ?? []) as CountItem[];
        const productMap = new Map((productRows ?? []).map((p: any) => [p.id, p as Product]));
        setItems(rows.map((item) => ({ ...item, product: productMap.get(item.product_id) })));
      }
    } else setItems([]);
    setLoading(false);
  }, [selected]);

  useEffect(() => { void load(""); /* initial load */ }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const current = sessions.find((s) => s.id === selected);
  const isManager = role === "owner" || role === "manager";
  const canCount = ["owner", "manager", "stock"].includes(role);
  const differences = useMemo(() => items.filter((i) => Number(i.counted_quantity) !== Number(i.system_quantity) || Number(i.counted_weight_g) !== Number(i.system_weight_g)).length, [items]);

  async function startCount() {
    if (!supabase) return;
    setBusy(true); notify("");
    const { data, error: rpcError } = await supabase.rpc("svs_start_stock_count", { p_notes: notes || null });
    setBusy(false);
    if (rpcError) { notify(`Could not start count: ${rpcError.message}`, true); return; }
    setNotes(""); notify("New physical stock count created."); await load(data as string);
  }

  async function saveItem(item: CountItem, field: "counted_quantity" | "counted_weight_g", value: string) {
    if (!supabase || !current || current.status !== "draft") return;
    const next = Number(value);
    if (!Number.isFinite(next) || next < 0) { notify("Enter a valid non-negative number.", true); return; }
    const updated = { ...item, [field]: next };
    setItems((all) => all.map((x) => x.id === item.id ? updated : x));
    const { error: rpcError } = await supabase.rpc("svs_save_stock_count_item", {
      p_session_id: current.id, p_product_id: item.product_id,
      p_counted_quantity: updated.counted_quantity, p_counted_weight_g: updated.counted_weight_g,
      p_difference_note: updated.difference_note
    });
    if (rpcError) { notify(`Could not save count: ${rpcError.message}`, true); await load(current.id); }
    else notify("Count saved.");
  }

  async function submitCount() {
    if (!supabase || !current) return;
    setBusy(true); const { error: rpcError } = await supabase.rpc("svs_submit_stock_count", { p_session_id: current.id }); setBusy(false);
    if (rpcError) notify(`Could not submit count: ${rpcError.message}`, true);
    else { notify("Count submitted for manager approval."); await load(current.id); }
  }

  async function review(decision: "approved" | "rejected") {
    if (!supabase || !current) return;
    if (decision === "rejected" && !reviewNote.trim()) { notify("Enter a reason before rejecting.", true); return; }
    const prompt = decision === "approved" ? "Approve this count and apply its differences to stock?" : "Reject this count? Stock will remain unchanged.";
    if (!window.confirm(prompt)) return;
    setBusy(true);
    const { error: rpcError } = await supabase.rpc("svs_review_stock_count", { p_session_id: current.id, p_decision: decision, p_review_note: reviewNote || null });
    setBusy(false);
    if (rpcError) notify(`Could not ${decision} count: ${rpcError.message}`, true);
    else { setReviewNote(""); notify(decision === "approved" ? "Count approved. Recorded stock movements have been applied." : "Count rejected. Stock was not changed."); await load(current.id); }
  }

  return <>
    <div className="page-heading"><div><h1>Stock Adjustments</h1><p>Physical count → staff submission → owner/manager approval → recorded stock movements.</p></div></div>
    {message && <div className={`notice ${error ? "error" : ""}`}>{message}</div>}
    <section className="panel" style={{ marginBottom: 18 }}>
      <div className="panel-header"><div><h2>Start physical stock count</h2><p>Creates a snapshot of current pieces and grams for every product.</p></div><span className="status-pill">Role: {role}</span></div>
      <div className="form-row" style={{ alignItems: "end" }}>
        <label style={{ flex: 1 }}>Count notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Monthly physical stock check" /></label>
        <button className="primary-btn" disabled={!canCount || busy || loading} onClick={startCount}>{busy ? "Please wait…" : "＋ Start new count"}</button>
      </div>
      {!canCount && <p className="muted" style={{ marginTop: 10 }}>Your role can view count history but cannot start or edit counts.</p>}
    </section>

    <div className="grid-two" style={{ alignItems: "start" }}>
      <section className="panel">
        <div className="panel-header"><div><h2>Count sessions</h2><p>Recent physical stock counts</p></div><button className="secondary-btn" onClick={() => void load(selected)}>Refresh</button></div>
        {loading ? <div className="empty">Loading sessions…</div> : sessions.length === 0 ? <div className="empty">No stock counts yet. Start your first count above.</div> : <div className="stack-list">{sessions.map((s) => <button key={s.id} className={`list-row ${selected === s.id ? "selected" : ""}`} onClick={() => void load(s.id)}><span><strong>{s.notes || "Physical stock count"}</strong><small>{date(s.created_at)}</small></span><span className={`status-pill ${s.status}`}>{s.status}</span></button>)}</div>}
      </section>

      <section className="panel">
        <div className="panel-header"><div><h2>Count details</h2><p>{current ? `${date(current.created_at)} · ${items.length} products · ${differences} differences` : "Select a session"}</p></div>{current && <span className={`status-pill ${current.status}`}>{current.status}</span>}</div>
        {!current ? <div className="empty">Choose a count session to view its products.</div> : <>
          {current.status === "draft" && <p className="muted">Enter the physical count. Pieces and grams are saved separately. Saving a count does not change inventory.</p>}
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Product</th><th>System pcs</th><th>Count pcs</th><th>System g</th><th>Count g</th></tr></thead><tbody>
            {items.map((item) => <tr key={item.id}><td><strong>{item.product?.name ?? "Product"}</strong><small>{item.product?.sku ?? item.product_id}</small></td><td>{fmt(Number(item.system_quantity))}</td><td>{current.status === "draft" ? <input aria-label="Counted pieces" type="number" min="0" step="0.001" defaultValue={item.counted_quantity} onBlur={(e) => { if (Number(e.target.value) !== Number(item.counted_quantity)) void saveItem(item, "counted_quantity", e.target.value); }} /> : fmt(Number(item.counted_quantity))}</td><td>{fmt(Number(item.system_weight_g))}</td><td>{current.status === "draft" ? <input aria-label="Counted grams" type="number" min="0" step="0.001" defaultValue={item.counted_weight_g} onBlur={(e) => { if (Number(e.target.value) !== Number(item.counted_weight_g)) void saveItem(item, "counted_weight_g", e.target.value); }} /> : fmt(Number(item.counted_weight_g))}</td></tr>)}
          </tbody></table></div>
          {current.status === "draft" && <div className="action-row"><span className="muted">{differences} product(s) differ from system stock.</span><button className="primary-btn" disabled={busy || !canCount} onClick={submitCount}>Submit for approval</button></div>}
          {current.status === "submitted" && isManager && <div className="review-box"><label>Review note (required if rejecting)<input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Reason / approval note" /></label><div className="action-row"><button className="secondary-btn danger-btn" disabled={busy} onClick={() => void review("rejected")}>Reject count</button><button className="primary-btn" disabled={busy} onClick={() => void review("approved")}>Approve & apply stock changes</button></div></div>}
          {current.status === "submitted" && !isManager && <div className="notice">Waiting for owner/manager approval. Inventory has not changed.</div>}
          {current.status === "approved" && <div className="notice">Approved. Stock differences were applied as recorded stock movements.</div>}
          {current.status === "rejected" && <div className="notice">Rejected. Stock was not changed. {current.review_note || ""}</div>}
        </>}
      </section>
    </div>
    <section className="panel" style={{ marginTop: 18 }}>
      <div className="panel-header"><div><h2>Permanent stock movement history</h2><p>Latest 100 recorded movements. Approved counts appear here as adjustment transactions.</p></div><button className="secondary-btn" onClick={() => void load(selected)}>Refresh history</button></div>
      {movements.length === 0 ? <div className="empty">No stock movements recorded yet.</div> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Date</th><th>Product</th><th>Transaction</th><th>Pieces Δ</th><th>Weight Δ</th><th>Note</th></tr></thead><tbody>
        {movements.map((m) => <tr key={m.id}><td>{date(m.created_at)}</td><td><strong>{m.product?.name ?? "Product"}</strong><small>{m.product?.sku ?? m.product_id}</small></td><td>{m.movement_type.replaceAll("_", " ")}</td><td>{Number(m.quantity_delta) > 0 ? "+" : ""}{fmt(Number(m.quantity_delta))}</td><td>{Number(m.weight_delta_g) > 0 ? "+" : ""}{fmt(Number(m.weight_delta_g))} g</td><td>{m.note || "—"}</td></tr>)}
      </tbody></table></div>}
    </section>
  </>;
}
