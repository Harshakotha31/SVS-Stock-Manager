"use client";
import { useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Product } from "@/lib/types";

const blank = {sku:"",name:"",category:"God articles",purity:"999",tracking_mode:"both" as const,quantity:"0",net_weight_g:"0",min_quantity:"0",min_weight_g:"0",purchase_rate:"0"};
export default function ProductsPage(){
 const [items,setItems]=useState<Product[]>([]); const [form,setForm]=useState(blank); const [show,setShow]=useState(false); const [msg,setMsg]=useState(""); const [busy,setBusy]=useState(false);
 async function load(){if(supabase){const {data,error}=await supabase.from("products").select("*").order("created_at",{ascending:false});if(!error)setItems((data||[]) as Product[]);else setMsg(error.message)}}
 useEffect(()=>{load()},[]);
 function change(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>){setForm({...form,[e.target.name]:e.target.value})}
 async function save(e:React.FormEvent){e.preventDefault();setMsg("");if(!supabase){setMsg("Connect Supabase before saving inventory.");return}setBusy(true);
 const payload={...form,quantity:Number(form.quantity),net_weight_g:Number(form.net_weight_g),min_quantity:Number(form.min_quantity),min_weight_g:Number(form.min_weight_g),purchase_rate:Number(form.purchase_rate)};
 const {error}=await supabase.from("products").insert(payload);setBusy(false);if(error){setMsg(error.message);return}setForm(blank);setShow(false);setMsg("Product saved.");load();}
 return <><div className="page-heading"><div><h1>Inventory</h1><p>Manage silver articles by item count, weight, or both.</p></div><button className="button" onClick={()=>setShow(!show)}>{show?"Close":"＋ Add product"}</button></div>
 {!isSupabaseConfigured&&<div className="notice">Supabase connection is not configured. Add the project URL and anon key to your Vercel environment variables.</div>}
 {msg&&<div className="notice">{msg}</div>}
 {show&&<form className="form-card" onSubmit={save}><div className="panel-head"><h2>Add new product</h2><span>Fields marked required must be filled</span></div><div className="form-grid">
 {[
 ["sku","SKU / Product code","text"],["name","Product name","text"],["category","Category","select"],["purity","Purity","select"],["tracking_mode","Stock tracking","tracking"],["quantity","Quantity (pieces)","number"],["net_weight_g","Total net weight (grams)","number"],["min_quantity","Low stock minimum (pieces)","number"],["min_weight_g","Low stock minimum (grams)","number"],["purchase_rate","Purchase rate (₹/gram)","number"]
 ].map(([name,label,type])=><div className="field" key={name}><label>{label}</label>{type==="select"?<select name={name} value={(form as any)[name]} onChange={change}>{["God articles","Pooja items","Silver jewellery","Gift articles","Coins","Raw silver","Other"].map(x=><option key={x}>{x}</option>)}</select>:type==="tracking"?<select name={name} value={form.tracking_mode} onChange={change}><option value="both">Pieces + weight</option><option value="pieces">Pieces only</option><option value="weight">Weight only</option></select>:<input required={name==="sku"||name==="name"} name={name} type={type} min={type==="number"?"0":undefined} step={name==="net_weight_g"||name==="purchase_rate"||name==="min_weight_g"?"0.001":"1"} value={(form as any)[name]} onChange={change}/>}</div>)}
 </div><div className="form-actions"><button className="button" disabled={busy}>{busy?"Saving…":"Save product"}</button><button type="button" className="button secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}
 <div className="panel" style={{marginTop:18}}><div className="panel-head"><h2>All products</h2><span>{items.length} records</span></div>{items.length===0?<div className="empty"><strong>No products added yet</strong>Use “Add product” to record your first item.</div>:<div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>SKU</th><th>CATEGORY</th><th>PURITY</th><th>PIECES</th><th>NET WEIGHT</th><th>MINIMUM</th></tr></thead><tbody>{items.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.sku}</td><td>{p.category}</td><td>{p.purity}</td><td>{p.quantity}</td><td>{Number(p.net_weight_g).toLocaleString("en-IN")} g</td><td>{p.min_quantity} pcs / {p.min_weight_g} g</td></tr>)}</tbody></table></div>}</div></>
}
