"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
export default function LoginPage(){
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);const router=useRouter();
 async function submit(e:React.FormEvent){e.preventDefault();setError("");if(!supabase){setError("Supabase is not configured. Follow the README setup steps.");return}setBusy(true);const {error}=await supabase.auth.signInWithPassword({email,password});setBusy(false);if(error){setError(error.message);return}router.push("/");}
 return <div className="login-wrap"><form className="login-card" onSubmit={submit}><div className="login-logo">SVS · STOCK MANAGER</div><h1>Welcome back</h1><p>Sign in to manage inventory, purchases and shop accounts.</p>{!isSupabaseConfigured&&<div className="notice">Setup required: configure Supabase environment variables before signing in.</div>}<div className="field"><label>Email address</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@yourshop.com"/></div><div className="field"><label>Password</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/></div><button className="button" disabled={busy}>{busy?"Signing in…":"Sign in"}</button>{error&&<div className="error">{error}</div>}</form></div>
}
