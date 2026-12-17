"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Product } from "@/lib/types";

type ProductForm = {
  sku: string; name: string; category: string; purity: string;
  tracking_mode: "pieces" | "weight" | "both";
  quantity: string; net_weight_g: string; min_quantity: string;
  min_weight_g: string; purchase_rate: string;
};

const blank: ProductForm = {
  sku: "", name: "", category: "God articles", purity: "999",
  tracking_mode: "both", quantity: "0", net_weight_g: "0",
  min_quantity: "0", min_weight_g: "0", purchase_rate: "0"
};
const categories = ["God articles", "Pooja items", "Silver jewellery", "Gift articles", "Coins", "Raw silver", "Other"];
const purities = ["999", "925", "92.5", "900", "800", "Other"];
const number = (value: string) => Number(value || 0);
const fmt = (value: number) => Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });

function isLow(p: Product) {
  const piecesLow = p.tracking_mode !== "weight" && p.min_quantity > 0 && Number(p.quantity) <= Number(p.min_quantity);
  const weightLow = p.tracking_mode !== "pieces" && p.min_weight_g > 0 && Number(p.net_weight_g) <= Number(p.min_weight_g);
  return piecesLow || weightLow;
}

export default function ProductsPage() {
  const [items, setItems] = useState<Product[]>([]);
  const [form, setForm] = useState<ProductForm>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [deltaPieces, setDeltaPieces] = useState("0");
  const [deltaWeight, setDeltaWeight] = useState("0");
  const [adjustNote, setAdjustNote] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [stockFilter, setStockFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState<"success" | "error">("success");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isOwner, setIsOwner] = useState(false);
  const [roleLoading, setRoleLoading] = useState(true);

  const notify = (message: string, type: "success" | "error" = "success") => {
    setMsg(message); setMsgType(type);
  };

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    const { data, error } = await supabase.from("products").select("*").order("created_at", { ascending: false });
    if (error) notify(`Could not load inventory: ${error.message}`, "error");
    else setItems((data ?? []) as Product[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    let active = true;
    async function loadRole() {
      if (!supabase) { if (active) setRoleLoading(false); return; }
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) { if (active) { setIsOwner(false); setRoleLoading(false); } return; }
      const { data, error } = await supabase.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
      if (active) {
        setIsOwner(!error && data?.role === "owner");
        setRoleLoading(false);
      }
    }
    void loadRole();
    return () => { active = false; };
  }, [load]);

  const filtered = useMemo(() => items.filter((p) => {
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [p.name, p.sku, p.category, p.purity].some((v) => String(v ?? "").toLowerCase().includes(term));
    const matchesCategory = categoryFilter === "All categories" || p.category === categoryFilter;
    const matchesStock = stockFilter === "all" || (stockFilter === "low" ? isLow(p) : !isLow(p));
    return matchesSearch && matchesCategory && matchesStock;
  }), [items, search, categoryFilter, stockFilter]);

  const closeForm = () => { setShowForm(false); setEditing(null); setForm(blank); };
  const change = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  function startEdit(product: Product) {
    setEditing(product.id);
    setForm({
      sku: product.sku, name: product.name, category: product.category, purity: product.purity,
      tracking_mode: product.tracking_mode, quantity: String(product.quantity),
      net_weight_g: String(product.net_weight_g), min_quantity: String(product.min_quantity),
      min_weight_g: String(product.min_weight_g), purchase_rate: String(product.purchase_rate)
    });
    setShowForm(true); setMsg("");
  }

  async function saveProduct(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setMsg("");
    if (!supabase) { notify("Supabase is not configured. Check your Vercel environment variables.", "error"); return; }
    if (!form.sku.trim() || !form.name.trim()) { notify("Enter both SKU and product name.", "error"); return; }
    const values = {
      sku: form.sku.trim(), name: form.name.trim(), category: form.category, purity: form.purity,
      tracking_mode: form.tracking_mode, min_quantity: number(form.min_quantity),
      min_weight_g: number(form.min_weight_g), purchase_rate: number(form.purchase_rate)
    };
    setBusy(true);
    if (editing) {
      const { error } = await supabase.from("products").update(values).eq("id", editing);
      setBusy(false);
      if (error) { notify(`Could not update product: ${error.message}`, "error"); return; }
      notify("Product details updated. Existing stock was not changed.");
    } else {
      const openingQuantity = number(form.quantity);
      const openingWeight = number(form.net_weight_g);
      const { data: userData } = await supabase.auth.getUser();
      const { data, error } = await supabase.from("products").insert({
        ...values, quantity: 0, net_weight_g: 0, created_by: userData.user?.id ?? null
      }).select("id").single();
      if (error || !data) {
        setBusy(false); notify(`Could not save product: ${error?.message ?? "No product ID returned"}`, "error"); return;
      }
      if (openingQuantity !== 0 || openingWeight !== 0) {
        const { error: stockError } = await supabase.rpc("svs_adjust_product_stock", {
          p_product_id: data.id, p_quantity_delta: openingQuantity, p_weight_delta_g: openingWeight,
          p_movement_type: "opening", p_note: "Opening stock at product creation"
        });
        if (stockError) {
          setBusy(false); closeForm(); await load();
          notify(`Product was created, but opening stock was not recorded. Run supabase/inventory_functions.sql, then use Stock update. Details: ${stockError.message}`, "error");
          return;
        }
      }
      setBusy(false); notify("Product and opening stock saved.");
    }
    closeForm(); await load();
  }

  async function deleteProduct(product: Product) {
    if (!supabase || !isOwner) return;
    const confirmed = window.confirm(`Delete product "${product.name}" (${product.sku})? This cannot be undone. Products with stock history may be protected from deletion.`);
    if (!confirmed) return;
    setBusy(true);
    const { error } = await supabase.from("products").delete().eq("id", product.id);
    setBusy(false);
    if (error) {
      notify(`Could not delete product: ${error.message}. If it has stock movement history, keep it for audit purposes instead of deleting it.`, "error");
      return;
    }
    notify("Product deleted.");
    await load();
  }

  async function updateStock(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase || !adjusting) return;
    const q = number(deltaPieces), w = number(deltaWeight);
    if (q === 0 && w === 0) { notify("Enter a piece or weight change.", "error"); return; }
    if (!adjustNote.trim()) { notify("Add a note explaining this stock movement.", "error"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("svs_adjust_product_stock", {
      p_product_id: adjusting.id, p_quantity_delta: q, p_weight_delta_g: w,
      p_movement_type: (q < 0 || w < 0) ? "adjustment_out" : "adjustment_in", p_note: adjustNote.trim()
    });
    setBusy(false);
    if (error) { notify(`Stock update failed: ${error.message}. Make sure inventory_functions.sql has been run in Supabase.`, "error"); return; }
    setAdjusting(null); setDeltaPieces("0"); setDeltaWeight("0"); setAdjustNote("");
    notify("Stock movement recorded and inventory updated."); await load();
  }

  const lowCount = items.filter(isLow).length;
  const totalPieces = items.reduce((sum, p) => sum + Number(p.quantity || 0), 0);
  const totalWeight = items.reduce((sum, p) => sum + Number(p.net_weight_g || 0), 0);

  return <>
    <div className="page-heading">
      <div><h1>Inventory</h1><p>Manage silver articles by item count, weight, or both.</p></div>
      <button className="button" onClick={() => { setEditing(null); setForm(blank); setShowForm(!showForm); setMsg(""); }}>{showForm ? "Close form" : "＋ Add product"}</button>
    </div>
    {!isSupabaseConfigured && <div className="notice">Supabase connection is not configured. Add the project URL and publishable key in Vercel environment variables.</div>}
    {msg && <div className={msgType === "error" ? "notice error-notice" : "notice"}>{msg}</div>}
    {!roleLoading && !isOwner && <div className="notice">You are signed in with a staff account. Product editing and deletion are reserved for the Owner account. You can still view inventory and use the actions permitted by your role.</div>}

    <div className="stats">
      <div className="stat-card"><div className="stat-label">Product types</div><div className="stat-value">{loading ? "—" : items.length}</div><div className="stat-foot">Distinct products</div></div>
      <div className="stat-card"><div className="stat-label">Total pieces</div><div className="stat-value">{loading ? "—" : fmt(totalPieces)}</div><div className="stat-foot">Combined recorded quantity</div></div>
      <div className="stat-card"><div className="stat-label">Recorded net weight</div><div className="stat-value">{loading ? "—" : `${fmt(totalWeight)} g`}</div><div className="stat-foot">Combined net weight</div></div>
      <div className="stat-card"><div className="stat-label">Low-stock alerts</div><div className="stat-value">{loading ? "—" : lowCount}</div><div className="stat-foot">At or below configured minimum</div></div>
    </div>

    {showForm && <form className="form-card inventory-form" onSubmit={saveProduct}>
      <div className="panel-head"><h2>{editing ? "Edit product details" : "Add new product"}</h2><span>{editing ? "Stock values are changed separately" : "Enter opening stock if available"}</span></div>
      <div className="form-grid">
        <div className="field"><label htmlFor="sku">SKU / Product code *</label><input id="sku" name="sku" required value={form.sku} onChange={change} placeholder="e.g. SVS-0001" /></div>
        <div className="field"><label htmlFor="name">Product name *</label><input id="name" name="name" required value={form.name} onChange={change} placeholder="e.g. Silver Ganesh idol" /></div>
        <div className="field"><label htmlFor="category">Category</label><select id="category" name="category" value={form.category} onChange={change}>{categories.map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="field"><label htmlFor="purity">Purity</label><select id="purity" name="purity" value={form.purity} onChange={change}>{purities.map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="field"><label htmlFor="tracking_mode">Stock tracking</label><select id="tracking_mode" name="tracking_mode" value={form.tracking_mode} onChange={change}><option value="both">Pieces + weight</option><option value="pieces">Pieces only</option><option value="weight">Weight only</option></select></div>
        {!editing && <>
          <div className="field"><label htmlFor="quantity">Opening quantity (pieces)</label><input id="quantity" name="quantity" type="number" min="0" step="0.001" value={form.quantity} onChange={change} /></div>
          <div className="field"><label htmlFor="net_weight_g">Opening net weight (grams)</label><input id="net_weight_g" name="net_weight_g" type="number" min="0" step="0.001" value={form.net_weight_g} onChange={change} /></div>
        </>}
        <div className="field"><label htmlFor="min_quantity">Low-stock minimum (pieces)</label><input id="min_quantity" name="min_quantity" type="number" min="0" step="0.001" value={form.min_quantity} onChange={change} /></div>
        <div className="field"><label htmlFor="min_weight_g">Low-stock minimum (grams)</label><input id="min_weight_g" name="min_weight_g" type="number" min="0" step="0.001" value={form.min_weight_g} onChange={change} /></div>
        <div className="field"><label htmlFor="purchase_rate">Purchase rate (₹ / gram)</label><input id="purchase_rate" name="purchase_rate" type="number" min="0" step="0.01" value={form.purchase_rate} onChange={change} /></div>
      </div>
      <div className="form-actions"><button className="button" disabled={busy}>{busy ? "Saving…" : editing ? "Save product details" : "Save product"}</button><button type="button" className="button secondary" onClick={closeForm}>Cancel</button></div>
    </form>}

    {adjusting && <form className="form-card stock-update-form" onSubmit={updateStock}>
      <div className="panel-head"><h2>Record stock movement</h2><span>{adjusting.name} · {adjusting.sku}</span></div>
      <div className="notice">Current balance: {fmt(Number(adjusting.quantity))} pieces · {fmt(Number(adjusting.net_weight_g))} g. Enter a positive number to add stock or a negative number to reduce it. This action is recorded in stock history.</div>
      <div className="form-grid">
        <div className="field"><label htmlFor="deltaPieces">Piece change (+ / −)</label><input id="deltaPieces" type="number" step="0.001" value={deltaPieces} onChange={(e) => setDeltaPieces(e.target.value)} /></div>
        <div className="field"><label htmlFor="deltaWeight">Weight change in grams (+ / −)</label><input id="deltaWeight" type="number" step="0.001" value={deltaWeight} onChange={(e) => setDeltaWeight(e.target.value)} /></div>
        <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="adjustNote">Reason / reference *</label><input id="adjustNote" required value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="e.g. Physical opening count correction" /></div>
      </div>
      <div className="form-actions"><button className="button" disabled={busy}>{busy ? "Recording…" : "Record stock movement"}</button><button type="button" className="button secondary" onClick={() => setAdjusting(null)}>Cancel</button></div>
    </form>}

    <div className="panel inventory-list">
      <div className="panel-head"><h2>All products</h2><span>{filtered.length} of {items.length} products</span></div>
      <div className="inventory-toolbar">
        <input aria-label="Search inventory" placeholder="Search name, SKU, category or purity…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option>All categories</option>{categories.map((v) => <option key={v}>{v}</option>)}</select>
        <select aria-label="Filter stock status" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}><option value="all">All stock</option><option value="low">Low stock only</option><option value="ok">In stock only</option></select>
        <button type="button" className="button secondary" onClick={() => void load()} disabled={loading}>{loading ? "Loading…" : "↻ Refresh"}</button>
      </div>
      {loading ? <div className="loading">Loading inventory…</div> : filtered.length === 0 ? <div className="empty"><strong>{items.length ? "No matching products" : "No products added yet"}</strong>{items.length ? "Try changing your search or filters." : "Use Add product to record your first silver article."}</div> :
        <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>SKU</th><th>CATEGORY</th><th>PURITY</th><th>TRACKING</th><th>PIECES</th><th>NET WEIGHT</th><th>LOW-STOCK LIMIT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
          {filtered.map((p) => <tr key={p.id}>
            <td><b>{p.name}</b></td><td>{p.sku}</td><td>{p.category}</td><td>{p.purity}</td><td>{p.tracking_mode}</td>
            <td>{p.tracking_mode === "weight" ? "—" : fmt(Number(p.quantity))}</td><td>{p.tracking_mode === "pieces" ? "—" : `${fmt(Number(p.net_weight_g))} g`}</td>
            <td>{p.tracking_mode === "weight" ? `${fmt(Number(p.min_weight_g))} g` : p.tracking_mode === "pieces" ? `${fmt(Number(p.min_quantity))} pcs` : `${fmt(Number(p.min_quantity))} pcs / ${fmt(Number(p.min_weight_g))} g`}</td>
            <td><span className={`pill ${isLow(p) ? "low" : ""}`}>{isLow(p) ? "Low stock" : "In stock"}</span></td>
            <td><div className="row-actions">{isOwner && !roleLoading && <><button type="button" className="text-button" onClick={() => startEdit(p)}>Edit</button><button type="button" className="text-button" onClick={() => void deleteProduct(p)} disabled={busy}>Delete</button></>}<button type="button" className="text-button" onClick={() => { setAdjusting(p); setDeltaPieces("0"); setDeltaWeight("0"); setAdjustNote(""); setMsg(""); }}>Stock update</button></div></td>
          </tr>)}
        </tbody></table></div>}
    </div>
    <div className="notice inventory-note"><b>Stock integrity:</b> Product edits do not overwrite current stock. Use “Stock update” to record a reasoned stock movement. Purchase and sales workflows will later post their own movements automatically.</div>
  </>;
}
