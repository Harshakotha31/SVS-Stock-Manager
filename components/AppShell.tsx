"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const links = [
  ["Dashboard", "/", "⌂"],
  ["Inventory", "/products", "▦"],
  ["Purchases", "/purchases", "＋"],
  ["Billing & Sales", "/sales", "▤"],
  ["Stock Adjustments", "/adjustments", "⇄"],
  ["Staff & Permissions", "/staff", "♙"],
  ["Accounts", "/accounts", "₹"]
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [telugu, setTelugu] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session && path !== "/login") router.replace("/login");
      setEmail(data.session?.user.email ?? "");
      setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? "");
      if (!session && path !== "/login") router.replace("/login");
    });
    return () => listener.subscription.unsubscribe();
  }, [path, router]);

  async function logout() {
    await supabase?.auth.signOut();
    router.push("/login");
  }

  if (path === "/login") return <>{children}</>;
  if (!ready) return <div className="loading">Loading SVS Stock Manager…</div>;

  const navLabels: Record<string, string> = telugu ? { Dashboard: "డాష్‌బోర్డ్", Inventory: "స్టాక్", Purchases: "కొనుగోళ్లు", "Billing & Sales": "బిల్లింగ్", "Stock Adjustments": "స్టాక్ సవరణ", "Staff & Permissions": "సిబ్బంది", Accounts: "అకౌంట్స్" } : {};

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand-mark">SVS</div>
        <div className="brand-name">Sri Vijaya Lakshmi<br/>Silver Palace</div>
        <div className="brand-sub">STOCK MANAGER</div>
        <nav>
          {links.map(([label, href, icon]) => (
            <Link key={href} href={href} className={`nav-link ${path === href || (href !== "/" && path.startsWith(href)) ? "active" : ""}`}>
              <span className="nav-icon">{icon}</span>{navLabels[label] || label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="shop-location">Kakumanu Bazar<br/>Narasaraopet</div>
          <div className="user-email">{email || "Setup required"}</div>
          <button className="logout-btn" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div><span className="eyebrow">SRI VIJAYA LAKSHMI</span><div className="topbar-title">Jewellery ERP</div></div>
          <div className="topbar-right"><button className="button secondary" onClick={() => setTelugu(v => !v)}>{telugu ? "English" : "తెలుగు"}</button><span className="status-dot"/> Secure workspace <span className="avatar">SV</span></div>
        </header>
        <div className="content">{children}</div>
      </main>
    </div>
  );
}
