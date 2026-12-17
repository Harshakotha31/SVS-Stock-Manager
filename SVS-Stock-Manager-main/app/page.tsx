"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Product } from "@/lib/types";

export default function Dashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    async function load() {
      if (supabase) {
        const { data } = await supabase.from("products").select("*").order("created_at", { ascending: false }).limit(100);
        setProducts((data ?? []) as Product[]);
      }
      setLoading(false);
    }
    load();
  }, []);
  const pieces = products.reduce((n,p)=>n+(p.quantity||0),0);
  const weight = products.reduce((n,p)=>n+(Number(p.net_weight_g)||0),0);
  const low = products.filter(p => (p.min_quantity > 0 && p.quantity <= p.min_quantity) || (p.min_weight_g > 0 && p.net_weight_g <= p.min_weight_g));
  return <><div className="page-heading"><div><h1>Good day, welcome back.</h1><p>Here’s an overview of your silver shop inventory.</p></div><Link className="button" href="/products">＋ Add stock</Link></div>
    {!isSupabaseConfigured && <div className="notice"><b>Setup needed:</b> Connect your Supabase project and run the SQL setup file. Until then, this dashboard does not show live inventory.</div>}
    <div className="stats">
      <div className="stat-card"><div className="stat-label">Product types</div><div className="stat-value">{loading ? "—" : products.length}</div><div className="stat-foot">Items recorded in inventory</div></div>
      <div className="stat-card"><div className="stat-label">Total pieces</div><div className="stat-value">{loading ? "—" : pieces.toLocaleString("en-IN")}</div><div className="stat-foot">Based on saved product quantities</div></div>
      <div className="stat-card"><div className="stat-label">Recorded net weight</div><div className="stat-value">{loading ? "—" : weight.toLocaleString("en-IN",{maximumFractionDigits:3})+" g"}</div><div className="stat-foot">Combined product weight field</div></div>
      <div className="stat-card"><div className="stat-label">Low stock alerts</div><div className="stat-value">{loading ? "—" : low.length}</div><div className="stat-foot">Items at or below configured limits</div></div>
    </div>
    <div className="panel"><div className="panel-head"><h2>Inventory snapshot</h2><Link href="/products"><span>View all →</span></Link></div>
      {products.length===0 ? <div className="empty"><strong>Your inventory starts here</strong>Add your first silver article to begin tracking stock by pieces and weight.</div> :
      <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>SKU</th><th>PURITY</th><th>QUANTITY</th><th>NET WEIGHT</th><th>STATUS</th></tr></thead><tbody>{products.slice(0,8).map(p=><tr key={p.id}><td><b>{p.name}</b><br/><span className="stat-foot">{p.category}</span></td><td>{p.sku}</td><td>{p.purity}</td><td>{p.quantity}</td><td>{Number(p.net_weight_g).toLocaleString("en-IN")} g</td><td><span className={`pill ${low.some(x=>x.id===p.id)?"low":""}`}>{low.some(x=>x.id===p.id)?"Low stock":"In stock"}</span></td></tr>)}</tbody></table></div>}
    </div>
    <div className="panel"><div className="panel-head"><h2>Quick actions</h2><span>Common shop workflows</span></div><div className="quick-links"><Link className="button secondary" href="/products">Inventory</Link> <Link className="button secondary" href="/purchases">Record purchase</Link> <Link className="button secondary" href="/sales">Create bill</Link> <Link className="button secondary" href="/adjustments">Stock count</Link></div></div>
  </>;
}
